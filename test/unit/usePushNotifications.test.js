import { afterEach, describe, expect, it, vi } from 'vitest'
import { API, corpo, criarInscricao, instalarNavegador } from './navegador-falso'

// O composable é um singleton de módulo: cada teste importa uma cópia nova.
async function carregar () {
  vi.resetModules()
  const modulo = await import('src/composables/usePushNotifications')
  return { ...modulo, push: modulo.default() }
}

afterEach(() => {
  vi.unstubAllGlobals()
  delete process.env.PUSH_API_URL
  delete process.env.VAPID_PUBLIC_KEY
})

describe('usePushNotifications: estados', () => {
  it('permissão ainda não pedida -> "permissão necessária" (sem pedir sozinho)', async () => {
    const nav = instalarNavegador()
    const { push, STATUS_PUSH } = await carregar()
    await push.refresh()
    expect(push.status.value).toBe(STATUS_PUSH.PERMISSAO_NECESSARIA)
    expect(nav.Notification.requestPermission).not.toHaveBeenCalled()
  })

  it('navegador sem Push API -> incompatível', async () => {
    instalarNavegador({ suportaPush: false })
    const { push, STATUS_PUSH } = await carregar()
    expect(push.isSupported.value).toBe(false)
    expect(push.status.value).toBe(STATUS_PUSH.SEM_SUPORTE)
  })

  it('iPhone fora do app instalado -> pede para instalar na Tela de Início', async () => {
    instalarNavegador({ suportaPush: false, ios: true, standalone: false })
    const { push, STATUS_PUSH } = await carregar()
    expect(push.status.value).toBe(STATUS_PUSH.IOS_INSTALAR)
  })

  it('sem PUSH_API_URL/VAPID_PUBLIC_KEY no build -> erro de configuração', async () => {
    instalarNavegador()
    delete process.env.PUSH_API_URL
    const { push, STATUS_PUSH } = await carregar()
    expect(push.status.value).toBe(STATUS_PUSH.CONFIGURACAO)
    expect(await push.subscribe()).toBe(false)
    expect(push.error.value).toMatch(/configuradas/)
  })

  it('permissão negada no navegador -> bloqueado', async () => {
    instalarNavegador({ permissao: 'denied' })
    const { push, STATUS_PUSH } = await carregar()
    expect(push.status.value).toBe(STATUS_PUSH.BLOQUEADO)
  })

  it('já inscrito -> ativado, e reenvia a inscrição ao servidor uma vez por sessão', async () => {
    const nav = instalarNavegador({ permissao: 'granted', inscricaoExistente: criarInscricao() })
    const { push, STATUS_PUSH } = await carregar()
    await push.refresh()
    await push.refresh()
    expect(push.status.value).toBe(STATUS_PUSH.ATIVADO)
    expect(nav.fetch).toHaveBeenCalledTimes(1)
    expect(corpo(nav.fetch).url).toBe(`${API}/subscribe`)
  })
})

