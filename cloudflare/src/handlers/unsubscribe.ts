import type { Env } from '../env'
import { deleteOwnedSubscription } from '../services/subscription.repository'
import { json, readJson } from '../utils/http'
import { validateSubscriptionProof } from '../utils/validation'

// POST /unsubscribe — remove a inscrição. Exige endpoint + keys.auth (prova de posse).
// A linha é apagada (não só desativada): depois de cancelada no navegador, a
// inscrição não serve para mais nada, então não há motivo para guardá-la.
// Idempotente: responde 200 mesmo se a inscrição já não existir.
export async function handleUnsubscribe (request: Request, env: Env): Promise<Response> {
  const { endpoint, auth } = validateSubscriptionProof(await readJson(request))
  const removed = await deleteOwnedSubscription(env.DB, endpoint, auth)
  return json({ ok: true, removed })
}
