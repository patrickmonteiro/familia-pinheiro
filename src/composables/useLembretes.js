import { reactive, computed, readonly } from 'vue'
import { ler, gravar } from 'src/services/storage'
import { aniversariosProximos, inicioDoDia, paraISO } from 'src/services/aniversarios'

// Estado único (singleton de módulo) compartilhado por layout e páginas.
// Persistido em localStorage; nada sai do dispositivo.
//
// Alimenta a Central de avisos (/central). As notificações do sistema vêm do
// Web Push (usePushNotifications), não daqui.

const CHAVES = {
  config: 'fp.lembretes.config.v1',
  historico: 'fp.lembretes.historico.v1',
  avisos: 'fp.avisos.v1'
}

const MAX_AVISOS = 100
const DIAS_RETENCAO = 60

const CONFIG_PADRAO = {
  antecedencias: [0, 1, 3, 7]
}

const estado = reactive({
  hoje: inicioDoDia(),
  config: { ...CONFIG_PADRAO, ...ler(CHAVES.config, {}) },
  avisos: ler(CHAVES.avisos, [])
})

function salvarAvisos () {
  gravar(CHAVES.avisos, estado.avisos)
}

function montarAviso (ocorrencia, chave) {
  const { nome, diasAte } = ocorrencia
  let titulo
  if (diasAte === 0) titulo = `Hoje é aniversário de ${nome}! 🎉`
  else if (diasAte === 1) titulo = `Amanhã é aniversário de ${nome}`
  else titulo = `Faltam ${diasAte} dias para o aniversário de ${nome}`

  const [ano, mes, dia] = ocorrencia.dataISO.split('-')
  return {
    id: chave,
    titulo,
    mensagem: `${nome} faz aniversário em ${dia}/${mes}/${ano}.`,
    pessoa: nome,
    dataAniversario: ocorrencia.dataISO,
    criadoEm: new Date().toISOString(),
    lido: false
  }
}

// Remove registros de aniversários que já passaram há mais de DIAS_RETENCAO dias.
function podar (historico, hoje) {
  const limite = paraISO(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - DIAS_RETENCAO))
  for (const chave of Object.keys(historico)) {
    if (historico[chave] < limite) delete historico[chave]
  }
  estado.avisos = estado.avisos
    .filter(aviso => aviso.dataAniversario >= limite)
    .slice(0, MAX_AVISOS)
}

// Gera avisos para os aniversários próximos conforme as antecedências escolhidas.
//
// Para cada pessoa, usa a MENOR antecedência configurada que ainda cobre os dias
// que faltam. Assim, quem só abre o app 2 dias antes ainda recebe o aviso de
// "3 dias antes", e a chave pessoa|data|antecedência impede repetições.
export function verificar () {
  estado.hoje = inicioDoDia()

  // Relê do storage para respeitar o que outra aba já registrou.
  const historico = ler(CHAVES.historico, {})
  estado.avisos = ler(CHAVES.avisos, estado.avisos)

  const antecedencias = [...estado.config.antecedencias].sort((a, b) => a - b)
  const maxima = antecedencias[antecedencias.length - 1]
  const novos = []

  if (maxima !== undefined) {
    for (const ocorrencia of aniversariosProximos(estado.hoje, maxima)) {
      const antecedencia = antecedencias.find(valor => ocorrencia.diasAte <= valor)
      const chave = `${ocorrencia.id}|${ocorrencia.dataISO}|${antecedencia}`
      if (historico[chave]) continue

      historico[chave] = ocorrencia.dataISO
      novos.push(montarAviso(ocorrencia, chave))
    }
  }

  estado.avisos.unshift(...novos)
  podar(historico, estado.hoje)
  gravar(CHAVES.historico, historico)
  salvarAvisos()
}

let iniciado = false
let timerMeiaNoite = null

function agendarVirada () {
  clearTimeout(timerMeiaNoite)
  const agora = new Date()
  const amanha = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + 1, 0, 0, 5)
  timerMeiaNoite = setTimeout(() => {
    // Só verifica com o app visível; se estiver em segundo plano, a verificação
    // acontece quando o usuário voltar (visibilitychange).
    if (document.visibilityState === 'visible') verificar()
    agendarVirada()
  }, amanha - agora)
}

// Chamado uma vez pelo MainLayout. Verifica ao abrir, ao voltar para o app e na
// virada do dia enquanto ele estiver aberto. Não há agendamento em segundo plano.
export function iniciarLembretes () {
  if (iniciado) return
  iniciado = true

  verificar()
  agendarVirada()

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') verificar()
  })

  window.addEventListener('storage', evento => {
    if (evento.key === CHAVES.avisos) estado.avisos = ler(CHAVES.avisos, [])
    if (evento.key === CHAVES.config) estado.config = { ...CONFIG_PADRAO, ...ler(CHAVES.config, {}) }
  })
}

export default function useLembretes () {
  const naoLidos = computed(() => estado.avisos.filter(aviso => !aviso.lido).length)

  function marcarLido (id, lido = true) {
    const aviso = estado.avisos.find(a => a.id === id)
    if (aviso) {
      aviso.lido = lido
      salvarAvisos()
    }
  }

  function marcarTodosLidos () {
    estado.avisos.forEach(aviso => { aviso.lido = true })
    salvarAvisos()
  }

  // Limpa só a lista visível; o histórico de duplicidade é mantido para que os
  // mesmos avisos não reapareçam.
  function limparAvisos () {
    estado.avisos = []
    salvarAvisos()
  }

  return {
    estado: readonly(estado),
    naoLidos,
    marcarLido,
    marcarTodosLidos,
    limparAvisos
  }
}