describe('usePushNotifications: ativação', () => {
  it('pede permissão, inscreve no PushManager e envia ao Worker', async () => {
    const nav = instalarNavegador()
    const { push, STATUS_PUSH } = await carregar()

    expect(await push.subscribe()).toBe(true)
    expect(nav.Notification.requestPermission).toHaveBeenCalledTimes(1)
    expect(nav.pushManager.subscribe).toHaveBeenCalledWith(expect.objectContaining({ userVisibleOnly: true }))

    const { url, dados } = corpo(nav.fetch)
    expect(url).toBe(`${API}/subscribe`)
    expect(dados).toMatchObject({
      endpoint: 'https://fcm.googleapis.com/fcm/send/nova',
      keys: { p256dh: 'p256dh-falsa', auth: 'auth-falsa' },
      deviceName: 'Android'
    })
    expect(push.status.value).toBe(STATUS_PUSH.ATIVADO)
    expect(push.loading.value).toBe(false)
  })

  it('permissão negada pelo usuário: não inscreve e mostra o erro', async () => {
    const nav = instalarNavegador({ respostaPermissao: 'denied' })
    const { push, STATUS_PUSH } = await carregar()

    expect(await push.subscribe()).toBe(false)
    expect(nav.pushManager.subscribe).not.toHaveBeenCalled()
    expect(nav.fetch).not.toHaveBeenCalled()
    expect(push.status.value).toBe(STATUS_PUSH.BLOQUEADO)
    expect(push.error.value).toMatch(/bloqueadas/)
  })

  it('pedido de permissão dispensado (default) também não inscreve', async () => {
    instalarNavegador({ respostaPermissao: 'default' })
    const { push, STATUS_PUSH } = await carregar()
    expect(await push.subscribe()).toBe(false)
    expect(push.status.value).toBe(STATUS_PUSH.PERMISSAO_NECESSARIA)
  })

  it('reaproveita a inscrição existente (não duplica)', async () => {
    const existente = criarInscricao()
    const nav = instalarNavegador({ permissao: 'granted', inscricaoExistente: existente })
    const { push } = await carregar()
    await push.subscribe()
    expect(nav.pushManager.subscribe).not.toHaveBeenCalled()
    expect(corpo(nav.fetch).dados.endpoint).toBe(existente.endpoint)
  })

  it('cliques repetidos enquanto carrega não geram inscrições duplicadas', async () => {
    const nav = instalarNavegador({ permissao: 'granted' })
    const { push } = await carregar()
    const [a, b] = await Promise.all([push.subscribe(), push.subscribe()])
    expect([a, b]).toEqual([true, false])
    expect(nav.pushManager.subscribe).toHaveBeenCalledTimes(1)
    expect(nav.fetch).toHaveBeenCalledTimes(1)
  })

  it('inscrição criada com outra chave VAPID é substituída', async () => {
    const antiga = criarInscricao('https://fcm.googleapis.com/fcm/send/antiga', 'BAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')
    const nav = instalarNavegador({ permissao: 'granted', inscricaoExistente: antiga })
    const { push } = await carregar()
    await push.subscribe()
    expect(antiga.unsubscribe).toHaveBeenCalled()
    expect(nav.pushManager.subscribe).toHaveBeenCalledTimes(1)
  })

  it('se o Worker falhar, desfaz a inscrição local e informa', async () => {
    const nav = instalarNavegador({ permissao: 'granted', respostaApi: () => new Response('', { status: 500 }) })
    const { push, STATUS_PUSH } = await carregar()
    expect(await push.subscribe()).toBe(false)
    expect(nav.inscricao()).toBeNull()
    expect(push.status.value).toBe(STATUS_PUSH.DESATIVADO)
    expect(push.error.value).toMatch(/servidor/)
  })

  it('sem rede: mensagem amigável', async () => {
    instalarNavegador({ permissao: 'granted', respostaApi: () => { throw new TypeError('Failed to fetch') } })
    const { push } = await carregar()
    expect(await push.subscribe()).toBe(false)
    expect(push.error.value).toMatch(/conexão/)
  })

  it('sem service worker ativo (ex.: dev sem -m pwa): não registra outro SW', async () => {
    instalarNavegador({ permissao: 'granted', temServiceWorker: false })
    const { push, STATUS_PUSH } = await carregar()
    expect(push.status.value).toBe(STATUS_PUSH.SEM_SUPORTE)
  })
})

describe('usePushNotifications: desativação e teste', () => {
  it('desativa no servidor (endpoint + auth) e no navegador', async () => {
    const existente = criarInscricao()
    const nav = instalarNavegador({ permissao: 'granted', inscricaoExistente: existente })
    const { push, STATUS_PUSH } = await carregar()
    await push.refresh()
    nav.fetch.mockClear()

    expect(await push.unsubscribe()).toBe(true)
    const { url, dados } = corpo(nav.fetch)
    expect(url).toBe(`${API}/unsubscribe`)
    expect(dados).toEqual({ endpoint: existente.endpoint, keys: { auth: 'auth-falsa' } })
    expect(existente.unsubscribe).toHaveBeenCalled()
    expect(push.status.value).toBe(STATUS_PUSH.DESATIVADO)
  })

  it('desativa no navegador mesmo se o Worker estiver fora do ar', async () => {
    const existente = criarInscricao()
    instalarNavegador({ permissao: 'granted', inscricaoExistente: existente, respostaApi: () => { throw new TypeError('offline') } })
    const { push } = await carregar()
    expect(await push.unsubscribe()).toBe(true)
    expect(existente.unsubscribe).toHaveBeenCalled()
    expect(push.isSubscribed.value).toBe(false)
  })

  it('testNotification envia só a prova de posse para /test', async () => {
    const existente = criarInscricao()
    const nav = instalarNavegador({ permissao: 'granted', inscricaoExistente: existente })
    const { push } = await carregar()
    expect(await push.testNotification()).toBe(true)
    expect(corpo(nav.fetch)).toEqual({
      url: `${API}/test`,
      dados: { endpoint: existente.endpoint, keys: { auth: 'auth-falsa' } }
    })
  })

  it('teste com limite estourado (429) mostra aviso de espera', async () => {
    instalarNavegador({
      permissao: 'granted',
      inscricaoExistente: criarInscricao(),
      respostaApi: () => new Response('', { status: 429 })
    })
    const { push } = await carregar()
    expect(await push.testNotification()).toBe(false)
    expect(push.error.value).toMatch(/Aguarde/)
  })

  it('teste com inscrição expirada (410) volta ao estado desativado', async () => {
    instalarNavegador({
      permissao: 'granted',
      inscricaoExistente: criarInscricao(),
      respostaApi: () => new Response('', { status: 410 })
    })
    const { push } = await carregar()
    await push.refresh()
    expect(await push.testNotification()).toBe(false)
    expect(push.isSubscribed.value).toBe(false)
    expect(push.error.value).toMatch(/Ative as notificações novamente/)
  })
})
