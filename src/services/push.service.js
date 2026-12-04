import { ehIOS, ehStandalone } from 'src/services/notificacoes/suporte'

// Web Push no navegador: inscrição no PushManager e comunicação com o Worker
// de notificações (cloudflare/). O estado reativo fica em usePushNotifications.
//
// Funções sem estado próprio, para facilitar os testes (test/unit/).

export class ErroPush extends Error {
  constructor (codigo, mensagem) {
    super(mensagem)
    this.codigo = codigo
  }
}

export const ERROS = {
  SEM_SUPORTE: 'sem-suporte',
  CONFIGURACAO: 'configuracao',
  PERMISSAO: 'permissao-negada',
  SERVICE_WORKER: 'service-worker',
  REDE: 'rede',
  SERVIDOR: 'servidor',
  LIMITE: 'limite',
  NAO_ENCONTRADA: 'nao-encontrada'
}

// Valores definidos no build (build.env em quasar.conf.js).
export function configuracaoPush () {
  return {
    apiUrl: (process.env.PUSH_API_URL || '').replace(/\/+$/, ''),
    vapidPublicKey: process.env.VAPID_PUBLIC_KEY || ''
  }
}

export function pushConfigurado (config = configuracaoPush()) {
  return Boolean(config.apiUrl && config.vapidPublicKey)
}

export function pushSuportado () {
  return typeof window !== 'undefined' &&
    window.isSecureContext !== false &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
}

// iPhone/iPad fora do app instalado: o Web Push só existe no PWA da Tela de Início.
export function precisaInstalar () {
  return !pushSuportado() && ehIOS() && !ehStandalone()
}

export function base64UrlParaBytes (valor) {
  const base64 = (valor + '='.repeat((4 - (valor.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const binario = window.atob(base64)
  const bytes = new Uint8Array(binario.length)
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i)
  return bytes
}

function mesmosBytes (a, b) {
  if (!a || !b) return false
  const x = new Uint8Array(a)
  const y = new Uint8Array(b)
  return x.length === y.length && x.every((byte, i) => byte === y[i])
}

// Rótulo genérico do aparelho (para o banco não guardar o user agent completo).
export function nomeDispositivo () {
  const ua = navigator.userAgent || ''
  if (/iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'iPad'
  if (/iPhone|iPod/.test(ua)) return 'iPhone'
  if (/Android/.test(ua)) return 'Android'
  if (/Windows/.test(ua)) return 'Windows'
  if (/Macintosh|Mac OS X/.test(ua)) return 'Mac'
  if (/Linux/.test(ua)) return 'Linux'
  return null
}

// Registro do service worker existente (o único do app). Não registra outro:
// se não houver SW (ex.: `quasar dev` sem -m pwa), retorna null após o prazo.
export async function obterRegistroSW (prazoMs = 8000) {
  const atual = await navigator.serviceWorker.getRegistration()
  if (atual && atual.active) return atual
  let timer
  const prazo = new Promise(resolve => { timer = setTimeout(() => resolve(null), prazoMs) })
  try {
    return await Promise.race([navigator.serviceWorker.ready, prazo])
  } finally {
    clearTimeout(timer)
  }
}

// Reaproveita a inscrição existente (evita duplicar). Se ela foi criada com
// outra chave VAPID (chaves trocadas), cancela e cria de novo.
export async function obterOuCriarInscricao (registro, vapidPublicKey) {
  const chave = base64UrlParaBytes(vapidPublicKey)
  const existente = await registro.pushManager.getSubscription()
  if (existente) {
    const chaveAtual = existente.options && existente.options.applicationServerKey
    if (!chaveAtual || mesmosBytes(chaveAtual, chave)) return existente
    await existente.unsubscribe()
  }
  return registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chave })
}

async function chamarApi (caminho, corpo, config = configuracaoPush()) {
  let resposta
  try {
    resposta = await fetch(`${config.apiUrl}${caminho}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo)
    })
  } catch (e) {
    throw new ErroPush(ERROS.REDE, 'Sem conexão com o servidor de notificações. Tente novamente.')
  }

  if (resposta.ok) return resposta.json().catch(() => ({}))

  if (resposta.status === 429) throw new ErroPush(ERROS.LIMITE, 'Muitas tentativas seguidas. Aguarde um minuto.')
  if (resposta.status === 404 || resposta.status === 410) {
    throw new ErroPush(ERROS.NAO_ENCONTRADA, 'Este aparelho não está mais inscrito. Ative as notificações novamente.')
  }
  throw new ErroPush(ERROS.SERVIDOR, 'O servidor de notificações não respondeu como esperado. Tente mais tarde.')
}

function prova (inscricao) {
  const { endpoint, keys } = inscricao.toJSON()
  return { endpoint, keys: { auth: keys.auth } }
}

export function enviarInscricao (inscricao, config) {
  return chamarApi('/subscribe', { ...inscricao.toJSON(), deviceName: nomeDispositivo() }, config)
}

export function removerInscricao (inscricao, config) {
  return chamarApi('/unsubscribe', prova(inscricao), config)
}

export function testarInscricao (inscricao, config) {
  return chamarApi('/test', prova(inscricao), config)
}
