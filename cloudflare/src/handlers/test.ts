import type { Env } from '../env'
import { createPushSender, type PushSender, vapidFromEnv } from '../services/push.service'
import { deleteSubscriptionsById, findOwnedSubscription } from '../services/subscription.repository'
import { HttpError, isRateLimited, json, readJson } from '../utils/http'
import { validateSubscriptionProof } from '../utils/validation'

// POST /test — envia uma notificação de teste para a PRÓPRIA inscrição.
//
// Proteção (o app não tem login): o pedido precisa trazer endpoint + keys.auth
// da inscrição, e os dois precisam bater com o banco. O `auth` é um segredo de
// 16 bytes que só o navegador inscrito conhece, então ninguém consegue disparar
// testes para o aparelho de outra pessoa. Além disso, há limite por inscrição
// (TEST_RATE_LIMITER) e por IP (RATE_LIMITER, aplicado no roteador).
export async function handleTest (request: Request, env: Env, sender?: PushSender): Promise<Response> {
  const { endpoint, auth } = validateSubscriptionProof(await readJson(request))

  if (await isRateLimited(env.TEST_RATE_LIMITER, `test:${endpoint}`)) {
    throw new HttpError(429, 'Muitos testes seguidos. Aguarde um minuto.')
  }

  const subscription = await findOwnedSubscription(env.DB, endpoint, auth)
  if (!subscription) throw new HttpError(404, 'Inscrição não encontrada')

  const send = sender ?? (() => {
    const vapid = vapidFromEnv(env)
    if (!vapid) throw new HttpError(503, 'Notificações não configuradas no servidor')
    return createPushSender(vapid)
  })()

  const result = await send(subscription, {
    title: '🔔 Notificações ativadas!',
    body: 'Tudo certo! Você vai receber um aviso às 8h nos dias de aniversário da família.',
    url: '/niver',
    tag: 'teste'
  }, { ttl: 60 * 60, urgency: 'high' })

  if (result.gone) {
    await deleteSubscriptionsById(env.DB, [subscription.id])
    throw new HttpError(410, 'Inscrição expirada. Ative as notificações novamente.')
  }
  if (!result.ok) {
    console.error('falha no envio de teste', result.status, result.error)
    throw new HttpError(502, 'O serviço de push recusou o envio')
  }
  return json({ ok: true })
}
