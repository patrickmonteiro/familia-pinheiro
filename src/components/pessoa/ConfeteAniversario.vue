<template>
  <teleport to="body">
    <div v-if="confeteVisivel" class="confete" aria-hidden="true">
      <span
        v-for="peca in pecas"
        :key="peca.id"
        class="confete__peca"
        :style="peca.estilo"
      />
    </div>

    <transition name="aviso">
      <div v-if="aberto" class="aviso-niver" role="status">
        <span class="aviso-niver__emoji" aria-hidden="true">🎉</span>
        <div class="aviso-niver__texto">
          <p class="aviso-niver__titulo">Hoje é aniversário de {{ nomes }}!</p>
          <p class="aviso-niver__sub">Não esqueça de mandar os parabéns 🎂</p>
        </div>
        <button type="button" class="aviso-niver__ver" @click="ver">Ver</button>
        <button type="button" class="aviso-niver__fechar" aria-label="Fechar aviso" @click="fechar">
          <q-icon name="close" size="20px" />
        </button>
      </div>
    </transition>
  </teleport>
</template>

<script>
import { defineComponent, ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { aniversariosProximos, inicioDoDia, paraISO, pessoas } from 'src/services/aniversarios'
import { ler, gravar } from 'src/services/storage'

// Confete + aviso ao abrir o app num dia de aniversário.
// Aparece uma vez por dia (fp.confete.v1 guarda a última data exibida).
// Em desenvolvimento, /?confete força a exibição para conferir o visual.

const CHAVE = 'fp.confete.v1'
const DURACAO_CONFETE_MS = 6000
const TOTAL_PECAS = 70
const CORES = [
  'var(--ds-color-primary)',
  'var(--ds-color-on-pink-soft)',
  'var(--ds-color-on-green-soft)',
  'var(--ds-color-on-blue-soft)',
  'var(--ds-color-on-warning-soft)',
  'var(--ds-color-primary-text)'
]

function sortear (min, max) {
  return min + Math.random() * (max - min)
}

function criarPecas () {
  return Array.from({ length: TOTAL_PECAS }, (_, id) => {
    const largura = sortear(6, 11)
    return {
      id,
      estilo: {
        left: `${sortear(0, 100)}%`,
        width: `${largura}px`,
        height: `${largura * sortear(0.4, 1.6)}px`,
        background: CORES[id % CORES.length],
        borderRadius: id % 3 === 0 ? '50%' : '2px',
        animationDelay: `${sortear(0, 1.2)}s`,
        animationDuration: `${sortear(2.6, 4.2)}s`,
        '--deriva': `${sortear(-80, 80)}px`,
        '--giro': `${sortear(360, 1080)}deg`
      }
    }
  })
}

function juntarNomes (nomes) {
  if (nomes.length <= 1) return nomes[0] || ''
  return `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`
}

export default defineComponent({
  name: 'ConfeteAniversario',

  setup () {
    const router = useRouter()
    const aniversariantes = ref([])
    const aberto = ref(false)
    const confeteVisivel = ref(false)
    const pecas = ref([])
    let timer = null

    const nomes = computed(() => juntarNomes(aniversariantes.value.map(p => p.nome)))

    function mostrar (lista) {
      aniversariantes.value = lista
      pecas.value = criarPecas()
      aberto.value = true
      confeteVisivel.value = true
      timer = setTimeout(() => { confeteVisivel.value = false }, DURACAO_CONFETE_MS)
    }

    function fechar () {
      aberto.value = false
      confeteVisivel.value = false
    }

    function ver () {
      fechar()
      router.push('/niver')
    }

    onMounted(() => {
      const hoje = inicioDoDia()
      const iso = paraISO(hoje)

      if (process.env.DEV && new URLSearchParams(window.location.search).has('confete')) {
        mostrar(pessoas.slice(0, 2))
        return
      }

      const lista = aniversariosProximos(hoje, 0)
      if (!lista.length || ler(CHAVE, null) === iso) return
      gravar(CHAVE, iso)
      mostrar(lista)
    })

    onBeforeUnmount(() => clearTimeout(timer))

    return { aberto, confeteVisivel, pecas, nomes, fechar, ver }
  }
})
</script>

<style scoped>
/* ---------- Confete ---------- */

.confete {
  position: fixed;
  inset: 0;
  z-index: 3000; /* acima do cabeçalho e do rodapé do Quasar (2000) */
  overflow: hidden;
  pointer-events: none;
}

.confete__peca {
  position: absolute;
  top: -24px;
  opacity: 0;
  animation-name: cair;
  animation-timing-function: cubic-bezier(0.25, 0.4, 0.55, 1);
  animation-fill-mode: forwards;
}

@keyframes cair {
  0% {
    opacity: 1;
    transform: translate3d(0, 0, 0) rotate(0deg);
  }
  85% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translate3d(var(--deriva), 105vh, 0) rotate(var(--giro));
  }
}

/* ---------- Aviso ---------- */

.aviso-niver {
  position: fixed;
  top: calc(var(--ds-header-height) + var(--ds-space-3) + env(safe-area-inset-top));
  left: 50%;
  z-index: 3001;
  display: flex;
  align-items: center;
  gap: var(--ds-space-3);
  width: calc(100% - 2 * var(--ds-space-4));
  max-width: 440px;
  padding: var(--ds-space-3) var(--ds-space-2) var(--ds-space-3) var(--ds-space-4);
  border-radius: var(--ds-radius-card);
  background: var(--ds-gradient-highlight);
  box-shadow: var(--ds-shadow-highlight);
  color: var(--ds-color-on-primary);
  transform: translateX(-50%);
}

.aviso-niver__emoji {
  font-size: 28px;
  line-height: 1;
}

.aviso-niver__texto {
  flex: 1;
  min-width: 0;
}

.aviso-niver__titulo {
  margin: 0;
  font-size: var(--ds-font-size-md);
  font-weight: var(--ds-font-weight-bold);
  line-height: var(--ds-line-height-tight);
}

.aviso-niver__sub {
  margin: var(--ds-space-1) 0 0;
  font-size: var(--ds-font-size-sm);
  opacity: 0.9;
}

.aviso-niver__ver,
.aviso-niver__fechar {
  flex-shrink: 0;
  min-height: 40px;
  border: 0;
  border-radius: var(--ds-radius-button);
  background: rgba(255, 255, 255, 0.18);
  color: inherit;
  font: inherit;
  font-size: var(--ds-font-size-sm);
  font-weight: var(--ds-font-weight-semibold);
  cursor: pointer;
  transition: background-color var(--ds-duration-fast) var(--ds-ease);
}

.aviso-niver__ver {
  padding: 0 var(--ds-space-3);
}

.aviso-niver__fechar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  background: transparent;
}

.aviso-niver__ver:hover,
.aviso-niver__fechar:hover {
  background: rgba(255, 255, 255, 0.28);
}

.aviso-niver__ver:focus-visible,
.aviso-niver__fechar:focus-visible {
  outline: 2px solid var(--ds-color-on-primary);
  outline-offset: 2px;
}

.aviso-enter-active,
.aviso-leave-active {
  transition: opacity var(--ds-duration-base) var(--ds-ease), transform var(--ds-duration-base) var(--ds-ease);
}

.aviso-enter-from,
.aviso-leave-to {
  opacity: 0;
  transform: translate(-50%, -12px);
}

@media (prefers-reduced-motion: reduce) {
  .confete {
    display: none;
  }

  .aviso-enter-active,
  .aviso-leave-active {
    transition: opacity var(--ds-duration-base) linear;
  }
}
</style>
