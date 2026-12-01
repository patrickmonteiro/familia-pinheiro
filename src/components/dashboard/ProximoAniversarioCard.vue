<template>
  <AppCard variant="highlight" tag="section" class="proximo" aria-labelledby="proximo-titulo">
    <p id="proximo-titulo" class="proximo__rotulo">Próximo aniversário</p>

    <div class="proximo__corpo">
      <AppAvatar
        :src="principal.foto || ''"
        :alt="principal.foto ? principal.nome : ''"
        :label="iniciais(principal.nome)"
        size="lg"
        variant="on-highlight"
      />

      <div class="proximo__info">
        <h2 class="proximo__nome">{{ principal.nome }}</h2>
        <p class="proximo__data">{{ formatarDiaMes(principal.data) }}</p>
        <p v-if="idade" class="proximo__idade">Vai completar {{ idade }}</p>
      </div>

      <div class="proximo__contagem">
        <span class="ds-sr-only">{{ textoContagem(principal.diasAte) }}</span>
        <span class="proximo__numero" aria-hidden="true">{{ principal.diasAte }}</span>
        <span class="proximo__unidade" aria-hidden="true">{{ principal.diasAte === 1 ? 'dia' : 'dias' }}</span>
      </div>
    </div>

    <p class="proximo__rodape">
      <span class="proximo__chamada" aria-hidden="true">{{ textoContagem(principal.diasAte) }}</span>
      <span class="proximo__semana">{{ diaDaSemana }}</span>
      <span v-if="outros.length" class="proximo__outros">
        Também nesse dia: {{ outros.map(o => o.nome).join(', ') }}
      </span>
    </p>
  </AppCard>
</template>

<script>
import { defineComponent, computed } from 'vue'
import { formatarDiaMes, textoContagem, textoIdade, iniciais } from 'src/services/aniversarios'
import AppCard from 'components/ui/AppCard.vue'
import AppAvatar from 'components/ui/AppAvatar.vue'

// Destaque principal do dashboard. Recebe todas as ocorrências da próxima data
// (empates no mesmo dia aparecem em "Também nesse dia").
export default defineComponent({
  name: 'ProximoAniversarioCard',
  components: { AppCard, AppAvatar },
  props: {
    ocorrencias: { type: Array, required: true }
  },
  setup (props) {
    const principal = computed(() => props.ocorrencias[0])
    const outros = computed(() => props.ocorrencias.slice(1))
    const idade = computed(() => textoIdade(principal.value.idade))

    const diaDaSemana = computed(() => {
      const semana = principal.value.data.toLocaleDateString('pt-BR', { weekday: 'long' })
      return semana.charAt(0).toUpperCase() + semana.slice(1)
    })

    return { principal, outros, idade, diaDaSemana, formatarDiaMes, textoContagem, iniciais }
  }
})
</script>

<style scoped>
.proximo {
  padding: var(--ds-space-5);
}

.proximo__rotulo {
  margin: 0 0 var(--ds-space-4);
  font-size: var(--ds-font-size-xs);
  font-weight: var(--ds-font-weight-semibold);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  opacity: 0.85;
}

.proximo__corpo {
  display: flex;
  align-items: center;
  gap: var(--ds-space-4);
}

.proximo__info {
  flex: 1;
  min-width: 0;
}

.proximo__nome {
  margin: 0;
  font-size: var(--ds-font-size-xl);
  font-weight: var(--ds-font-weight-bold);
  line-height: var(--ds-line-height-tight);
  letter-spacing: -0.02em;
  overflow-wrap: anywhere;
}

.proximo__data,
.proximo__idade {
  margin: var(--ds-space-1) 0 0;
  font-size: var(--ds-font-size-sm);
  opacity: 0.9;
}

.proximo__contagem {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  min-width: 72px;
  padding: var(--ds-space-2) var(--ds-space-3);
  border-radius: var(--ds-radius-button);
  background: rgba(255, 255, 255, 0.16);
}

.proximo__numero {
  font-size: var(--ds-font-size-2xl);
  font-weight: var(--ds-font-weight-bold);
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.proximo__unidade {
  font-size: var(--ds-font-size-xs);
  font-weight: var(--ds-font-weight-medium);
  opacity: 0.9;
}

.proximo__rodape {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-2);
  margin: var(--ds-space-4) 0 0;
  padding-top: var(--ds-space-4);
  border-top: var(--ds-border-width) solid rgba(255, 255, 255, 0.2);
  font-size: var(--ds-font-size-sm);
}

.proximo__chamada {
  font-weight: var(--ds-font-weight-semibold);
}

.proximo__semana {
  opacity: 0.85;
}

.proximo__outros {
  flex-basis: 100%;
  opacity: 0.9;
}

@media (min-width: 1024px) {
  .proximo {
    padding: var(--ds-space-6);
  }

  .proximo__nome {
    font-size: var(--ds-font-size-2xl);
  }
}
</style>
