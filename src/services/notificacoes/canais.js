import { STATUS, statusNotificacoes } from './suporte'

// Canais de entrega de avisos.
//
// Um aviso é sempre gravado na central do app (useLembretes). Além disso, ele é
// repassado aos canais habilitados. Cada canal tem a forma:
//
//   { nome: string, entregar (aviso) => Promise<boolean> }
//
// Aqui existe apenas o canal "navegador" (Notification API), que só funciona com
// o app ABERTO: não há agendamento em segundo plano.
//
// Os avisos com o app FECHADO vêm do Web Push, que é independente deste módulo:
// o Worker em cloudflare/ envia às 08h (Brasília), public/push-sw.js mostra a
// notificação (incluído no SW gerado via workboxOptions.importScripts) e a
// inscrição do aparelho é gerenciada por src/composables/usePushNotifications.js.

const ICONE = '/icons/icon-192x192.png'

async function mostrarNotificacao (aviso) {
  if (statusNotificacoes() !== STATUS.PERMITIDO) return false

  const opcoes = {
    body: aviso.mensagem,
    tag: aviso.id, // o SO substitui em vez de empilhar notificações iguais
    icon: ICONE,
    badge: ICONE,
    data: { url: '/avisos' }
  }

  try {
    // Preferir o service worker: único caminho que funciona no Android e no
    // PWA instalado do iOS. Só existe no modo PWA (`quasar dev/build -m pwa`).
    if ('serviceWorker' in navigator) {
      const registro = await navigator.serviceWorker.getRegistration()
      if (registro && registro.active) {
        await registro.showNotification(aviso.titulo, opcoes)
        return true
      }
    }

    // Fallback para desktop sem service worker (ex.: `quasar dev` em modo SPA).
    const notificacao = new window.Notification(aviso.titulo, opcoes)
    notificacao.onclick = () => {
      window.focus()
      notificacao.close()
    }
    return true
  } catch (e) {
    return false
  }
}

export const canalNavegador = {
  nome: 'navegador',
  entregar: mostrarNotificacao
}

export async function entregar (avisos, canais) {
  for (const aviso of avisos) {
    for (const canal of canais) {
      await canal.entregar(aviso)
    }
  }
}
