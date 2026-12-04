import { describe, expect, it } from 'vitest'
import { createRequire } from 'node:module'
import { pessoas } from 'src/services/aniversarios'

const require = createRequire(import.meta.url)
const { gerarJson } = require('../../scripts/aniversarios-json.js')

describe('aniversarios.json (lido pelo Worker)', () => {
  it('contém só id, nome, dia e mês de cada pessoa do nivers.js', async () => {
    const json = JSON.parse(await gerarJson())
    expect(json.versao).toBe(1)
    expect(json.pessoas).toHaveLength(pessoas.length)
    for (const pessoa of json.pessoas) {
      expect(Object.keys(pessoa).sort()).toEqual(['dia', 'id', 'mes', 'nome'])
    }
  })

  it('usa o mesmo id do frontend (MM-DD-Nome), sem o ano', async () => {
    const json = JSON.parse(await gerarJson())
    expect(json.pessoas.map(p => p.id)).toEqual(pessoas.map(p => p.id))
    expect(json.pessoas.map(p => [p.dia, p.mes])).toEqual(pessoas.map(p => [p.dia, p.mes]))
  })
})
