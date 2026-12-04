// Web Push com Web Crypto puro (sem dependências), compatível com o runtime do Workers.
//
// - Criptografia da mensagem: RFC 8291 (Message Encryption for Web Push) com
//   content-coding aes128gcm (RFC 8188).
// - Autenticação do servidor: VAPID (RFC 8292), JWT assinado com ES256.
//
// Bibliotecas como `web-push` dependem de módulos do Node (crypto, https) e não
// rodam no Workers; por isso a implementação própria, coberta por testes que
// descriptografam a mensagem com uma implementação independente (node:crypto).

import { base64UrlToBytes, bytesToBase64Url } from '../utils/validation'

export interface PushTarget {
  endpoint: string
  p256dh: string
  auth: string
}

export interface VapidConfig {
  publicKey: string // base64url, ponto P-256 não comprimido (65 bytes)
  privateKey: string // base64url, escalar d (32 bytes)
  subject: string // mailto: ou https:
}

export interface PushOptions {
  ttl?: number // segundos que o serviço de push guarda a mensagem se o aparelho estiver offline
  urgency?: 'very-low' | 'low' | 'normal' | 'high'
  topic?: string // mensagens com o mesmo tópico se substituem enquanto pendentes
}

export interface PushResult {
  ok: boolean
  status: number // 0 = falha de rede
  // Inscrição definitivamente inválida (expirada/cancelada): deve ser removida.
  gone: boolean
  error?: string
}

const encoder = new TextEncoder()
const RECORD_SIZE = 4096
const JWT_TTL_SECONDS = 12 * 60 * 60 // máximo permitido pela RFC 8292 é 24 h

function concat (...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

async function hkdf (salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8)
  return new Uint8Array(bits)
}

export interface EncryptOverrides {
  // Só para testes com vetores fixos.
  salt?: Uint8Array
  senderKeys?: CryptoKeyPair
}

// Criptografa `payload` para a inscrição (RFC 8291, um único registro aes128gcm).
export async function encryptPayload (
  target: Pick<PushTarget, 'p256dh' | 'auth'>,
  payload: Uint8Array,
  overrides: EncryptOverrides = {}
): Promise<Uint8Array> {
  const uaPublic = base64UrlToBytes(target.p256dh)
  const authSecret = base64UrlToBytes(target.auth)

  if (payload.length > RECORD_SIZE - 16 - 1 - 86) throw new Error('payload muito grande para Web Push')

  const senderKeys = overrides.senderKeys ?? await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']
  ) as CryptoKeyPair
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', senderKeys.publicKey) as ArrayBuffer)

  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'ECDH', public: uaKey } as SubtleCryptoDeriveKeyAlgorithm, senderKeys.privateKey, 256
  ))

  // IKM = HKDF(auth_secret, ecdh_secret, "WebPush: info" || 0x00 || ua_public || as_public, 32)
  const keyInfo = concat(encoder.encode('WebPush: info\0'), uaPublic, asPublic)
  const ikm = await hkdf(authSecret, ecdhSecret, keyInfo, 32)

  const salt = overrides.salt ?? crypto.getRandomValues(new Uint8Array(16))
  const cek = await hkdf(salt, ikm, encoder.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, encoder.encode('Content-Encoding: nonce\0'), 12)

  // Registro único: conteúdo + delimitador 0x02 (último registro), sem padding extra.
  const plaintext = concat(payload, new Uint8Array([0x02]))
  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt'])
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, plaintext))

  // Cabeçalho aes128gcm: salt(16) || rs(4, big-endian) || idlen(1) || keyid(as_public)
  const header = new Uint8Array(16 + 4 + 1)
  header.set(salt, 0)
  new DataView(header.buffer).setUint32(16, RECORD_SIZE)
  header[20] = asPublic.length
  return concat(header, asPublic, ciphertext)
}

async function importVapidPrivateKey (vapid: VapidConfig): Promise<CryptoKey> {
  const publicBytes = base64UrlToBytes(vapid.publicKey)
  const privateBytes = base64UrlToBytes(vapid.privateKey)
  if (publicBytes.length !== 65 || publicBytes[0] !== 0x04 || privateBytes.length !== 32) {
    throw new Error('chaves VAPID inválidas')
  }
  return crypto.subtle.importKey('jwk', {
    kty: 'EC',
    crv: 'P-256',
    x: bytesToBase64Url(publicBytes.slice(1, 33)),
    y: bytesToBase64Url(publicBytes.slice(33, 65)),
    d: bytesToBase64Url(privateBytes),
    ext: false
  }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
}

// JWT VAPID para a origem do serviço de push. A assinatura ECDSA do Web Crypto já
// vem no formato r||s (IEEE P1363) exigido pelo JWS.
export async function createVapidJwt (audience: string, vapid: VapidConfig, nowSeconds = Math.floor(Date.now() / 1000)): Promise<string> {
  const key = await importVapidPrivateKey(vapid)
  const header = bytesToBase64Url(encoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const claims = bytesToBase64Url(encoder.encode(JSON.stringify({
    aud: audience,
    exp: nowSeconds + JWT_TTL_SECONDS,
    sub: vapid.subject
  })))
  const unsigned = `${header}.${claims}`
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, encoder.encode(unsigned))
  return `${unsigned}.${bytesToBase64Url(new Uint8Array(signature))}`
}

// Cria um enviador que reaproveita o JWT por origem do serviço de push durante a execução.
export function createPushSender (vapid: VapidConfig, fetchImpl: typeof fetch = fetch) {
  const jwtCache = new Map<string, Promise<string>>()

  function jwtFor (audience: string): Promise<string> {
    let jwt = jwtCache.get(audience)
    if (!jwt) {
      jwt = createVapidJwt(audience, vapid)
      jwtCache.set(audience, jwt)
    }
    return jwt
  }

  return async function send (target: PushTarget, message: unknown, options: PushOptions = {}): Promise<PushResult> {
    try {
      const audience = new URL(target.endpoint).origin
      const body = await encryptPayload(target, encoder.encode(JSON.stringify(message)))
      const headers: Record<string, string> = {
        Authorization: `vapid t=${await jwtFor(audience)}, k=${vapid.publicKey}`,
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(options.ttl ?? 24 * 60 * 60),
        Urgency: options.urgency ?? 'normal'
      }
      if (options.topic) headers.Topic = options.topic

      const response = await fetchImpl(target.endpoint, {
        method: 'POST',
        headers,
        body,
        signal: AbortSignal.timeout(10_000)
      })
      // Descarta o corpo para liberar a conexão.
      const detail = response.ok ? '' : (await response.text().catch(() => '')).slice(0, 200)
      return {
        ok: response.ok,
        status: response.status,
        // 404/410: inscrição expirada ou cancelada pelo usuário (RFC 8030).
        gone: response.status === 404 || response.status === 410,
        error: response.ok ? undefined : `HTTP ${response.status}${detail ? `: ${detail}` : ''}`
      }
    } catch (error) {
      return { ok: false, status: 0, gone: false, error: error instanceof Error ? error.message : String(error) }
    }
  }
}

export type PushSender = ReturnType<typeof createPushSender>

export function vapidFromEnv (env: { VAPID_PUBLIC_KEY?: string, VAPID_PRIVATE_KEY?: string, VAPID_SUBJECT?: string }): VapidConfig | null {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT) return null
  return { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject: env.VAPID_SUBJECT }
}
