import { afterEach, describe, expect, it, vi } from 'vitest'
import worker, { handleRequest } from '../src/index'
import { handleTest } from '../src/handlers/test'
import type { PushResult } from '../src/services/push.service'
import { APP_ORIGIN, createBrowserSubscription, createEnv, jsonRequest } from './helpers/fixtures'
import type { Env } from '../src/env'

function rows (env: Env) {
  return (env.DB as unknown as { raw: { prepare: (s: string) => { all: () => unknown[] } } }).raw
    .prepare('SELECT * FROM push_subscriptions').all() as Array<Record<string, unknown>>
}

afterEach(() => vi.unstubAllGlobals())

describe('POST /subscribe', () => {
  it('grava a inscrição com os campos esperados', async () => {
    const { env } = await createEnv()
    const browser = createBrowserSubscription()
    const response = await handleRequest(jsonRequest('/subscribe', { ...browser, deviceName: 'Android' }), env)

    expect(response.status).toBe(201)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(APP_ORIGIN)
    const [row] = rows(env)
    expect(row).toMatchObject({
      endpoint: browser.endpoint,
      p256dh: browser.keys.p256dh,
      auth: browser.keys.auth,
      device_name: 'Android',
      active: 1
    })
    expect(row.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(Object.keys(row).sort()).toEqual(['active', 'auth', 'created_at', 'device_name', 'endpoint', 'id', 'p256dh', 'updated_at'])
  })

  it('inscrição duplicada (mesmo endpoint) não cria nova linha, só atualiza', async () => {
    const { env } = await createEnv()
    const browser = createBrowserSubscription()
    await handleRequest(jsonRequest('/subscribe', browser), env)
    const [before] = rows(env)
    const again = await handleRequest(jsonRequest('/subscribe', { ...browser, deviceName: 'iPhone' }), env)

    expect(again.status).toBe(200)
    expect(await again.json()).toMatchObject({ created: false })
    const all = rows(env)
    expect(all).toHaveLength(1)
    expect(all[0].id).toBe(before.id)
    expect(all[0].device_name).toBe('iPhone')
  })

  it.each([
    ['endpoint fora dos serviços de push', { endpoint: 'https://evil.example.com/x' }],
    ['endpoint http', { endpoint: 'http://fcm.googleapis.com/fcm/send/x' }],
    ['p256dh curta', { keys: { p256dh: 'AAAA', auth: 'AAAAAAAAAAAAAAAAAAAAAA' } }],
    ['auth ausente', { keys: { p256dh: createBrowserSubscription().keys.p256dh } }]
  ])('rejeita payload inválido: %s', async (_, patch) => {
    const { env } = await createEnv()
    const response = await handleRequest(jsonRequest('/subscribe', { ...createBrowserSubscription(), ...patch }), env)
    expect(response.status).toBe(400)
    expect(rows(env)).toHaveLength(0)
  })

  it('aceita os hosts dos serviços de push conhecidos', async () => {
    const { env } = await createEnv()
    for (const host of ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com', 'wns2-by3p.notify.windows.com']) {
      const response = await handleRequest(jsonRequest('/subscribe', createBrowserSubscription(host)), env)
      expect(response.status).toBe(201)
    }
  })

  it('exige application/json e limita o tamanho do corpo', async () => {
    const { env } = await createEnv()
    const textPlain = await handleRequest(jsonRequest('/subscribe', createBrowserSubscription(), { 'Content-Type': 'text/plain' }), env)
    expect(textPlain.status).toBe(415)
    const huge = await handleRequest(jsonRequest('/subscribe', { ...createBrowserSubscription(), deviceName: 'x'.repeat(5000) }), env)
    expect(huge.status).toBe(413)
  })
})

describe('CORS e limites', () => {
  it('recusa outras origens', async () => {
    const { env } = await createEnv()
    const response = await handleRequest(jsonRequest('/subscribe', createBrowserSubscription(), { Origin: 'https://outro.site' }), env)
    expect(response.status).toBe(403)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull()
  })

  it('responde ao preflight só para a origem do PWA', async () => {
    const { env } = await createEnv()
    const preflight = (origin: string) => handleRequest(new Request('https://x.dev/subscribe', {
      method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'POST' }
    }), env)
    expect((await preflight(APP_ORIGIN)).status).toBe(204)
    expect((await preflight('https://outro.site')).status).toBe(403)
  })

  it('aplica o rate limit por IP', async () => {
    const limit = vi.fn(async () => ({ success: false }))
    const { env } = await createEnv({ RATE_LIMITER: { limit } as unknown as RateLimit })
    const response = await handleRequest(jsonRequest('/subscribe', createBrowserSubscription(), { 'CF-Connecting-IP': '1.2.3.4' }), env)
    expect(response.status).toBe(429)
    expect(limit).toHaveBeenCalledWith({ key: '1.2.3.4:/subscribe' })
  })

  it('rotas desconhecidas e métodos errados', async () => {
    const { env } = await createEnv()
    expect((await handleRequest(new Request('https://x.dev/nada'), env)).status).toBe(404)
    expect((await handleRequest(new Request('https://x.dev/subscribe'), env)).status).toBe(405)
  })
})

