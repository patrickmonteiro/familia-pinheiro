// Wrapper mínimo sobre localStorage.
// localStorage pode lançar exceção (Safari em modo privado, cota cheia, bloqueio
// de cookies), então toda leitura/escrita é protegida e degrada para o valor padrão.

export function ler (chave, padrao) {
  try {
    const valor = window.localStorage.getItem(chave)
    return valor === null ? padrao : JSON.parse(valor)
  } catch (e) {
    return padrao
  }
}

export function gravar (chave, valor) {
  try {
    window.localStorage.setItem(chave, JSON.stringify(valor))
    return true
  } catch (e) {
    return false
  }
}
