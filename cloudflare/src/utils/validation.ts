// Validação de payloads recebidos pelo Worker.

export class ValidationError extends Error {}

// Serviços de push conhecidos. O Worker faz POST no `endpoint` da inscrição, então
// aceitar qualquer URL o transformaria num proxy para hosts arbitrários (SSRF).
const PUSH_SERVICE_HOSTS = [
  'fcm.googleapis.com', // Chrome, Edge (Android), Opera, Samsung Internet
  'push.services.mozilla.com', // Firefox
  'push.apple.com', // Safari (macOS e iOS 16.4+)
  'notify.windows.com' // Edge legado / WNS
]

const MAX_ENDPOINT_LENGTH = 2048
const MAX_DEVICE_NAME_LENGTH = 40

export function base64UrlToBytes (value: string): Uint8Array {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '')
  if (!/^[A-Za-z0-9+/]*$/.test(normalized)) throw new ValidationError('base64 inválido')
  const binary = atob(normalized + '='.repeat((4 - (normalized.length % 4)) % 4))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export function bytesToBase64Url (bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function isObject (value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isAllowedPushHost (hostname: string): boolean {
  const host = hostname.toLowerCase()
  return PUSH_SERVICE_HOSTS.some(allowed => host === allowed || host.endsWith(`.${allowed}`))
}

export function validateEndpoint (value: unknown): string {
  if (typeof value !== 'string' || !value || value.length > MAX_ENDPOINT_LENGTH) {
    throw new ValidationError('endpoint inválido')
  }
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new ValidationError('endpoint inválido')
  }
  if (url.protocol !== 'https:' || url.username || url.password || !isAllowedPushHost(url.hostname)) {
    throw new ValidationError('endpoint de serviço de push não reconhecido')
  }
  return url.href
}

function validateKey (value: unknown, expectedLength: number, name: string): string {
  if (typeof value !== 'string' || value.length > 200) throw new ValidationError(`${name} inválida`)
  let bytes: Uint8Array
  try {
    bytes = base64UrlToBytes(value)
  } catch {
    throw new ValidationError(`${name} inválida`)
  }
  if (bytes.length !== expectedLength) throw new ValidationError(`${name} inválida`)
  if (name === 'p256dh' && bytes[0] !== 0x04) throw new ValidationError('p256dh inválida')
  return bytesToBase64Url(bytes) // forma canônica, sem padding
}

// Só aceita um rótulo curto e sem caracteres de controle. O frontend envia algo
// genérico ("Android", "iPhone"); nada de user agent completo.
function validateDeviceName (value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string') throw new ValidationError('deviceName inválido')
  // eslint-disable-next-line no-control-regex
  const clean = value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, MAX_DEVICE_NAME_LENGTH)
  return clean || null
}

export interface SubscriptionInput {
  endpoint: string
  p256dh: string
  auth: string
  deviceName: string | null
}

// Formato: o JSON de PushSubscription.toJSON() + `deviceName` opcional.
//   { endpoint, expirationTime, keys: { p256dh, auth }, deviceName? }
export function validateSubscription (body: unknown): SubscriptionInput {
  if (!isObject(body) || !isObject(body.keys)) throw new ValidationError('inscrição inválida')
  return {
    endpoint: validateEndpoint(body.endpoint),
    p256dh: validateKey(body.keys.p256dh, 65, 'p256dh'),
    auth: validateKey(body.keys.auth, 16, 'auth'),
    deviceName: validateDeviceName(body.deviceName)
  }
}

export interface SubscriptionProof {
  endpoint: string
  auth: string
}

// Usado por /unsubscribe e /test. Além do endpoint, exige o segredo `auth`, que
// só o navegador inscrito (e o banco) conhecem: prova que quem pede é o dono.
export function validateSubscriptionProof (body: unknown): SubscriptionProof {
  if (!isObject(body) || !isObject(body.keys)) throw new ValidationError('inscrição inválida')
  return {
    endpoint: validateEndpoint(body.endpoint),
    auth: validateKey(body.keys.auth, 16, 'auth')
  }
}
