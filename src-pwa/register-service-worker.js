import { register } from 'register-service-worker'

// Atualização automática: o service worker gerado usa skipWaiting (ver
// pwa.workboxOptions em quasar.conf.js), então a versão nova assume assim que
// é baixada. Aqui só recarregamos a página, uma única vez, quando isso acontece.
// Sem clientsClaim, o primeiro acesso não dispara controllerchange (nem reload).
let recarregando = false

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (recarregando) return
    recarregando = true
    window.location.reload()
  })
}

register(process.env.SERVICE_WORKER_FILE, {
  // Procura versão nova também quando o app volta para o primeiro plano,
  // já que no PWA instalado a página pode ficar aberta por dias.
  registered (registration) {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        registration.update().catch(() => {})
      }
    })
  }
})
