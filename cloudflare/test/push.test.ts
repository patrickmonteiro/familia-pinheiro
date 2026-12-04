import { describe, expect, it, vi } from 'vitest'
import { createPushSender, createVapidJwt, encryptPayload } from '../src/services/push.service'
import { createBrowserSubscription, generateVapid } from './helpers/fixtures'

const decoder = new TextDecoder()

describe('encryptPayload (RFC 8291 / aes128gcm)', () => {
  it('o "navegador" consegue descriptografar com uma implementação independente', async () => {
    const browser = createBrowserSubscription()
    const message = JSON.stringify({ title: '🎂 Hoje é aniversário!', body: 'Olá, família' })
    const body = await encryptPayload(browser.keys, new TextEncoder().encode(message))
    expect(browser.decrypt(body)).toBe(message)
  })

  it('cada envio usa sal e chave efêmera novos', async () => {
    const browser = createBrowserSubscription()
    const payload = new TextEncoder().encode('x')
    const a = await encryptPayload(browser.keys, payload)
    const b = await encryptPayload(browser.keys, payload)
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(false)
  })

  it('falha com outra chave (auth diferente)', async () => {
    const browser = createBrowserSubscription()
    const other = createBrowserSubscription()
    const body = await encryptPayload({ ...browser.keys, auth: other.keys.auth }, new TextEncoder().encode('x'))
    expect(() => browser.decrypt(body)).toThrow()
  })
})

describe('createVapidJwt', () => {
  it('gera JWT ES256 válido com aud, exp (<= 24h) e sub', async () => {
    const vapid = await generateVapid()
    const now = 1_800_000_000
    const jwt = await createVapidJwt('https://fcm.googleapis.com', vapid, now)
    const [header, claims, signature] = jwt.split('.')

    expect(JSON.parse(decoder.decode(Buffer.from(header, 'base64url')))).toEqual({ typ: 'JWT', alg: 'ES256' })
    const payload = JSON.parse(decoder.decode(Buffer.from(claims, 'base64url')))
    expect(payload.aud).toBe('https://fcm.googleapis.com')
    expect(payload.sub).toBe(vapid.subject)
    expect(payload.exp - now).toBeLessThanOrEqual(24 * 60 * 60)

    const valid = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' }, vapid.verifyKey,
      Buffer.from(signature, 'base64url'), new TextEncoder().encode(`${header}.${claims}`)
    )
    expect(valid).toBe(true)
  })
})

describe('createPushSender', () => {
  it('envia com os cabeçalhos do Web Push e o corpo criptografado', async () => {
    const vapid = await generateVapid()
    const browser = createBrowserSubscription()
    const fetchMock = vi.fn(async () => new Response(null, { status: 201 }))
    const send = createPushSender(vapid, fetchMock as unknown as typeof fetch)

    const result = await send({ endpoint: browser.endpoint, ...browser.keys }, { title: 'Oi' }, { ttl: 60, topic: 'aniv' })
    expect(result).toMatchObject({ ok: true, status: 201, gone: false })

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    const headers = init.headers as Record<string, string>
    expect(url).toBe(browser.endpoint)
    expect(headers['Content-Encoding']).toBe('aes128gcm')
    expect(headers.TTL).toBe('60')
    expect(headers.Topic).toBe('aniv')
    expect(headers.Authorization).toMatch(new RegExp(`^vapid t=[\\w-]+\\.[\\w-]+\\.[\\w-]+, k=${vapid.publicKey}$`))
    expect(JSON.parse(browser.decrypt(init.body as Uint8Array))).toEqual({ title: 'Oi' })
  })

  it('marca 404/410 como inscrição expirada', async () => {
    const vapid = await generateVapid()
    const browser = createBrowserSubscription()
    for (const status of [404, 410]) {
      const send = createPushSender(vapid, (async () => new Response('gone', { status })) as unknown as typeof fetch)
      expect(await send({ endpoint: browser.endpoint, ...browser.keys }, {})).toMatchObject({ ok: false, gone: true, status })
    }
  })

  it('falha de rede não lança exceção (vira resultado com erro)', async () => {
    const vapid = await generateVapid()
    const browser = createBrowserSubscription()
    const send = createPushSender(vapid, (async () => { throw new TypeError('offline') }) as unknown as typeof fetch)
    expect(await send({ endpoint: browser.endpoint, ...browser.keys }, {})).toMatchObject({ ok: false, gone: false, status: 0 })
  })
})
