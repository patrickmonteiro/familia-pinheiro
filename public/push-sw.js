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

// Notificações recebidas ficam guardadas no IndexedDB até o app abrir e
// copiá-las para a Central de avisos (src/services/notificacoes/recebidas.js).
// O service worker não tem acesso ao localStorage, por isso o IndexedDB.
const PUSH_DB = 'familia-pinheiro-push'
const PUSH_STORE = 'recebidas'
const PUSH_MAX_GUARDADAS = 50

function pushAbrirBanco () {
  return new Promise(function (resolve, reject) {
    const pedido = self.indexedDB.open(PUSH_DB, 1)
    pedido.onupgradeneeded = function () {
      pedido.result.createObjectStore(PUSH_STORE, { keyPath: 'id', autoIncrement: true })
    }
    pedido.onsuccess = function () { resolve(pedido.result) }
    pedido.onerror = function () { reject(pedido.error) }
  })
}

function pushGuardar (registro) {
  return pushAbrirBanco().then(function (banco) {
    return new Promise(function (resolve) {
      const transacao = banco.transaction(PUSH_STORE, 'readwrite')
      const store = transacao.objectStore(PUSH_STORE)
      store.add(registro)
      // Descarta as mais antigas se o app ficar muito tempo sem abrir.
      const contagem = store.count()
      contagem.onsuccess = function () {
        let excesso = contagem.result - PUSH_MAX_GUARDADAS
        if (excesso <= 0) return
        store.openCursor().onsuccess = function (evento) {
          const cursor = evento.target.result
          if (!cursor || excesso <= 0) return
          cursor.delete()
          excesso--
          cursor.continue()
        }
      }
      transacao.oncomplete = function () { banco.close(); resolve() }
      transacao.onerror = function () { banco.close(); resolve() }
    })
  }).catch(function () {})
}

// Avisa as janelas abertas do app para atualizarem a Central na hora.
function pushAvisarJanelas () {
  return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (janelas) {
    janelas.forEach(function (janela) { janela.postMessage({ tipo: 'push-recebido' }) })
  })
}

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

  const registro = {
    titulo: titulo,
    corpo: opcoes.body,
    url: opcoes.data.url,
    data: typeof dados.data === 'string' ? dados.data : null,
    aniversarios: Array.isArray(dados.aniversarios) ? dados.aniversarios : [],
    recebidaEm: new Date().toISOString()
  }

  // Sempre mostrar algo: push "silencioso" é proibido e pode cancelar a inscrição.
  // Guardar na Central é secundário: uma falha ali não impede a notificação.
  event.waitUntil(Promise.all([
    self.registration.showNotification(titulo, opcoes),
    pushGuardar(registro).then(pushAvisarJanelas).catch(function () {})
  ]))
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
