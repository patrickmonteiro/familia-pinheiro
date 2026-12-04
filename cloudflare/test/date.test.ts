import { describe, expect, it } from 'vitest'
import { isBirthdayOn, parseIsoDate, todayInSaoPaulo } from '../src/utils/date'

describe('todayInSaoPaulo', () => {
  it('usa o dia civil de Brasília (UTC-3), não o de UTC', () => {
    // 02:59 UTC do dia 4 ainda é 23:59 do dia 3 em Brasília.
    expect(todayInSaoPaulo(new Date('2026-12-04T02:59:00Z')).iso).toBe('2026-12-03')
    expect(todayInSaoPaulo(new Date('2026-12-04T03:00:00Z')).iso).toBe('2026-12-04')
  })

  it('o horário do cron (11:00 UTC) cai às 08:00 do mesmo dia em Brasília', () => {
    const date = todayInSaoPaulo(new Date('2027-01-15T11:00:00Z'))
    expect(date).toEqual({ year: 2027, month: 1, day: 15, iso: '2027-01-15' })
  })

  it('vira o ano corretamente', () => {
    expect(todayInSaoPaulo(new Date('2027-01-01T02:00:00Z')).iso).toBe('2026-12-31')
  })
})

describe('isBirthdayOn', () => {
  const on = (iso: string) => parseIsoDate(iso)!

  it('compara só dia e mês (o ano de nascimento não importa)', () => {
    expect(isBirthdayOn(1, 15, on('2027-01-15'))).toBe(true)
    expect(isBirthdayOn(1, 15, on('2027-01-16'))).toBe(false)
  })

  it('29/02 é comemorado em 28/02 nos anos não bissextos', () => {
    expect(isBirthdayOn(2, 29, on('2027-02-28'))).toBe(true)
    expect(isBirthdayOn(2, 29, on('2027-03-01'))).toBe(false)
  })

  it('29/02 é comemorado em 29/02 nos anos bissextos (e não em 28/02)', () => {
    expect(isBirthdayOn(2, 29, on('2028-02-29'))).toBe(true)
    expect(isBirthdayOn(2, 29, on('2028-02-28'))).toBe(false)
    expect(isBirthdayOn(2, 28, on('2028-02-28'))).toBe(true)
  })
})

describe('parseIsoDate', () => {
  it('rejeita datas inexistentes', () => {
    expect(parseIsoDate('2027-02-29')).toBeNull()
    expect(parseIsoDate('2028-02-29')).not.toBeNull()
    expect(parseIsoDate('2027-13-01')).toBeNull()
    expect(parseIsoDate('ontem')).toBeNull()
  })
})
