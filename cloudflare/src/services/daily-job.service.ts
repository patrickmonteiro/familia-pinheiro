// Rotina diária (Cron Trigger): avisa todos os dispositivos sobre os aniversariantes do dia.
//
// Idempotência: antes de enviar, cada aniversariante é "reservado" em
// notification_logs com UNIQUE(birthday_key, notification_date). Só os que
// foram reservados nesta execução entram na notificação. Assim, rodar o cron de
// novo no mesmo dia (reexecução manual, retry) não repete nada.
//
// Exceção deliberada: uma reserva com status 'failed' (nenhum dispositivo
// recebeu) pode ser retomada numa nova execução, já que ninguém foi notificado.
// Envios 'partial' não são repetidos, para não duplicar em quem já recebeu.

import type { Env } from '../env'
import { type CalendarDate, todayInSaoPaulo } from '../utils/date'
import { birthdaysOn, buildBirthdayMessage, fetchBirthdays, type Person } from './birthday.service'
import { createPushSender, type PushSender, vapidFromEnv } from './push.service'
import { deleteSubscriptionsById, listActiveSubscriptions } from './subscription.repository'

export interface DailyJobResult {
  date: string
  birthdays: string[] // ids dos aniversariantes do dia
  notified: string[] // ids reservados e processados nesta execução
  skipped: string[] // já processados antes (duplicidade evitada)
  subscriptions: number
  delivered: number
  failed: number
  removed: number
  dryRun: boolean
}

export interface DailyJobOptions {
  now?: Date
  date?: CalendarDate // sobrescreve "hoje" (endpoint administrativo)
  dryRun?: boolean
  fetchImpl?: typeof fetch
  sender?: PushSender
}

// No plano gratuito, cada execução pode fazer 50 subrequests (1 para o JSON + 1 por dispositivo).
const FREE_PLAN_PUSH_WARNING = 45

async function claimBirthdays (db: D1Database, people: Person[], date: string): Promise<Person[]> {
  const statements = people.map(person => db.prepare(
    `INSERT INTO notification_logs (birthday_key, notification_date, status)
     VALUES (?1, ?2, 'processing')
     ON CONFLICT (birthday_key, notification_date) DO UPDATE SET
       status = 'processing', error_message = NULL
     WHERE notification_logs.status = 'failed'`
  ).bind(person.id, date))
  const results = await db.batch(statements)
  return people.filter((_, index) => (results[index].meta.changes ?? 0) > 0)
}

async function finishBirthdays (db: D1Database, people: Person[], date: string, status: string, errorMessage: string | null, sentAt: string | null) {
  await db.batch(people.map(person => db.prepare(
    `UPDATE notification_logs SET status = ?1, error_message = ?2, sent_at = ?3
     WHERE birthday_key = ?4 AND notification_date = ?5`
  ).bind(status, errorMessage, sentAt, person.id, date)))
}

export async function runDailyJob (env: Env, options: DailyJobOptions = {}): Promise<DailyJobResult> {
  const now = options.now ?? new Date()
  const date = options.date ?? todayInSaoPaulo(now)
  const dryRun = options.dryRun ?? false

  const people = await fetchBirthdays(env.BIRTHDAYS_JSON_URL, options.fetchImpl)
  const todays = birthdaysOn(people, date)
  const result: DailyJobResult = {
    date: date.iso,
    birthdays: todays.map(p => p.id),
    notified: [],
    skipped: [],
    subscriptions: 0,
    delivered: 0,
    failed: 0,
    removed: 0,
    dryRun
  }

  if (!todays.length) return result

  if (dryRun) {
    result.subscriptions = (await listActiveSubscriptions(env.DB)).length
    return result
  }

  const sender = options.sender ?? (() => {
    const vapid = vapidFromEnv(env)
    if (!vapid) throw new Error('VAPID não configurado (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT)')
    return createPushSender(vapid)
  })()

  const claimed = await claimBirthdays(env.DB, todays, date.iso)
  result.notified = claimed.map(p => p.id)
  result.skipped = todays.filter(p => !claimed.includes(p)).map(p => p.id)
  if (!claimed.length) return result

  try {
    const subscriptions = await listActiveSubscriptions(env.DB)
    result.subscriptions = subscriptions.length

    if (!subscriptions.length) {
      await finishBirthdays(env.DB, claimed, date.iso, 'no_subscribers', null, null)
      return result
    }
    if (subscriptions.length > FREE_PLAN_PUSH_WARNING) {
      console.warn(`${subscriptions.length} inscrições: perto do limite de 50 subrequests do plano gratuito`)
    }

    const message = buildBirthdayMessage(claimed, date)
    // allSettled + try/catch no sender: a falha de um dispositivo não afeta os demais.
    const outcomes = await Promise.all(subscriptions.map(subscription =>
      sender(subscription, message, { ttl: 12 * 60 * 60, urgency: 'normal', topic: `aniv-${date.iso.replace(/-/g, '')}` })
    ))

    const goneIds: string[] = []
    const errors = new Map<string, number>()
    outcomes.forEach((outcome, index) => {
      if (outcome.ok) {
        result.delivered++
        return
      }
      result.failed++
      if (outcome.gone) goneIds.push(subscriptions[index].id)
      const reason = outcome.status ? `HTTP ${outcome.status}` : 'rede'
      errors.set(reason, (errors.get(reason) ?? 0) + 1)
    })

    await deleteSubscriptionsById(env.DB, goneIds)
    result.removed = goneIds.length

    // Inscrições expiradas não contam como falha do envio: o dispositivo já não existe.
    const realFailures = result.failed - goneIds.length
    const status = result.delivered === 0 && realFailures > 0
      ? 'failed'
      : realFailures > 0 ? 'partial' : result.delivered > 0 ? 'sent' : 'no_subscribers'
    const summary = errors.size
      ? `${result.failed} de ${subscriptions.length} envios falharam (${[...errors].map(([k, v]) => `${k}: ${v}`).join(', ')}); ${goneIds.length} inscrição(ões) expirada(s) removida(s)`
      : null

    await finishBirthdays(env.DB, claimed, date.iso, status, summary, result.delivered ? now.toISOString() : null)
    return result
  } catch (error) {
    // Erro inesperado depois da reserva. Se ninguém recebeu, marca 'failed' para
    // permitir nova tentativa; se alguém já recebeu, 'partial' (não reenvia).
    const message = error instanceof Error ? error.message.slice(0, 500) : 'erro desconhecido'
    const status = result.delivered ? 'partial' : 'failed'
    await finishBirthdays(env.DB, claimed, date.iso, status, message, result.delivered ? now.toISOString() : null).catch(() => {})
    throw error
  }
}
