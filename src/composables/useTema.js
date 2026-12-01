import { Dark } from 'quasar'
import { computed } from 'vue'
import { ler, gravar } from 'src/services/storage'

// Tema claro é o padrão; o escuro é escolha explícita do usuário e fica salvo.

const CHAVE = 'fp.tema.v1'
const TEMAS = { CLARO: 'claro', ESCURO: 'escuro' }

function atualizarCorDaBarra () {
  // Cor da barra de status/endereço no mobile acompanha o fundo do tema.
  const cor = getComputedStyle(document.body).getPropertyValue('--ds-color-bg').trim()
  document.querySelectorAll('meta[name="theme-color"]').forEach(meta => meta.setAttribute('content', cor))
}

function aplicar (tema) {
  Dark.set(tema === TEMAS.ESCURO)
  atualizarCorDaBarra()
}

export function aplicarTemaSalvo () {
  aplicar(ler(CHAVE, TEMAS.CLARO))
}

export default function useTema () {
  const escuro = computed(() => Dark.isActive)

  function alternarTema () {
    const tema = Dark.isActive ? TEMAS.CLARO : TEMAS.ESCURO
    aplicar(tema)
    gravar(CHAVE, tema)
  }

  return { escuro, alternarTema }
}
