<template>
  <q-page class="ds-page">
    <header class="ds-page-header">
      <h1 class="ds-title">Central de avisos</h1>
      <p class="ds-caption">Aniversários chegando na família</p>
    </header>

    <AppCard title="Recentes" icon="inbox" flush class="ds-animate-in">
      <template #actions>
        <AppButton
          v-if="naoLidos"
          variant="ghost"
          label="Marcar como lidos"
          @click="marcarTodosLidos"
        />
        <AppButton
          v-if="estado.avisos.length"
          variant="ghost"
          icon-only
          icon="delete_sweep"
          aria-label="Limpar avisos"
          @click="limparAvisos"
        />
      </template>

      <ul v-if="estado.avisos.length" class="avisos">
        <li v-for="aviso in estado.avisos" :key="aviso.id">
          <button
            type="button"
            class="aviso"
            :class="{ 'aviso--nao-lido': !aviso.lido }"
            :aria-label="`${aviso.titulo}. ${aviso.lido ? 'Lido' : 'Não lido'}. Toque para alternar.`"
            @click="marcarLido(aviso.id, !aviso.lido)"
          >
            <AppAvatar icon="cake" :variant="aviso.lido ? 'lavender' : 'primary'" />
            <span class="aviso__texto">
              <span class="aviso__titulo">{{ aviso.titulo }}</span>
              <span class="ds-caption">{{ aviso.mensagem }}</span>
            </span>
            <span v-if="!aviso.lido" class="aviso__ponto" />
          </button>
        </li>
      </ul>

      <EmptyState
        v-else
        icon="notifications_none"
        title="Nenhum aviso por enquanto"
        description="Quando um aniversário estiver chegando, o aviso aparece aqui."
      />
    </AppCard>
  </q-page>
</template>

<script>
import { defineComponent } from 'vue'
import useLembretes from 'src/composables/useLembretes'
import AppCard from 'components/ui/AppCard.vue'
import AppButton from 'components/ui/AppButton.vue'
import AppAvatar from 'components/ui/AppAvatar.vue'
import EmptyState from 'components/ui/EmptyState.vue'

// Lista de avisos gerados por useLembretes (aberta pelo sino no cabeçalho).
export default defineComponent({
  name: 'PageCentralAvisos',
  components: { AppCard, AppButton, AppAvatar, EmptyState },
  setup () {
    return { ...useLembretes() }
  }
})
</script>

<style scoped>
/* ---------- Central ---------- */

.avisos {
  margin: 0;
  padding: 0;
  list-style: none;
}

.avisos li + li {
  border-top: var(--ds-border-width) solid var(--ds-color-border);
}

.aviso {
  display: flex;
  align-items: center;
  gap: var(--ds-space-3);
  width: 100%;
  padding: var(--ds-space-3) var(--ds-space-4);
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--ds-duration-fast) var(--ds-ease);
}

.aviso:hover {
  background: var(--ds-color-surface-muted);
}

.aviso:focus-visible {
  outline: 2px solid var(--ds-color-primary);
  outline-offset: -2px;
}

.aviso__texto {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.aviso__titulo {
  font-size: var(--ds-font-size-md);
  color: var(--ds-color-text-secondary);
}

.aviso--nao-lido .aviso__titulo {
  font-weight: var(--ds-font-weight-semibold);
  color: var(--ds-color-text);
}

.aviso__ponto {
  width: 8px;
  height: 8px;
  flex-shrink: 0;
  border-radius: var(--ds-radius-full);
  background: var(--ds-color-primary);
}
</style>
