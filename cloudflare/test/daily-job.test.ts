import { describe, expect, it, vi } from 'vitest'
import { runDailyJob } from '../src/services/daily-job.service'
import type { PushResult } from '../src/services/push.service'
import { upsertSubscription } from '../src/services/subscription.repository'
import type { Env } from '../src/env'
import { birthdaysResponse, createBrowserSubscription, createEnv } from './helpers/fixtures'

const PEOPLE = [
  { id: '01-29-Gustavo', nome: 'Gustavo', dia: 29, mes: 1 },
  { id: '01-29-Matheus', nome: 'Matheus', dia: 29, mes: 1 },
  { id: '01-15-Patrick', nome: 'Patrick', dia: 15, mes: 1 },
  { id: '02-29-Leap', nome: 'Leap', dia: 29, mes: 2 }
]

// 29/01/2027 às 08:00 em Brasília.
const CRON_29_JAN = new Date('2027-01-29T11:00:00Z')

const fetchOk = () => vi.fn(async () => birthdaysResponse(PEOPLE)) as unknown as typeof fetch

async function subscribe (env: Env, count: number) {
  const subs = []
  for (let i = 0; i < count; i++) {
    const browser = createBrowserSubscription()
    await upsertSubscription(env.DB, { endpoint: browser.endpoint, ...browser.keys, deviceName: null })
    subs.push(browser)
  }
  return subs
}

function logs (env: Env) {
  return (env.DB as unknown as { raw: { prepare: (s: string) => { all: () => unknown[] } } }).raw
    .prepare('SELECT birthday_key, notification_date, status, sent_at, error_message FROM notification_logs ORDER BY birthday_key')
    .all() as Array<{ birthday_key: string, notification_date: string, status: string, sent_at: string | null, error_message: string | null }>
}

function countSubs (env: Env): number {
  const row = (env.DB as unknown as { raw: { prepare: (s: string) => { get: () => { n: number } } } }).raw
    .prepare('SELECT COUNT(*) AS n FROM push_subscriptions').get()
  return row.n
}

