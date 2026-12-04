import type { Env } from '../env'
import { ValidationError } from './validation'

const MAX_BODY_BYTES = 4096

export class HttpError extends Error {
  constructor (readonly status: number, message: string) {
    super(message)
  }
}

export function allowedOrigins (env: Env): string[] {
  return (env.ALLOWED_ORIGINS || '')
    .split(',')
    .map(origin => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean)
}

// CORS restrito: só ecoa a origem se ela estiver na lista. Requisições sem Origin
// (curl, cron) não são de navegador e seguem sem cabeçalhos CORS.
export function corsHeaders (request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('Origin')
  if (!origin || !allowedOrigins(env).includes(origin)) return {}
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  }
}

export function isOriginAllowed (request: Request, env: Env): boolean {
  const origin = request.headers.get('Origin')
  return !origin || allowedOrigins(env).includes(origin)
}

export function json (data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers
    }
  })
}

// Lê o corpo como JSON com limite de tamanho.
export async function readJson (request: Request): Promise<unknown> {
  const type = request.headers.get('Content-Type') || ''
  if (!type.toLowerCase().startsWith('application/json')) {
    throw new HttpError(415, 'Content-Type deve ser application/json')
  }
  const declared = Number(request.headers.get('Content-Length') || 0)
  if (declared > MAX_BODY_BYTES) throw new HttpError(413, 'Corpo muito grande')

  const text = await request.text()
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) throw new HttpError(413, 'Corpo muito grande')
  try {
    return JSON.parse(text)
  } catch {
    throw new ValidationError('JSON inválido')
  }
}

export function clientIp (request: Request): string {
  return request.headers.get('CF-Connecting-IP') || 'desconhecido'
}

// Retorna true se a chave estourou o limite. Sem binding configurado, não limita.
export async function isRateLimited (limiter: RateLimit | undefined, key: string): Promise<boolean> {
  if (!limiter) return false
  try {
    const { success } = await limiter.limit({ key })
    return !success
  } catch (error) {
    console.error('rate limiter indisponível', error)
    return false
  }
}

// Comparação em tempo constante (para o token administrativo).
export async function safeEqual (a: string, b: string): Promise<boolean> {
  const encoder = new TextEncoder()
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(a)),
    crypto.subtle.digest('SHA-256', encoder.encode(b))
  ])
  const viewA = new Uint8Array(hashA)
  const viewB = new Uint8Array(hashB)
  let diff = 0
  for (let i = 0; i < viewA.length; i++) diff |= viewA[i] ^ viewB[i]
  return diff === 0
}
