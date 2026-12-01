<template>
  <div class="pagina-404 fullscreen flex flex-center">
    <EmptyState
      icon="explore_off"
      title="Página não encontrada"
      description="O endereço que você abriu não existe ou mudou de lugar."
    >
      <AppButton icon="home" label="Voltar para o início" to="/" />
    </EmptyState>
  </div>
</template>

<script>
import { defineComponent } from 'vue'
import EmptyState from 'components/ui/EmptyState.vue'
import AppButton from 'components/ui/AppButton.vue'

export default defineComponent({
  name: 'Error404',
  components: { EmptyState, AppButton }
})
</script>

<style scoped>
.pagina-404 {
  background: var(--ds-color-bg);
  color: var(--ds-color-text);
}
</style>
