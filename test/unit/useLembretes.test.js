import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// localStorage em memória (useLembretes persiste a Central nele).
function instalarStorage () {
  const dados = new Map()
  vi.stubGlobal('window', {
    localStorage: {
      getItem: chave => (dados.has(chave) ? dados.get(chave) : null),
      setItem: (chave, valor) => dados.set(chave, String(valor)),
      removeItem: chave => dados.delete(chave)
    }
  })
}

async function carregar () {
  vi.resetModules()
  const modulo = await import('src/composables/useLembretes')
  return { ...modulo, lembretes: modulo.default() }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 7, 9, 0)) // 07/12/2026, aniversário da Ruany
  instalarStorage()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const pushRuany = {
  titulo: '🎂 Hoje é aniversário!',
  corpo: 'Hoje é aniversário de Ruany! ...',
  data: '2026-12-07',
  aniversarios: [{ id: '12-07-Ruany', nome: 'Ruany' }],
  recebidaEm: '2026-12-07T11:00:01.000Z'
}

describe('notificações push na Central de avisos', () => {
  it('push de aniversário vira aviso não lido "Hoje é aniversário de X"', async () => {
    const { registrarRecebidas, lembretes } = await carregar()
    expect(registrarRecebidas([pushRuany])).toBe(1)
    expect(lembretes.estado.avisos[0]).toMatchObject({
      id: '12-07-Ruany|2026-12-07|0',
      titulo: 'Hoje é aniversário de Ruany! 🎉',
      lido: false
    })
    expect(lembretes.naoLidos.value).toBe(1)
  })

  it('não duplica quando o app já gerou o aviso local do dia', async () => {
    const { registrarRecebidas, verificar, lembretes } = await carregar()
    verificar() // gera o aviso local de hoje
    const antes = lembretes.estado.avisos.length
    expect(registrarRecebidas([pushRuany, pushRuany])).toBe(0)
    expect(lembretes.estado.avisos).toHaveLength(antes)
  })

  it('não duplica quando o push chega antes da verificação local', async () => {
    const { registrarRecebidas, verificar, lembretes } = await carregar()
    registrarRecebidas([pushRuany])
    verificar()
    expect(lembretes.estado.avisos.filter(a => a.id === '12-07-Ruany|2026-12-07|0')).toHaveLength(1)
  })

  it('push com vários aniversariantes gera um aviso por pessoa', async () => {
    const { registrarRecebidas, lembretes } = await carregar()
    registrarRecebidas([{
      ...pushRuany,
      data: '2026-11-29',
      aniversarios: [{ id: '11-29-Gustavo', nome: 'Gustavo' }, { id: '11-29-Matheus', nome: 'Matheus' }]
    }])
    expect(lembretes.estado.avisos.map(a => a.pessoa)).toEqual(['Gustavo', 'Matheus'])
  })

  it('push sem aniversário (ex.: teste) entra com o título e o texto recebidos', async () => {
    const { registrarRecebidas, lembretes } = await carregar()
    registrarRecebidas([{ titulo: '🔔 Notificações ativadas!', corpo: 'Tudo certo!', recebidaEm: '2026-12-07T12:00:00.000Z' }])
    expect(lembretes.estado.avisos[0]).toMatchObject({ titulo: '🔔 Notificações ativadas!', mensagem: 'Tudo certo!', lido: false })
  })

  it('ignora mensagens malformadas', async () => {
    const { registrarRecebidas } = await carregar()
    expect(registrarRecebidas([null, 'x'])).toBe(0)
    expect(registrarRecebidas('nada')).toBe(0)
  })
})
