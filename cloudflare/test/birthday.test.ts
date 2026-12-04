import { describe, expect, it, vi } from 'vitest'
import {
  birthdaysOn, BirthdaysUnavailableError, buildBirthdayMessage, fetchBirthdays, parseBirthdays
} from '../src/services/birthday.service'
import { parseIsoDate } from '../src/utils/date'
import { birthdaysResponse, JSON_URL } from './helpers/fixtures'

const day = (iso: string) => parseIsoDate(iso)!

describe('parseBirthdays', () => {
  it('lê o formato gerado pelo build do PWA', () => {
    const { people, discarded } = parseBirthdays({
      versao: 1,
      pessoas: [{ id: '01-15-Patrick', nome: 'Patrick', dia: 15, mes: 1 }]
    })
    expect(discarded).toBe(0)
    expect(people).toEqual([{ id: '01-15-Patrick', name: 'Patrick', day: 15, month: 1 }])
  })

  it('descarta registros inválidos sem perder os válidos', () => {
    const { people, discarded } = parseBirthdays({
      pessoas: [
        { nome: 'Ok', dia: 2, mes: 1 },
        { nome: '', dia: 2, mes: 1 },
        { nome: 'Mês 13', dia: 2, mes: 13 },
        { nome: '31 de abril', dia: 31, mes: 4 },
        { nome: 'Sem dia', mes: 4 },
        null,
        'texto'
      ]
    })
    expect(people.map(p => p.name)).toEqual(['Ok'])
    expect(discarded).toBe(6)
  })

  it('aceita dia/mês como string ("02") e 29/02', () => {
    const { people } = parseBirthdays({ pessoas: [{ nome: 'Bissexto', dia: '29', mes: '02' }] })
    expect(people[0]).toMatchObject({ day: 29, month: 2 })
  })

  it('sem id, gera um identificador determinístico MM-DD-Nome (igual ao frontend)', () => {
    const { people } = parseBirthdays({ pessoas: [{ nome: 'Ivan', dia: 1, mes: 2 }] })
    expect(people[0].id).toBe('02-01-Ivan')
  })

  it('ignora registros duplicados (mesmo id)', () => {
    const { people, discarded } = parseBirthdays({
      pessoas: [{ nome: 'Ivan', dia: 1, mes: 2 }, { nome: 'Ivan', dia: 1, mes: 2 }]
    })
    expect(people).toHaveLength(1)
    expect(discarded).toBe(1)
  })

  it('rejeita estrutura sem lista de pessoas', () => {
    expect(() => parseBirthdays({ foo: [] })).toThrow(BirthdaysUnavailableError)
  })
})

describe('birthdaysOn', () => {
  const { people } = parseBirthdays({
    pessoas: [
      { nome: 'Matheus', dia: 29, mes: 1 },
      { nome: 'Gustavo', dia: 29, mes: 1 },
      { nome: 'Patrick', dia: 15, mes: 1 },
      { nome: 'Leap', dia: 29, mes: 2 }
    ]
  })

  it('encontra vários aniversariantes no mesmo dia, em ordem alfabética', () => {
    expect(birthdaysOn(people, day('2027-01-29')).map(p => p.name)).toEqual(['Gustavo', 'Matheus'])
  })

  it('não encontra ninguém em dia sem aniversário', () => {
    expect(birthdaysOn(people, day('2027-01-30'))).toEqual([])
  })

  it('trata 29/02 em ano não bissexto e bissexto', () => {
    expect(birthdaysOn(people, day('2027-02-28')).map(p => p.name)).toEqual(['Leap'])
    expect(birthdaysOn(people, day('2028-02-28'))).toEqual([])
    expect(birthdaysOn(people, day('2028-02-29')).map(p => p.name)).toEqual(['Leap'])
  })
})

describe('buildBirthdayMessage', () => {
  const person = (name: string) => ({ id: name, name, day: 1, month: 1 })

  it('um aniversariante', () => {
    const message = buildBirthdayMessage([person('Maria Pinheiro')], day('2027-01-01'))
    expect(message.title).toBe('🎂 Hoje é aniversário!')
    expect(message.body).toBe('Hoje é aniversário de Maria Pinheiro! Não esqueça de mandar uma mensagem e desejar muitas felicidades!')
    expect(message.url).toBe('/niver')
    expect(message.data).toBe('2027-01-01')
    expect(message.aniversarios).toEqual([{ id: 'Maria Pinheiro', nome: 'Maria Pinheiro' }])
  })

  it('vários aniversariantes', () => {
    const two = buildBirthdayMessage([person('Ana'), person('Bia')], day('2027-01-01'))
    expect(two.title).toBe('🎉 Aniversários de hoje!')
    expect(two.body).toBe('Hoje temos 2 aniversariantes na família: Ana e Bia! Confira a lista e envie seus parabéns.')

    const four = buildBirthdayMessage(['A', 'B', 'C', 'D'].map(person), day('2027-01-01'))
    expect(four.body).toBe('Hoje temos 4 aniversariantes na família! Confira a lista e envie seus parabéns.')
  })
})

describe('fetchBirthdays', () => {
  it('busca e valida o JSON publicado', async () => {
    const fetchMock = vi.fn(async () => birthdaysResponse([{ nome: 'Ana', dia: 1, mes: 1 }]))
    const people = await fetchBirthdays(JSON_URL, fetchMock as unknown as typeof fetch, 0)
    expect(people).toHaveLength(1)
    expect(fetchMock).toHaveBeenCalledWith(JSON_URL, expect.anything())
  })

  it('JSON indisponível (HTTP 404) falha sem tentar de novo', async () => {
    const fetchMock = vi.fn(async () => new Response('não', { status: 404 }))
    await expect(fetchBirthdays(JSON_URL, fetchMock as unknown as typeof fetch, 0)).rejects.toThrow(/HTTP 404/)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('erro de rede ou HTTP 5xx tenta mais uma vez', async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new TypeError('network'))
      .mockResolvedValueOnce(birthdaysResponse([{ nome: 'Ana', dia: 1, mes: 1 }]))
    await expect(fetchBirthdays(JSON_URL, fetchMock as unknown as typeof fetch, 0)).resolves.toHaveLength(1)

    const down = vi.fn(async () => new Response('', { status: 503 }))
    await expect(fetchBirthdays(JSON_URL, down as unknown as typeof fetch, 0)).rejects.toThrow(BirthdaysUnavailableError)
    expect(down).toHaveBeenCalledTimes(2)
  })

  it('recusa HTML (fallback do SPA no Netlify quando o arquivo não existe)', async () => {
    const fetchMock = vi.fn(async () => new Response('<!DOCTYPE html>', { headers: { 'Content-Type': 'text/html' } }))
    await expect(fetchBirthdays(JSON_URL, fetchMock as unknown as typeof fetch, 0)).rejects.toThrow(/não é JSON/)
  })

  it('exige a URL configurada', async () => {
    await expect(fetchBirthdays('')).rejects.toThrow(/BIRTHDAYS_JSON_URL/)
  })
})
