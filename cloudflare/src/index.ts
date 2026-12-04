// Worker de notificações push da Família Pinheiro.
//
//   GET  /health            estado básico da API
//   POST /subscribe         grava a inscrição Web Push
//   POST /unsubscribe       remove a inscrição (exige prova de posse)
//   POST /test              envia notificação de teste à própria inscrição
//   POST /admin/run-daily   executa a rotina diária (Bearer ADMIN_TOKEN)
//
// Cron Trigger (wrangler.jsonc): 11:00 UTC = 08:00 em Brasília -> runDailyJob.

import type { Env } from './env'
import { handleAdminRunDaily } from './handlers/admin'
import { handleSubscribe } from './handlers/subscribe'
import { handleTest } from './handlers/test'
import { handleUnsubscribe } from './handlers/unsubscribe'
import { BirthdaysUnavailableError } from './services/birthday.service'
import { runDailyJob } from './services/daily-job.service'
import { clientIp, corsHeaders, HttpError, isOriginAllowed, isRateLimited, json } from './utils/http'
import { ValidationError } from './utils/validation'

type Handler = (request: Request, env: Env) => Promise<Response>

const POST_ROUTES: Record<string, Handler> = {
  '/subscribe': handleSubscribe,
  '/unsubscribe': handleUnsubscribe,
  '/test': (request, env) => handleTest(request, env),
  '/admin/run-daily': handleAdminRunDaily
}

async function health (env: Env): Promise<Response> {
  let database = 'ok'
  try {
    await env.DB.prepare('SELECT 1').first()
  } catch {
    database = 'error'
  }
  return json({ status: database === 'ok' ? 'ok' : 'degraded', database }, database === 'ok' ? 200 : 503)
}

async function route (request: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(request.url)

  if (request.method === 'GET' && pathname === '/health') return health(env)

  const handler = POST_ROUTES[pathname]
  if (!handler) throw new HttpError(404, 'Não encontrado')
  if (request.method !== 'POST') throw new HttpError(405, 'Método não permitido')

  // Navegadores de outras origens são recusados (CORS restrito ao PWA).
  if (!isOriginAllowed(request, env)) throw new HttpError(403, 'Origem não permitida')

  if (await isRateLimited(env.RATE_LIMITER, `${clientIp(request)}:${pathname}`)) {
    throw new HttpError(429, 'Muitas requisições. Tente novamente em instantes.')
  }

  return handler(request, env)
}

export async function handleRequest (request: Request, env: Env): Promise<Response> {
  const cors = corsHeaders(request, env)

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: cors['Access-Control-Allow-Origin'] ? 204 : 403, headers: cors })
  }

  let response: Response
  try {
    response = await route(request, env)
  } catch (error) {
    if (error instanceof HttpError) {
      response = json({ ok: false, error: error.message }, error.status)
    } else if (error instanceof ValidationError) {
      response = json({ ok: false, error: error.message }, 400)
    } else if (error instanceof BirthdaysUnavailableError) {
      console.error('aniversários indisponíveis', error.message)
      response = json({ ok: false, error: `Aniversários indisponíveis: ${error.message}` }, 502)
    } else {
      // Detalhes só no log; o cliente recebe mensagem genérica.
      console.error('erro inesperado', error)
      response = json({ ok: false, error: 'Erro interno' }, 500)
    }
  }

  for (const [name, value] of Object.entries(cors)) response.headers.set(name, value)
  return response
}

export default {
  fetch: handleRequest,

  async scheduled (controller, env) {
    try {
      const result = await runDailyJob(env, { now: new Date(controller.scheduledTime) })
      console.log('rotina diária concluída', JSON.stringify(result))
    } catch (error) {
      const kind = error instanceof BirthdaysUnavailableError ? 'aniversários indisponíveis' : 'falha'
      console.error(`rotina diária: ${kind}`, error)
      throw error // marca a execução do cron como falha no painel
    }
  }
} satisfies ExportedHandler<Env>
