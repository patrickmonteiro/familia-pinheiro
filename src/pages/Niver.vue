<template>
  <q-page class="ds-page ds-page--wide">
    <header class="ds-page-header">
      <h1 class="ds-title">Aniversários</h1>
      <p class="ds-caption">{{ totalPessoas }} pessoas da família</p>
    </header>

    <AppField
      v-model="busca"
      class="busca"
      icon="search"
      placeholder="Buscar por nome"
      aria-label="Buscar por nome"
      clearable
      autocomplete="off"
    />

    <EmptyState
      v-if="buscando && !mesesFiltrados.length"
      icon="search_off"
      title="Ninguém encontrado"
      :description="`Nenhum aniversário com “${busca.trim()}”.`"
    />

    <div class="meses">
      <AppCard
        v-for="(niver, indice) in mesesFiltrados"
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

        <button
          v-for="pessoa in niver.pessoas"
          :key="`${pessoa.dia}-${pessoa.nome}`"
          type="button"
          class="ds-row ds-row--clicavel"
          :aria-label="`Ver detalhes de ${pessoa.nome}`"
          @click="abrir(niver.mes, pessoa)"
        >
          <AppAvatar
            :label="pessoa.dia"
            :variant="ehHoje(niver.mes, pessoa.dia) ? 'primary' : 'lavender'"
          />
          <div class="ds-row__main">
            <div class="ds-row__title">{{ pessoa.nome }}</div>
          </div>
          <AppBadge v-if="ehHoje(niver.mes, pessoa.dia)" label="Hoje 🎉" variant="primary" />
          <q-icon name="chevron_right" size="20px" class="ds-row__seta" />
        </button>
      </AppCard>
    </div>

    <PessoaDetalhes v-model="detalhesAbertos" :pessoa="selecionada" />
  </q-page>
</template>

<script>
import { defineComponent, computed, ref } from 'vue'
import useNiver from 'src/constantes/nivers'
import useLembretes from 'src/composables/useLembretes'
import AppCard from 'components/ui/AppCard.vue'
import AppAvatar from 'components/ui/AppAvatar.vue'
import AppBadge from 'components/ui/AppBadge.vue'
import AppField from 'components/ui/AppField.vue'
import EmptyState from 'components/ui/EmptyState.vue'
import PessoaDetalhes from 'components/pessoa/PessoaDetalhes.vue'

// Minúsculas e sem acentos, para "leticia" encontrar "Letícia".
function normalizar (texto) {
  return (texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}

export default defineComponent({
  name: 'PageNiver',
  components: { AppCard, AppAvatar, AppBadge, AppField, EmptyState, PessoaDetalhes },
  setup () {
    const { aniversarios } = useNiver()
    const { estado } = useLembretes()

    const totalPessoas = aniversarios.reduce((total, mes) => total + mes.pessoas.length, 0)
    const mesAtual = computed(() => estado.hoje.getMonth() + 1)

    const busca = ref('')
    const termo = computed(() => normalizar(busca.value))
    const buscando = computed(() => termo.value.length > 0)

    // Durante a busca, mostra só as pessoas que batem e esconde os meses vazios.
    const mesesFiltrados = computed(() => {
      if (!buscando.value) return aniversarios
      return aniversarios
        .map(mes => ({
          ...mes,
          pessoas: mes.pessoas.filter(pessoa => normalizar(pessoa.nome).includes(termo.value))
        }))
        .filter(mes => mes.pessoas.length)
    })

    const detalhesAbertos = ref(false)
    const selecionada = ref(null)

    function abrir (mes, pessoa) {
      selecionada.value = {
        nome: pessoa.nome,
        mes: Number(mes),
        dia: Number(pessoa.dia),
        ano: pessoa.ano ? Number(pessoa.ano) : null,
        foto: pessoa.foto || null
      }
      detalhesAbertos.value = true
    }

    function ehHoje (mes, dia) {
      return Number(mes) === mesAtual.value && Number(dia) === estado.hoje.getDate()
    }

    return {
      mesesFiltrados,
      detalhesAbertos,
      selecionada,
      abrir,
      busca,
      buscando,
      totalPessoas,
      mesAtual,
      ehHoje
    }
  }
})
</script>

<style scoped>
.busca {
  margin-bottom: var(--ds-space-4);
}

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
