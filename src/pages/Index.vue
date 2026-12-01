<template>
  <q-page class="ds-page ds-page--wide">
    <!-- Nenhum familiar cadastrado -->
    <AppCard v-if="!resumo.total" class="ds-animate-in">
      <EmptyState
        icon="diversity_3"
        title="Nenhum familiar cadastrado ainda"
        description="Assim que o primeiro familiar for cadastrado, os próximos aniversários aparecem aqui."
      />
    </AppCard>

    <div v-else class="dashboard">
      <!-- B. Próximo aniversário -->
      <ProximoAniversarioCard
        :ocorrencias="resumo.proximo"
        class="area-proximo ds-animate-in"
      />

      <!-- C. Indicadores -->
      <section class="area-stats ds-animate-in" style="animation-delay: 60ms" aria-label="Resumo">
        <StatCard
          v-for="stat in estatisticas"
          :key="stat.descricao"
          :icon="stat.icone"
          :valor="stat.valor"
          :descricao="stat.descricao"
          :tom="stat.tom"
        />
      </section>

      <!-- D. Aniversariantes de hoje (só quando houver) -->
      <AppCard
        v-if="resumo.hoje.length"
        title="Hoje é dia de celebrar! 🎉"
        class="area-hoje hoje ds-animate-in"
        style="animation-delay: 120ms"
      >
        <AniversarioItem
          v-for="ocorrencia in resumo.hoje"
          :key="ocorrencia.id"
          :ocorrencia="ocorrencia"
          celebrando
          @click="abrir(ocorrencia)"
        />
      </AppCard>

      <!-- E. Próximos aniversários -->
      <AppCard
        title="Próximos aniversários"
        icon="event"
        class="area-lista ds-animate-in"
        style="animation-delay: 180ms"
      >
        <EmptyState
          v-if="!resumo.em7Dias"
          compact
          icon="event_available"
          title="Nenhum aniversário nos próximos 7 dias."
          class="lista__aviso"
        />

        <AniversarioItem
          v-for="ocorrencia in listaProximos"
          :key="ocorrencia.id"
          :ocorrencia="ocorrencia"
          @click="abrir(ocorrencia)"
        />

        <AppButton
          v-if="resumo.total > LIMITE_LISTA"
          variant="ghost"
          block
          label="Ver todos os aniversários"
          icon-right="chevron_right"
          to="/niver"
          class="lista__ver-todos"
        />
      </AppCard>
    </div>

    <PessoaDetalhes v-model="detalhesAbertos" :pessoa="selecionada" />
  </q-page>
</template>

<script>
import { defineComponent, computed, ref } from 'vue'
import useLembretes from 'src/composables/useLembretes'
import { resumoDashboard } from 'src/services/aniversarios'
import AppCard from 'components/ui/AppCard.vue'
import AppButton from 'components/ui/AppButton.vue'
import EmptyState from 'components/ui/EmptyState.vue'
import StatCard from 'components/dashboard/StatCard.vue'
import AniversarioItem from 'components/dashboard/AniversarioItem.vue'
import ProximoAniversarioCard from 'components/dashboard/ProximoAniversarioCard.vue'
import PessoaDetalhes from 'components/pessoa/PessoaDetalhes.vue'

const LIMITE_LISTA = 6

export default defineComponent({
  name: 'PageIndex',
  components: { AppCard, AppButton, EmptyState, StatCard, AniversarioItem, ProximoAniversarioCard, PessoaDetalhes },
  setup () {
    // estado.hoje é atualizado na virada do dia e ao voltar para o app.
    const { estado } = useLembretes()
    const resumo = computed(() => resumoDashboard(estado.hoje))

    const estatisticas = computed(() => [
      { icone: 'groups', valor: resumo.value.total, descricao: 'Familiares', tom: 'lavender' },
      { icone: 'cake', valor: resumo.value.hoje.length, descricao: 'Aniversários hoje', tom: 'pink' },
      { icone: 'date_range', valor: resumo.value.em7Dias, descricao: 'Próximos 7 dias', tom: 'green' },
      { icone: 'calendar_month', valor: resumo.value.em30Dias, descricao: 'Próximos 30 dias', tom: 'blue' }
    ])

    const listaProximos = computed(() => resumo.value.proximos.slice(0, LIMITE_LISTA))

    const detalhesAbertos = ref(false)
    const selecionada = ref(null)

    function abrir (ocorrencia) {
      selecionada.value = ocorrencia
      detalhesAbertos.value = true
    }

    return { resumo, estatisticas, listaProximos, LIMITE_LISTA, detalhesAbertos, selecionada, abrir }
  }
})
</script>

<style scoped>
.dashboard {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--ds-space-4);
}

.area-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--ds-space-3);
}

.hoje {
  border-color: var(--ds-color-pink-soft);
  background:
    linear-gradient(180deg, var(--ds-color-pink-soft) 0, var(--ds-color-surface) 96px);
}

.lista__aviso {
  margin-bottom: var(--ds-space-1);
  padding-bottom: var(--ds-space-3);
  border-bottom: var(--ds-border-width) solid var(--ds-color-border);
}

.lista__ver-todos {
  margin-top: var(--ds-space-2);
}

/* Tablet: indicadores em uma linha */
@media (min-width: 768px) {
  .area-stats {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--ds-space-4);
  }
}

/* Desktop: destaque e indicadores à esquerda, lista à direita */
@media (min-width: 1024px) {
  .dashboard {
    grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
    grid-template-areas:
      "proximo lista"
      "stats   lista"
      "hoje    lista";
    grid-template-rows: auto auto 1fr;
    gap: var(--ds-space-6);
    align-items: start;
  }

  .area-proximo { grid-area: proximo; }
  .area-stats { grid-area: stats; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .area-hoje { grid-area: hoje; }
  .area-lista { grid-area: lista; }
}
</style>
