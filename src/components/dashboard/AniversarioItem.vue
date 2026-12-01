<template>
  <button
    type="button"
    class="ds-row ds-row--clicavel aniversario-item"
    :aria-label="`Ver detalhes de ${ocorrencia.nome}`"
  >
    <AppAvatar
      :src="ocorrencia.foto || ''"
      :alt="ocorrencia.foto ? ocorrencia.nome : ''"
      :label="iniciais(ocorrencia.nome)"
      :variant="celebrando ? 'primary' : 'lavender'"
    />
    <div class="ds-row__main">
      <div class="ds-row__title">{{ ocorrencia.nome }}</div>
      <div class="ds-caption">{{ detalhe }}</div>
    </div>
    <AppBadge v-if="celebrando" variant="primary" label="🎉 Hoje" />
    <AppBadge
      v-else
      :variant="ocorrencia.diasAte <= 7 ? 'soft' : 'neutral'"
      :label="textoDias(ocorrencia.diasAte)"
      :aria-label="`Faltam ${ocorrencia.diasAte} dias`"
    />
    <q-icon name="chevron_right" size="20px" class="ds-row__seta" />
  </button>
</template>

<script>
import { defineComponent, computed } from 'vue'
import { formatarDiaMes, textoDias, textoIdade, iniciais } from 'src/services/aniversarios'
import AppAvatar from 'components/ui/AppAvatar.vue'
import AppBadge from 'components/ui/AppBadge.vue'

// Linha de aniversariante: avatar (foto ou iniciais), nome, data · idade e
// contagem de dias. Com `celebrando`, mostra o destaque de quem faz hoje.
export default defineComponent({
  name: 'AniversarioItem',
  components: { AppAvatar, AppBadge },
  props: {
    ocorrencia: { type: Object, required: true },
    celebrando: { type: Boolean, default: false }
  },
  setup (props) {
    const detalhe = computed(() => {
      const idade = textoIdade(props.ocorrencia.idade)
      if (props.celebrando) return idade ? `Completa ${idade} hoje` : formatarDiaMes(props.ocorrencia.data)
      return [formatarDiaMes(props.ocorrencia.data), idade].filter(Boolean).join(' · ')
    })

    return { detalhe, textoDias, iniciais }
  }
})
</script>

<style scoped>
.aniversario-item {
  min-height: 64px;
}
</style>