describe('POST /unsubscribe', () => {
  it('remove a inscrição quando endpoint e auth batem', async () => {
    const { env } = await createEnv()
    const browser = createBrowserSubscription()
    await handleRequest(jsonRequest('/subscribe', browser), env)

    const wrongAuth = await handleRequest(jsonRequest('/unsubscribe', {
      endpoint: browser.endpoint, keys: { auth: createBrowserSubscription().keys.auth }
    }), env)
    expect(await wrongAuth.json()).toMatchObject({ removed: false })
    expect(rows(env)).toHaveLength(1)

    const ok = await handleRequest(jsonRequest('/unsubscribe', browser), env)
    expect(ok.status).toBe(200)
    expect(await ok.json()).toMatchObject({ removed: true })
    expect(rows(env)).toHaveLength(0)

    // idempotente
    const again = await handleRequest(jsonRequest('/unsubscribe', browser), env)
    expect(again.status).toBe(200)
  })
})

describe('POST /test', () => {
  const ok = async (): Promise<PushResult> => ({ ok: true, status: 201, gone: false })

  it('envia só para a própria inscrição (exige auth correto)', async () => {
    const { env } = await createEnv()
    const browser = createBrowserSubscription()
    await handleRequest(jsonRequest('/subscribe', browser), env)
    const sender = vi.fn(ok)

    const denied = await handleRequest(jsonRequest('/test', {
      endpoint: browser.endpoint, keys: { auth: createBrowserSubscription().keys.auth }
    }), env)
    expect(denied.status).toBe(404)

    const response = await handleTest(jsonRequest('/test', browser), env, sender)
    expect(response.status).toBe(200)
    expect(sender).toHaveBeenCalledWith(expect.objectContaining({ endpoint: browser.endpoint }), expect.objectContaining({ url: '/niver' }), expect.anything())
  })

  it('limita testes por inscrição', async () => {
    const limit = vi.fn(async () => ({ success: false }))
    const { env } = await createEnv({ TEST_RATE_LIMITER: { limit } as unknown as RateLimit })
    const browser = createBrowserSubscription()
    const response = await handleRequest(jsonRequest('/test', browser), env)
    expect(response.status).toBe(429)
  })

  it('inscrição expirada no teste é removida e retorna 410', async () => {
    const { env } = await createEnv()
    const browser = createBrowserSubscription()
    await handleRequest(jsonRequest('/subscribe', browser), env)
    const gone = vi.fn(async (): Promise<PushResult> => ({ ok: false, status: 410, gone: true }))
    const response = await handleTest(jsonRequest('/test', browser), env, gone).catch(e => e)
    expect(response.status).toBe(410)
    expect(rows(env)).toHaveLength(0)
  })

  it('envia de verdade pelo roteador (VAPID configurado)', async () => {
    const { env } = await createEnv()
    const browser = createBrowserSubscription()
    await handleRequest(jsonRequest('/subscribe', browser), env)
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response(null, { status: 201 }))
    vi.stubGlobal('fetch', fetchMock)

    const response = await handleRequest(jsonRequest('/test', browser), env)
    expect(response.status).toBe(200)
    const body = fetchMock.mock.calls[0][1]!.body as Uint8Array
    expect(JSON.parse(browser.decrypt(body)).title).toContain('Notificações ativadas')
  })

  it('sem VAPID configurado responde 503 sem expor detalhes', async () => {
    const { env } = await createEnv({ VAPID_PRIVATE_KEY: undefined })
    const browser = createBrowserSubscription()
    await handleRequest(jsonRequest('/subscribe', browser), env)
    const response = await handleRequest(jsonRequest('/test', browser), env)
    expect(response.status).toBe(503)
  })
})

describe('GET /health', () => {
  it('retorna estado básico sem informações sensíveis', async () => {
    const { env } = await createEnv()
    const response = await handleRequest(new Request('https://x.dev/health'), env)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: 'ok', database: 'ok' })
  })
})

describe('POST /admin/run-daily', () => {
  it('exige o token administrativo', async () => {
    const { env } = await createEnv()
    const noToken = await handleRequest(jsonRequest('/admin/run-daily', {}), env)
    expect(noToken.status).toBe(401)
    const wrong = await handleRequest(jsonRequest('/admin/run-daily', {}, { Authorization: 'Bearer errado' }), env)
    expect(wrong.status).toBe(401)
  })

  it('fica desligado sem ADMIN_TOKEN', async () => {
    const { env } = await createEnv({ ADMIN_TOKEN: undefined })
    const response = await handleRequest(jsonRequest('/admin/run-daily', {}, { Authorization: 'Bearer ' }), env)
    expect(response.status).toBe(404)
  })

  it('executa em modo dryRun para uma data', async () => {
    const { env } = await createEnv()
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ pessoas: [{ nome: 'Ana', dia: 1, mes: 3 }] }), {
      headers: { 'Content-Type': 'application/json' }
    })))
    const response = await handleRequest(jsonRequest('/admin/run-daily', { date: '2027-03-01', dryRun: true }, {
      Authorization: `Bearer ${env.ADMIN_TOKEN}`
    }), env)
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ result: { date: '2027-03-01', birthdays: ['03-01-Ana'], dryRun: true } })
  })
})

describe('scheduled', () => {
  it('o cron roda a rotina diária com o horário agendado', async () => {
    const { env } = await createEnv()
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ pessoas: [] }), {
      headers: { 'Content-Type': 'application/json' }
    })))
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    await worker.scheduled({ scheduledTime: Date.parse('2027-01-29T11:00:00Z'), cron: '0 11 * * *' } as ScheduledController, env, {} as ExecutionContext)
    expect(log.mock.calls[0][1]).toContain('"date":"2027-01-29"')
  })

  it('JSON indisponível marca a execução do cron como falha', async () => {
    const { env } = await createEnv()
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(worker.scheduled({ scheduledTime: Date.now(), cron: '0 11 * * *' } as ScheduledController, env, {} as ExecutionContext))
      .rejects.toThrow(/HTTP 404/)
  })
})
