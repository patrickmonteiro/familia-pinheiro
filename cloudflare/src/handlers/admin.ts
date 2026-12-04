import type { Env } from '../env'
import { runDailyJob } from '../services/daily-job.service'
import { parseIsoDate } from '../utils/date'
import { HttpError, json, readJson, safeEqual } from '../utils/http'
import { ValidationError } from '../utils/validation'

// Autenticação administrativa: `Authorization: Bearer <ADMIN_TOKEN>`.
// Sem ADMIN_TOKEN configurado, as rotas administrativas ficam desligadas (404).
export async function requireAdmin (request: Request, env: Env): Promise<void> {
  if (!env.ADMIN_TOKEN || env.ADMIN_TOKEN.length < 32) throw new HttpError(404, 'Não encontrado')
  const header = request.headers.get('Authorization') || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  if (!token || !(await safeEqual(token, env.ADMIN_TOKEN))) throw new HttpError(401, 'Não autorizado')
}

// POST /admin/run-daily — executa a rotina diária sob demanda (validação/reprocessamento).
// Corpo opcional: { "date": "YYYY-MM-DD", "dryRun": true }
// A idempotência vale aqui também: rodar de novo não duplica notificações.
export async function handleAdminRunDaily (request: Request, env: Env): Promise<Response> {
  await requireAdmin(request, env)

  const raw = request.headers.get('Content-Type') ? await readJson(request) : {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new ValidationError('corpo inválido')
  const body = raw as Record<string, unknown>
  const date = body.date === undefined ? undefined : parseIsoDate(body.date)
  if (date === null) throw new ValidationError('date deve ser YYYY-MM-DD')

  const result = await runDailyJob(env, { date, dryRun: body.dryRun === true })
  return json({ ok: true, result })
}
