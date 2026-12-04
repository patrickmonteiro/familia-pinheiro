// Acesso ao D1 para as inscrições Web Push.

import type { SubscriptionInput } from '../utils/validation'

export interface StoredSubscription {
  id: string
  endpoint: string
  p256dh: string
  auth: string
}

// Insere ou atualiza pelo endpoint (UNIQUE): o mesmo dispositivo nunca gera duas linhas.
// Reinscrever reativa e atualiza as chaves.
export async function upsertSubscription (db: D1Database, input: SubscriptionInput, now = new Date()): Promise<{ id: string, created: boolean }> {
  const id = crypto.randomUUID()
  const timestamp = now.toISOString()
  const row = await db.prepare(
    `INSERT INTO push_subscriptions (id, endpoint, p256dh, auth, device_name, active, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, ?6)
     ON CONFLICT (endpoint) DO UPDATE SET
       p256dh = excluded.p256dh,
       auth = excluded.auth,
       device_name = excluded.device_name,
       active = 1,
       updated_at = excluded.updated_at
     RETURNING id`
  ).bind(id, input.endpoint, input.p256dh, input.auth, input.deviceName, timestamp).first<{ id: string }>()

  if (!row) throw new Error('falha ao gravar inscrição')
  return { id: row.id, created: row.id === id }
}

// Busca a inscrição só se endpoint E auth baterem (prova de posse).
export async function findOwnedSubscription (db: D1Database, endpoint: string, auth: string): Promise<StoredSubscription | null> {
  return db.prepare(
    'SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE endpoint = ?1 AND auth = ?2 AND active = 1'
  ).bind(endpoint, auth).first<StoredSubscription>()
}

export async function deleteOwnedSubscription (db: D1Database, endpoint: string, auth: string): Promise<boolean> {
  const result = await db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?1 AND auth = ?2')
    .bind(endpoint, auth).run()
  return (result.meta.changes ?? 0) > 0
}

export async function listActiveSubscriptions (db: D1Database): Promise<StoredSubscription[]> {
  const { results } = await db.prepare(
    'SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE active = 1 ORDER BY created_at'
  ).all<StoredSubscription>()
  return results
}

export async function deleteSubscriptionsById (db: D1Database, ids: string[]): Promise<void> {
  if (!ids.length) return
  await db.batch(ids.map(id => db.prepare('DELETE FROM push_subscriptions WHERE id = ?1').bind(id)))
}
