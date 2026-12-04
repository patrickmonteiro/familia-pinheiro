import { reactive, computed, toRefs } from 'vue'
import { solicitarPermissao } from 'src/services/notificacoes/suporte'
import {
  ERROS, ErroPush, configuracaoPush, pushConfigurado, pushSuportado, precisaInstalar,
  obterRegistroSW, obterOuCriarInscricao, enviarInscricao, removerInscricao, testarInscricao
} from 'src/services/push.service'

// Notificações push de aniversário (chegam com o app fechado).
//
// Singleton de módulo, como useLembretes. A permissão só é pedida em subscribe(),
// que deve ser chamado a partir de um clique (exigência do iOS/Safari).

export const STATUS_PUSH = {
  SEM_SUPORTE: 'sem-suporte',
  IOS_INSTALAR: 'ios-instalar',
  CONFIGURACAO: 'configuracao',
  BLOQUEADO: 'bloqueado',
  PERMISSAO_NECESSARIA: 'permissao-necessaria',
  DESATIVADO: 'desativado',
  ATIVADO: 'ativado'
}

function permissaoAtual () {
  return typeof window !== 'undefined' && 'Notification' in window ? window.Notification.permission : 'default'
}

const estado = reactive({
  permission: permissaoAtual(),
  isSubscribed: false,
  loading: false,
  error: null,
  sincronizado: false
})

function falhar (erro) {
  estado.error = erro instanceof ErroPush
    ? erro.message
    : 'Não foi possível concluir. Tente novamente.'
  return false
}

async function registroOuErro () {
  const registro = await obterRegistroSW()
  if (!registro) {
    throw new ErroPush(ERROS.SERVICE_WORKER, 'O app ainda não está pronto para notificações. Recarregue a página e tente de novo.')
  }
  return registro
}

// Lê o estado real do navegador. Se o aparelho já está inscrito, reenvia a
// inscrição ao servidor uma vez por sessão (o /subscribe é idempotente): cobre
// inscrições renovadas pelo navegador ou removidas do banco por expiração.
export async function refresh () {
  estado.permission = permissaoAtual()
  if (!pushSuportado() || !pushConfigurado()) return

  try {
    const registro = await navigator.serviceWorker.getRegistration()
    const inscricao = registro ? await registro.pushManager.getSubscription() : null
    estado.isSubscribed = Boolean(inscricao) && estado.permission === 'granted'

    if (estado.isSubscribed && !estado.sincronizado) {
      estado.sincronizado = true
      await enviarInscricao(inscricao).catch(() => { estado.sincronizado = false })
    }
  } catch (e) {
    estado.isSubscribed = false
  }
}

export async function subscribe () {
  if (estado.loading) return false // evita inscrições duplicadas por clique duplo
  estado.error = null

  if (!pushSuportado()) return falhar(new ErroPush(ERROS.SEM_SUPORTE, 'Este navegador não suporta notificações push.'))
  if (!pushConfigurado()) return falhar(new ErroPush(ERROS.CONFIGURACAO, 'As notificações ainda não foram configuradas neste app.'))

  estado.loading = true
  try {
    // Primeira chamada assíncrona do clique: o Safari exige o gesto do usuário.
    if (window.Notification.permission === 'default') await solicitarPermissao()
    estado.permission = permissaoAtual()
    if (estado.permission !== 'granted') {
      throw new ErroPush(ERROS.PERMISSAO, estado.permission === 'denied'
        ? 'As notificações foram bloqueadas no navegador.'
        : 'É preciso permitir as notificações para ativá-las.')
    }

    const registro = await registroOuErro()
    const inscricao = await obterOuCriarInscricao(registro, configuracaoPush().vapidPublicKey)
    try {
      await enviarInscricao(inscricao)
    } catch (erro) {
      // Mantém navegador e servidor coerentes: sem registro no servidor, nada de inscrição local.
      await inscricao.unsubscribe().catch(() => {})
      throw erro
    }

    estado.isSubscribed = true
    estado.sincronizado = true
    return true
  } catch (erro) {
    estado.isSubscribed = false
    return falhar(erro)
  } finally {
    estado.loading = false
  }
}

export async function unsubscribe () {
  if (estado.loading) return false
  estado.error = null
  estado.loading = true
  try {
    const registro = pushSuportado() ? await navigator.serviceWorker.getRegistration() : null
    const inscricao = registro ? await registro.pushManager.getSubscription() : null
    if (inscricao) {
      // Se o servidor estiver fora do ar, segue: depois de cancelada no navegador,
      // o próximo envio recebe 410 e o Worker apaga a inscrição sozinho.
      await removerInscricao(inscricao).catch(() => {})
      await inscricao.unsubscribe()
    }
    estado.isSubscribed = false
    return true
  } catch (erro) {
    return falhar(erro)
  } finally {
    estado.loading = false
  }
}

export async function testNotification () {
  if (estado.loading) return false
  estado.error = null
  estado.loading = true
  try {
    const registro = await registroOuErro()
    const inscricao = await registro.pushManager.getSubscription()
    if (!inscricao) {
      estado.isSubscribed = false
      throw new ErroPush(ERROS.NAO_ENCONTRADA, 'Este aparelho não está inscrito. Ative as notificações primeiro.')
    }
    await testarInscricao(inscricao)
    return true
  } catch (erro) {
    if (erro instanceof ErroPush && erro.codigo === ERROS.NAO_ENCONTRADA) estado.isSubscribed = false
    return falhar(erro)
  } finally {
    estado.loading = false
  }
}

export default function usePushNotifications () {
  const isSupported = computed(() => pushSuportado())
  const isConfigured = computed(() => pushConfigurado())

  const status = computed(() => {
    if (precisaInstalar()) return STATUS_PUSH.IOS_INSTALAR
    if (!isSupported.value) return STATUS_PUSH.SEM_SUPORTE
    if (!isConfigured.value) return STATUS_PUSH.CONFIGURACAO
    if (estado.permission === 'denied') return STATUS_PUSH.BLOQUEADO
    if (estado.isSubscribed) return STATUS_PUSH.ATIVADO
    if (estado.permission === 'default') return STATUS_PUSH.PERMISSAO_NECESSARIA
    return STATUS_PUSH.DESATIVADO
  })

  const { permission, isSubscribed, loading, error } = toRefs(estado)

  return {
    isSupported,
    isConfigured,
    permission,
    isSubscribed,
    loading,
    error,
    status,
    refresh,
    subscribe,
    unsubscribe,
    testNotification
  }
}