describe('runDailyJob', () => {
  it('envia UMA notificação agregada com os vários aniversariantes do dia', async () => {
    const { env } = await createEnv()
    await subscribe(env, 2)
    const sender = vi.fn(async (): Promise<PushResult> => ({ ok: true, status: 201, gone: false }))

    const result = await runDailyJob(env, { now: CRON_29_JAN, fetchImpl: fetchOk(), sender })

    expect(result.date).toBe('2027-01-29')
    expect(result.notified).toEqual(['01-29-Gustavo', '01-29-Matheus'])
    expect(result.delivered).toBe(2)
    expect(sender).toHaveBeenCalledTimes(2)
    expect(sender.mock.calls[0][1]).toMatchObject({
      title: '🎉 Aniversários de hoje!',
      url: '/niver'
    })
    expect(logs(env).map(l => [l.birthday_key, l.notification_date, l.status])).toEqual([
      ['01-29-Gustavo', '2027-01-29', 'sent'],
      ['01-29-Matheus', '2027-01-29', 'sent']
    ])
  })

  it('reexecução no mesmo dia não duplica a notificação (idempotente)', async () => {
    const { env } = await createEnv()
    await subscribe(env, 1)
    const sender = vi.fn(async (): Promise<PushResult> => ({ ok: true, status: 201, gone: false }))

    await runDailyJob(env, { now: CRON_29_JAN, fetchImpl: fetchOk(), sender })
    const second = await runDailyJob(env, { now: CRON_29_JAN, fetchImpl: fetchOk(), sender })

    expect(sender).toHaveBeenCalledTimes(1)
    expect(second.notified).toEqual([])
    expect(second.skipped).toEqual(['01-29-Gustavo', '01-29-Matheus'])
    expect(logs(env)).toHaveLength(2)
  })

  it('execuções simultâneas: só uma reserva o aniversário', async () => {
    const { env } = await createEnv()
    await subscribe(env, 1)
    const sender = vi.fn(async (): Promise<PushResult> => ({ ok: true, status: 201, gone: false }))
    await Promise.all([
      runDailyJob(env, { now: CRON_29_JAN, fetchImpl: fetchOk(), sender }),
      runDailyJob(env, { now: CRON_29_JAN, fetchImpl: fetchOk(), sender })
    ])
    expect(sender).toHaveBeenCalledTimes(1)
  })

  it('sem aniversariantes, não envia nem grava histórico', async () => {
    const { env } = await createEnv()
    await subscribe(env, 1)
    const sender = vi.fn()
    const result = await runDailyJob(env, { now: new Date('2027-01-30T11:00:00Z'), fetchImpl: fetchOk(), sender })
    expect(result.birthdays).toEqual([])
    expect(sender).not.toHaveBeenCalled()
    expect(logs(env)).toHaveLength(0)
  })

  it('29/02 é notificado em 28/02 nos anos não bissextos', async () => {
    const { env } = await createEnv()
    await subscribe(env, 1)
    const sender = vi.fn(async (): Promise<PushResult> => ({ ok: true, status: 201, gone: false }))
    const result = await runDailyJob(env, { now: new Date('2027-02-28T11:00:00Z'), fetchImpl: fetchOk(), sender })
    expect(result.notified).toEqual(['02-29-Leap'])
    expect(sender.mock.calls[0][1]).toMatchObject({ title: '🎂 Hoje é aniversário!' })
  })

  it('falha em um dispositivo não impede o envio aos demais e remove inscrições expiradas', async () => {
    const { env } = await createEnv()
    const [a, b, c] = await subscribe(env, 3)
    const sender = vi.fn(async (target: { endpoint: string }): Promise<PushResult> => {
      if (target.endpoint === a.endpoint) return { ok: false, status: 410, gone: true, error: 'gone' }
      if (target.endpoint === b.endpoint) return { ok: false, status: 0, gone: false, error: 'rede' }
      return { ok: true, status: 201, gone: false }
    })

    const result = await runDailyJob(env, { now: CRON_29_JAN, fetchImpl: fetchOk(), sender })

    expect(sender).toHaveBeenCalledTimes(3)
    expect(result).toMatchObject({ delivered: 1, failed: 2, removed: 1 })
    expect(countSubs(env)).toBe(2) // a inscrição expirada (410) foi apagada
    const [log] = logs(env)
    expect(log.status).toBe('partial')
    expect(log.error_message).toContain('HTTP 410: 1')
    expect(log.error_message).not.toContain(c.endpoint) // não grava endpoints no histórico
  })

  it('quando nenhum dispositivo recebe, marca "failed" e permite nova tentativa', async () => {
    const { env } = await createEnv()
    await subscribe(env, 2)
    const failing = vi.fn(async (): Promise<PushResult> => ({ ok: false, status: 500, gone: false }))
    const first = await runDailyJob(env, { now: CRON_29_JAN, fetchImpl: fetchOk(), sender: failing })
    expect(first.delivered).toBe(0)
    expect(logs(env).every(l => l.status === 'failed')).toBe(true)

    const working = vi.fn(async (): Promise<PushResult> => ({ ok: true, status: 201, gone: false }))
    const retry = await runDailyJob(env, { now: CRON_29_JAN, fetchImpl: fetchOk(), sender: working })
    expect(retry.notified).toHaveLength(2)
    expect(working).toHaveBeenCalledTimes(2)
    expect(logs(env).every(l => l.status === 'sent')).toBe(true)
  })

  it('sem inscrições, registra "no_subscribers"', async () => {
    const { env } = await createEnv()
    const sender = vi.fn()
    await runDailyJob(env, { now: CRON_29_JAN, fetchImpl: fetchOk(), sender })
    expect(sender).not.toHaveBeenCalled()
    expect(logs(env).every(l => l.status === 'no_subscribers')).toBe(true)
  })

  it('JSON indisponível: a execução falha sem reservar nada (o próximo cron/reexecução envia)', async () => {
    const { env } = await createEnv()
    await subscribe(env, 1)
    const sender = vi.fn()
    const down = vi.fn(async () => new Response('', { status: 404 })) as unknown as typeof fetch

    await expect(runDailyJob(env, { now: CRON_29_JAN, fetchImpl: down, sender })).rejects.toThrow(/HTTP 404/)
    expect(sender).not.toHaveBeenCalled()
    expect(logs(env)).toHaveLength(0)
  })

  it('dryRun não envia nem grava', async () => {
    const { env } = await createEnv()
    await subscribe(env, 1)
    const sender = vi.fn()
    const result = await runDailyJob(env, { now: CRON_29_JAN, fetchImpl: fetchOk(), sender, dryRun: true })
    expect(result).toMatchObject({ dryRun: true, subscriptions: 1, birthdays: ['01-29-Gustavo', '01-29-Matheus'] })
    expect(sender).not.toHaveBeenCalled()
    expect(logs(env)).toHaveLength(0)
  })

  it('envia de verdade (criptografado) quando usa o sender padrão', async () => {
    const { env } = await createEnv()
    const [browser] = await subscribe(env, 1)
    const pushes: Array<{ url: string, body: Uint8Array }> = []
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === env.BIRTHDAYS_JSON_URL) return birthdaysResponse(PEOPLE)
      pushes.push({ url, body: init!.body as Uint8Array })
      return new Response(null, { status: 201 })
    })
    vi.stubGlobal('fetch', fetchMock)
    try {
      await runDailyJob(env, { now: new Date('2027-01-15T11:00:00Z') })
    } finally {
      vi.unstubAllGlobals()
    }
    expect(pushes).toHaveLength(1)
    expect(JSON.parse(browser.decrypt(pushes[0].body))).toMatchObject({
      title: '🎂 Hoje é aniversário!',
      body: expect.stringContaining('Patrick')
    })
  })
})
