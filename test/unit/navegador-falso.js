import { vi } from 'vitest'

// Simula o suficiente de window/navigator/service worker/PushManager para testar
// o push sem navegador real.

export const VAPID_PUBLIC_KEY = 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM'
export const API = 'https://push.exemplo.workers.dev'

function bytes (b64url) {
  return new Uint8Array(Buffer.from(b64url, 'base64url'))
}

export function criarInscricao (endpoint = 'https://fcm.googleapis.com/fcm/send/abc', chave = VAPID_PUBLIC_KEY) {
  return {
    endpoint,
    options: { applicationServerKey: bytes(chave).buffer },
    unsubscribe: vi.fn(async () => true),
    toJSON () {
      return { endpoint, expirationTime: null, keys: { p256dh: 'p256dh-falsa', auth: 'auth-falsa' } }
    }
  }
}

export function instalarNavegador ({
  permissao = 'default',
  respostaPermissao = 'granted',
  suportaPush = true,
  temServiceWorker = true,
  inscricaoExistente = null,
  ios = false,
  standalone = false,
  respostaApi = () => new Response('{"ok":true}', { status: 200, headers: { 'Content-Type': 'application/json' } })
} = {}) {
  process.env.PUSH_API_URL = API
  process.env.VAPID_PUBLIC_KEY = VAPID_PUBLIC_KEY

  let inscricaoAtual = inscricaoExistente
  const pushManager = {
    getSubscription: vi.fn(async () => inscricaoAtual),
    subscribe: vi.fn(async () => {
      inscricaoAtual = criarInscricao('https://fcm.googleapis.com/fcm/send/nova')
      inscricaoAtual.unsubscribe = vi.fn(async () => { inscricaoAtual = null; return true })
      return inscricaoAtual
    })
  }
  if (inscricaoAtual) {
    const original = inscricaoAtual
    original.unsubscribe = vi.fn(async () => { inscricaoAtual = null; return true })
  }

  const registro = { active: {}, pushManager }

  const Notification = {
    permission: permissao,
    requestPermission: vi.fn(async () => {
      Notification.permission = respostaPermissao
      return respostaPermissao
    })
  }

  const navigator = {
    userAgent: ios ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' : 'Mozilla/5.0 (Linux; Android 14)',
    platform: ios ? 'iPhone' : 'Linux',
    maxTouchPoints: ios ? 5 : 0,
    standalone
  }
  if (temServiceWorker) {
    navigator.serviceWorker = {
      getRegistration: vi.fn(async () => registro),
      ready: Promise.resolve(registro)
    }
  }

  const window = {
    navigator,
    isSecureContext: true,
    atob: s => Buffer.from(s, 'base64').toString('binary'),
    matchMedia: () => ({ matches: standalone })
  }
  if (suportaPush) {
    window.Notification = Notification
    window.PushManager = function PushManager () {}
  }

  const fetch = vi.fn(async (url, init) => respostaApi(url, init))

  vi.stubGlobal('window', window)
  vi.stubGlobal('navigator', navigator)
  vi.stubGlobal('fetch', fetch)

  return { fetch, pushManager, Notification, registro, inscricao: () => inscricaoAtual }
}

export function corpo (fetch, indice = 0) {
  const [url, init] = fetch.mock.calls[indice]
  return { url, dados: JSON.parse(init.body) }
}
