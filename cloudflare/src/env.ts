// Bindings e variáveis do Worker (ver wrangler.jsonc).
export interface Env {
  DB: D1Database

  // Rate limiting (opcional: sem o binding, o limite é simplesmente ignorado).
  RATE_LIMITER?: RateLimit
  TEST_RATE_LIMITER?: RateLimit

  // vars
  BIRTHDAYS_JSON_URL: string
  ALLOWED_ORIGINS: string
  APP_URL: string
  VAPID_PUBLIC_KEY: string
  VAPID_SUBJECT: string

  // secrets
  VAPID_PRIVATE_KEY?: string
  ADMIN_TOKEN?: string
}
