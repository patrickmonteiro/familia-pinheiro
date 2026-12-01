<template>
  <q-page class="ds-page ds-page--wide">
    <header class="ds-page-header">
      <h1 class="ds-title">Aniversários</h1>
      <p class="ds-caption">{{ totalPessoas }} pessoas da família</p>
    </header>

    <div class="meses">
      <AppCard
        v-for="(niver, indice) in aniversarios"
        :key="niver.mes"
        :class="['ds-animate-in', { 'mes--atual': Number(niver.mes) === mesAtual }]"
        :style="{ animationDelay: `${Math.min(indice, 6) * 40}ms` }"
      >
        <template #header>
          <div class="mes__titulo">
            <span class="ds-overline">{{ niver.mes }}</span>
            <h2 class="ds-section-title">{{ niver.descricao }}</h2>
          </div>
        </template>
        <template #actions>
          <AppBadge v-if="Number(niver.mes) === mesAtual" label="Este mês" variant="primary" />
          <AppBadge :label="niver.pessoas.length" variant="soft" />
        </template>

        <div v-for="pessoa in niver.pessoas" :key="`${pessoa.dia}-${pessoa.nome}`" class="ds-row">
          <AppAvatar
            :label="pessoa.dia"
            :variant="ehHoje(niver.mes, pessoa.dia) ? 'primary' : 'lavender'"
          />
          <div class="ds-row__main">
            <div class="ds-row__title">{{ pessoa.nome }}</div>
          </div>
          <AppBadge v-if="ehHoje(niver.mes, pessoa.dia)" label="Hoje 🎉" variant="primary" />
        </div>
      </AppCard>
    </div>
  </q-page>
</template>

<script>
import { defineComponent, computed } from 'vue'
import useNiver from 'src/constantes/nivers'
import useLembretes from 'src/composables/useLembretes'
import AppCard from 'components/ui/AppCard.vue'
import AppAvatar from 'components/ui/AppAvatar.vue'
import AppBadge from 'components/ui/AppBadge.vue'

export default defineComponent({
  name: 'PageNiver',
  components: { AppCard, AppAvatar, AppBadge },
  setup () {
    const { aniversarios } = useNiver()
    const { estado } = useLembretes()

    const totalPessoas = aniversarios.reduce((total, mes) => total + mes.pessoas.length, 0)
    const mesAtual = computed(() => estado.hoje.getMonth() + 1)

    function ehHoje (mes, dia) {
      return Number(mes) === mesAtual.value && Number(dia) === estado.hoje.getDate()
    }

    return {
      aniversarios,
      totalPessoas,
      mesAtual,
      ehHoje
    }
  }
})
</script>

<style scoped>
.meses {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--ds-space-4);
  align-items: start;
}

.mes__titulo {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.mes--atual {
  border-color: var(--ds-color-primary);
  box-shadow: 0 0 0 1px var(--ds-color-primary), var(--ds-shadow-md);
}

@media (min-width: 768px) {
  .meses {
    grid-template-columns: 1fr 1fr;
  }
}
</style>
