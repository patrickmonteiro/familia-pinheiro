// Leitura do aniversarios.json publicado pelo PWA e identificação dos aniversariantes.
//
// O JSON é gerado no build do frontend a partir de src/constantes/nivers.js
// (scripts/aniversarios-json.js), no formato:
//   { "versao": 1, "pessoas": [{ "id": "01-15-Patrick", "nome": "Patrick", "dia": 15, "mes": 1 }] }

import { type CalendarDate, isBirthdayOn } from '../utils/date'

export interface Person {
  id: string
  name: string
  day: number
  month: number
}

export class BirthdaysUnavailableError extends Error {}

const MAX_PEOPLE = 2000
const MAX_NAME_LENGTH = 100

// Dias válidos por mês considerando ano bissexto (29/02 é aceito).
const MAX_DAY = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

function toInt (value: unknown): number | null {
  if (typeof value === 'number' && Number.isInteger(value)) return value
  if (typeof value === 'string' && /^\d{1,2}$/.test(value)) return Number(value)
  return null
}

// Mesmo identificador usado pelo frontend (src/services/aniversarios.js):
// "MM-DD-Nome". Não usa o ano, e é estável enquanto data e nome não mudarem.
export function deterministicId (month: number, day: number, name: string): string {
  return `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}-${name}`
}

// Valida a estrutura e descarta registros inválidos (sem derrubar os válidos).
export function parseBirthdays (data: unknown): { people: Person[], discarded: number } {
  const list = Array.isArray(data)
    ? data
    : (data && typeof data === 'object' && Array.isArray((data as { pessoas?: unknown }).pessoas))
        ? (data as { pessoas: unknown[] }).pessoas
        : null
  if (!list) throw new BirthdaysUnavailableError('JSON de aniversários sem a lista "pessoas"')
  if (list.length > MAX_PEOPLE) throw new BirthdaysUnavailableError('JSON de aniversários grande demais')

  const byId = new Map<string, Person>()
  let discarded = 0

  for (const item of list) {
    if (!item || typeof item !== 'object') { discarded++; continue }
    const record = item as Record<string, unknown>
    const name = typeof record.nome === 'string' ? record.nome.trim() : ''
    const day = toInt(record.dia)
    const month = toInt(record.mes)

    if (!name || name.length > MAX_NAME_LENGTH || month === null || day === null ||
        month < 1 || month > 12 || day < 1 || day > MAX_DAY[month - 1]) {
      discarded++
      continue
    }

    const id = typeof record.id === 'string' && record.id.trim() && record.id.length <= 200
      ? record.id.trim()
      : deterministicId(month, day, name)

    if (byId.has(id)) { discarded++; continue }
    byId.set(id, { id, name, day, month })
  }

  return { people: [...byId.values()], discarded }
}

export async function fetchBirthdays (url: string, fetchImpl: typeof fetch = fetch, retryDelayMs = 2000): Promise<Person[]> {
  if (!url) throw new BirthdaysUnavailableError('BIRTHDAYS_JSON_URL não configurada')

  let lastError: unknown
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const response = await fetchImpl(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(10_000)
      })
      if (!response.ok) throw new BirthdaysUnavailableError(`HTTP ${response.status} ao buscar aniversários`)

      // O Netlify devolve o index.html (200) para caminhos inexistentes.
      const type = response.headers.get('Content-Type') || ''
      if (!type.includes('json')) throw new BirthdaysUnavailableError(`resposta não é JSON (${type || 'sem Content-Type'})`)

      let data: unknown
      try {
        data = await response.json()
      } catch {
        throw new BirthdaysUnavailableError('JSON de aniversários malformado')
      }

      const { people, discarded } = parseBirthdays(data)
      if (discarded) console.warn(`aniversarios.json: ${discarded} registro(s) inválido(s) ignorado(s)`)
      return people
    } catch (error) {
      lastError = error
      // Estrutura inválida não melhora com nova tentativa.
      const retryable = !(error instanceof BirthdaysUnavailableError) || /^HTTP 5\d\d/.test(error.message)
      if (!retryable || attempt === 2) break
      await new Promise(resolve => setTimeout(resolve, retryDelayMs))
    }
  }

  throw lastError instanceof BirthdaysUnavailableError
    ? lastError
    : new BirthdaysUnavailableError(`falha ao buscar aniversários: ${lastError instanceof Error ? lastError.message : String(lastError)}`)
}

export function birthdaysOn (people: Person[], date: CalendarDate): Person[] {
  return people
    .filter(person => isBirthdayOn(person.month, person.day, date))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}

export interface NotificationMessage {
  title: string
  body: string
  url: string
  tag: string
  // Usados pelo app para registrar a notificação na Central de avisos sem
  // duplicar o aviso local do mesmo aniversário (chave id|data|0).
  data?: string // YYYY-MM-DD (Brasília)
  aniversarios?: Array<{ id: string, nome: string }>
}

// Limite para o payload criptografado ficar bem abaixo dos 4 KB do Web Push.
const MAX_ANIVERSARIOS_NO_PAYLOAD = 20

function joinNames (names: string[]): string {
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`
}

// Uma notificação por dia, mesmo com vários aniversariantes.
export function buildBirthdayMessage (people: Person[], date: CalendarDate): NotificationMessage {
  const base = {
    url: '/niver',
    tag: `aniversarios-${date.iso}`,
    data: date.iso,
    aniversarios: people.slice(0, MAX_ANIVERSARIOS_NO_PAYLOAD).map(person => ({ id: person.id, nome: person.name }))
  }
  if (people.length === 1) {
    return {
      ...base,
      title: '🎂 Hoje é aniversário!',
      body: `Hoje é aniversário de ${people[0].name}! Não esqueça de mandar uma mensagem e desejar muitas felicidades!`
    }
  }
  const names = people.map(person => person.name)
  const who = people.length <= 3 ? `: ${joinNames(names)}` : ''
  return {
    ...base,
    title: '🎉 Aniversários de hoje!',
    body: `Hoje temos ${people.length} aniversariantes na família${who}! Confira a lista e envie seus parabéns.`
  }
}
