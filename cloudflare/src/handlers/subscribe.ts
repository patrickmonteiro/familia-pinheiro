import type { Env } from '../env'
import { upsertSubscription } from '../services/subscription.repository'
import { json, readJson } from '../utils/http'
import { validateSubscription } from '../utils/validation'

// POST /subscribe — grava (ou atualiza) a inscrição Web Push do dispositivo.
export async function handleSubscribe (request: Request, env: Env): Promise<Response> {
  const input = validateSubscription(await readJson(request))
  const { created } = await upsertSubscription(env.DB, input)
  return json({ ok: true, created }, created ? 201 : 200)
}
