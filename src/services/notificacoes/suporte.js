// Detecção de suporte e permissão da Notification API.
//
// Limitações conhecidas por plataforma:
// - iOS/iPadOS: a API só existe no PWA instalado na Tela de Início (iOS 16.4+).
//   No Safari em aba comum, `Notification` não está definido.
// - Android (Chrome): `new Notification()` lança TypeError; é obrigatório usar
//   `ServiceWorkerRegistration.showNotification()` (ver canais.js).
// - Todas: exige contexto seguro (HTTPS ou localhost) e o pedido de permissão
//   deve partir de um gesto do usuário (clique).

export const STATUS = {
  SEM_SUPORTE: 'sem-suporte',
  IOS_INSTALAR: 'ios-instalar',
  PENDENTE: 'default',
  PERMITIDO: 'granted',
  NEGADO: 'denied'
}

export function ehIOS () {
  const { userAgent, platform, maxTouchPoints } = window.navigator
  // iPadOS 13+ se identifica como "MacIntel", mas tem tela touch.
  return /iPad|iPhone|iPod/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1)
}

export function ehStandalone () {
  return window.navigator.standalone === true ||
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
}

export function temSuporte () {
  return typeof window !== 'undefined' && 'Notification' in window && window.isSecureContext !== false
}

export function statusNotificacoes () {
  if (!temSuporte()) {
    return ehIOS() && !ehStandalone() ? STATUS.IOS_INSTALAR : STATUS.SEM_SUPORTE
  }
  return window.Notification.permission
}

// Deve ser chamada diretamente a partir de um clique do usuário.
// Safari antigo usa a assinatura com callback em vez de Promise.
export function solicitarPermissao () {
  if (!temSuporte()) return Promise.resolve(statusNotificacoes())

  return new Promise(resolve => {
    try {
      const retorno = window.Notification.requestPermission(resolve)
      if (retorno && typeof retorno.then === 'function') {
        retorno.then(resolve, () => resolve(window.Notification.permission))
      }
    } catch (e) {
      resolve(window.Notification.permission)
    }
  })
}
