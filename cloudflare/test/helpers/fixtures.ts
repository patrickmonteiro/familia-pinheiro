import { createDecipheriv, createECDH, hkdfSync, randomBytes } from 'node:crypto'
import type { Env } from '../../src/env'
import { createTestD1 } from './d1'

// Simula o navegador: gera as chaves de uma inscrição e sabe descriptografar
// mensagens aes128gcm usando node:crypto (implementação independente da do Worker).
export function createBrowserSubscription (host = 'fcm.googleapis.com') {
  const ecdh = createECDH('prime256v1')
  ecdh.generateKeys()
  const auth = randomBytes(16)
  const endpoint = `https://${host}/fcm/send/${randomBytes(12).toString('hex')}`

  return {
    endpoint,
    keys: {
      p256dh: ecdh.getPublicKey().toString('base64url'),
      auth: auth.toString('base64url')
    },
    decrypt (body: Uint8Array): string {
      const buf = Buffer.from(body)
      const salt = buf.subarray(0, 16)
      const rs = buf.readUInt32BE(16)
      const idlen = buf[20]
      const senderPublic = buf.subarray(21, 21 + idlen)
      const ciphertext = buf.subarray(21 + idlen)
      if (rs !== 4096) throw new Error(`rs inesperado: ${rs}`)

      const ecdhSecret = ecdh.computeSecret(senderPublic)
      const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), senderPublic])
      const ikm = Buffer.from(hkdfSync('sha256', ecdhSecret, auth, keyInfo, 32))
      const cek = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16))
      const nonce = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12))

      const decipher = createDecipheriv('aes-128-gcm', cek, nonce)
      decipher.setAuthTag(ciphertext.subarray(ciphertext.length - 16))
      const plain = Buffer.concat([decipher.update(ciphertext.subarray(0, ciphertext.length - 16)), decipher.final()])
      // Remove padding: último byte não nulo é o delimitador (0x02 = último registro).
      let end = plain.length - 1
      while (end >= 0 && plain[end] === 0) end--
      if (plain[end] !== 0x02) throw new Error('delimitador inválido')
      return plain.subarray(0, end).toString('utf8')
    }
  }
}

export async function generateVapid () {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey) as ArrayBuffer)
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey) as JsonWebKey
  return {
    publicKey: Buffer.from(raw).toString('base64url'),
    privateKey: jwk.d as string,
    subject: 'https://familia-pinheiro.netlify.app',
    verifyKey: pair.publicKey
  }
}

export const APP_ORIGIN = 'https://familia-pinheiro.netlify.app'
export const JSON_URL = `${APP_ORIGIN}/aniversarios.json`

export async function createEnv (overrides: Partial<Env> = {}) {
  const vapid = await generateVapid()
  const env: Env = {
    DB: createTestD1(),
    BIRTHDAYS_JSON_URL: JSON_URL,
    ALLOWED_ORIGINS: APP_ORIGIN,
    APP_URL: APP_ORIGIN,
    VAPID_PUBLIC_KEY: vapid.publicKey,
    VAPID_PRIVATE_KEY: vapid.privateKey,
    VAPID_SUBJECT: vapid.subject,
    ADMIN_TOKEN: 'a'.repeat(40),
    ...overrides
  }
  return { env, vapid }
}

export function birthdaysResponse (pessoas: unknown[]) {
  return new Response(JSON.stringify({ versao: 1, pessoas }), {
    headers: { 'Content-Type': 'application/json' }
  })
}

export function jsonRequest (path: string, body: unknown, headers: Record<string, string> = {}) {
  return new Request(`https://push.example.workers.dev${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: APP_ORIGIN, ...headers },
    body: JSON.stringify(body)
  })
}
