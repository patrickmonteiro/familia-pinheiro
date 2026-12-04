/* eslint-env serviceworker */
// Eventos de Web Push do PWA.
//
// Este arquivo NÃO é um service worker separado: o Workbox o inclui no SW gerado
// via `importScripts` (pwa.workboxOptions.importScripts em quasar.conf.js).
//
// Escrito sem optional chaining nem outras sintaxes recentes: um erro de sintaxe aqui impediria a
// instalação do SW inteiro (e o funcionamento offline) em navegadores antigos.

const PUSH_ICONE = '/icons/icon-192x192.png'
const PUSH_BADGE = '/icons/icon-monochrome-512x512.png'
const PUSH_TITULO_PADRAO = 'Família Pinheiro'

// Só abre páginas do próprio app.
function pushUrlSegura (valor) {
  try {
    const url = new URL(valor || '/', self.location.origin)
    return url.origin === self.location.origin ? url.href : self.location.origin + '/'
  } catch (e) {
    return self.location.origin + '/'
  }
}

self.addEventListener('push', function (event) {
  let dados = {}
  if (event.data) {
    try {
      dados = event.data.json() || {}
    } catch (e) {
      dados = { body: event.data.text() }
    }
  }

  const titulo = typeof dados.title === 'string' && dados.title ? dados.title : PUSH_TITULO_PADRAO
  const opcoes = {
    body: typeof dados.body === 'string' ? dados.body : '',
    icon: PUSH_ICONE,
    badge: PUSH_BADGE,
    lang: 'pt-BR',
    data: { url: pushUrlSegura(dados.url) }
  }
  if (typeof dados.tag === 'string' && dados.tag) opcoes.tag = dados.tag

  // Sempre mostrar algo: push "silencioso" é proibido e pode cancelar a inscrição.
  event.waitUntil(self.registration.showNotification(titulo, opcoes))
})

// Vale também para as notificações locais dos lembretes (canais.js).
self.addEventListener('notificationclick', function (event) {
  event.notification.close()
  const destino = pushUrlSegura(event.notification.data && event.notification.data.url)

  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (janelas) {
    for (let i = 0; i < janelas.length; i++) {
      const janela = janelas[i]
      if (new URL(janela.url).origin !== self.location.origin || !('focus' in janela)) continue
      return janela.focus().then(function (focada) {
        const alvo = focada || janela
        if (alvo.url !== destino && 'navigate' in alvo) {
          return alvo.navigate(destino).catch(function () {})
        }
      })
    }
    return self.clients.openWindow(destino)
  }))
})
