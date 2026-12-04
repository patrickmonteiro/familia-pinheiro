// Datas de calendário no fuso de Brasília.
//
// O Worker roda em UTC; "hoje" para a família é o dia civil em America/Sao_Paulo.
// Trabalhamos só com ano/mês/dia (sem horário), então horário de verão não afeta.

export const TIME_ZONE = 'America/Sao_Paulo'

export interface CalendarDate {
  year: number
  month: number // 1-12
  day: number // 1-31
  iso: string // YYYY-MM-DD
}

const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
})

export function toIso (year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

// Dia civil em Brasília para o instante `now`.
export function todayInSaoPaulo (now: Date = new Date()): CalendarDate {
  const parts = formatter.formatToParts(now)
  const get = (type: string) => Number(parts.find(p => p.type === type)?.value)
  const year = get('year')
  const month = get('month')
  const day = get('day')
  return { year, month, day, iso: toIso(year, month, day) }
}

// Interpreta "YYYY-MM-DD" (usado no endpoint administrativo). Retorna null se inválida.
export function parseIsoDate (value: unknown): CalendarDate | null {
  if (typeof value !== 'string') return null
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null
  return { year, month, day, iso: value }
}

export function isLeapYear (year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

export function daysInMonth (year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

// Mesma regra do frontend (src/services/aniversarios.js): quem nasceu em 29/02
// comemora em 28/02 nos anos não bissextos.
export function isBirthdayOn (birthMonth: number, birthDay: number, date: CalendarDate): boolean {
  if (birthMonth === date.month && birthDay === date.day) return true
  return birthMonth === 2 && birthDay === 29 &&
    date.month === 2 && date.day === 28 && !isLeapYear(date.year)
}
