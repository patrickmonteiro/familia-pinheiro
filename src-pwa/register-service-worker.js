import { register } from 'register-service-worker'
import { Dialog } from 'quasar'

let dialogoAberto = false
let recarregando = false

// Quando o service worker novo assume o controle, recarrega uma única vez.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (recarregando) return
    recarregando = true
    window.location.reload()
  })
}

// The ready(), registered(), cached(), updatefound() and updated()
// events passes a ServiceWorkerRegistration instance in their arguments.
// ServiceWorkerRegistration: https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration

register(process.env.SERVICE_WORKER_FILE, {
  // The registrationOptions object will be passed as the second argument
  // to ServiceWorkerContainer.register()
  // https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register#Parameter

  // registrationOptions: { scope: './' },

  ready (/* registration */) {
    // console.log('Service worker is active.')
  },

  registered (/* registration */) {
    // console.log('Service worker has been registered.')
  },

  cached (/* registration */) {
    // console.log('Content has been cached for offline use.')
  },

  updatefound (/* registration */) {
    // console.log('New content is downloading.')
  },

  updated (registration) {
    // A versão nova fica em "waiting" até receber SKIP_WAITING (padrão do GenerateSW).
    // Só recarregar não basta: a versão antiga continua no controle e, a cada
    // carregamento, este evento dispara de novo, deixando o diálogo em loop.
    if (dialogoAberto) return
    dialogoAberto = true

    Dialog.create({
      title: 'Atualização disponível',
      message: 'Há uma nova versão do app. Toque em Atualizar para aplicá-la.',
      persistent: true,
      ok: {
        push: true,
        label: 'Atualizar',
        color: 'positive',
        icon: 'system_update'
      }
    }).onOk(() => {
      const esperando = registration && registration.waiting
      if (esperando) {
        // Recarrega quando a versão nova assumir (evento controllerchange abaixo).
        esperando.postMessage({ type: 'SKIP_WAITING' })
      } else {
        window.location.reload()
      }
    })
  },

  offline () {
    // console.log('No internet connection found. App is running in offline mode.')
  },

  error (/* err */) {
    // console.error('Error during service worker registration:', err)
  }
})
