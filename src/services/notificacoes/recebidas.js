// Notificações push recebidas pelo service worker (public/push-sw.js).
//
// O SW grava cada push no IndexedDB, porque não tem acesso ao localStorage.
// O app retira essas mensagens daqui (lê e apaga) e as coloca na Central de
// avisos (useLembretes). Nome do banco e da store devem ser os mesmos do push-sw.js.

const BANCO = 'familia-pinheiro-push'
const STORE = 'recebidas'

function abrir () {
  return new Promise((resolve, reject) => {
    const pedido = window.indexedDB.open(BANCO, 1)
    pedido.onupgradeneeded = () => {
      pedido.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true })
    }
    pedido.onsuccess = () => resolve(pedido.result)
    pedido.onerror = () => reject(pedido.error)
  })
}

// Retorna as mensagens guardadas (mais antigas primeiro) e as apaga do banco.
// Sem IndexedDB (navegador antigo, modo privado), retorna lista vazia.
export async function retirarRecebidas () {
  if (typeof window === 'undefined' || !window.indexedDB) return []
  let banco
  try {
    banco = await abrir()
    return await new Promise(resolve => {
      const transacao = banco.transaction(STORE, 'readwrite')
      const store = transacao.objectStore(STORE)
      const pedido = store.getAll()
      let itens = []
      pedido.onsuccess = () => {
        itens = pedido.result || []
        store.clear()
      }
      transacao.oncomplete = () => resolve(itens)
      transacao.onerror = () => resolve([])
      transacao.onabort = () => resolve([])
    })
  } catch (e) {
    return []
  } finally {
    if (banco) banco.close()
  }
}

// Mensagem enviada pelo SW quando um push chega com o app aberto.
export function aoReceberPush (callback) {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  navigator.serviceWorker.addEventListener('message', evento => {
    if (evento.data && evento.data.tipo === 'push-recebido') callback()
  })
}
