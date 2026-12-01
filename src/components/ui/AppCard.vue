<template>
  <component :is="tag" class="app-card" :class="[`app-card--${variant}`, { 'app-card--flush': flush }]">
    <header v-if="title || $slots.header || $slots.actions" class="app-card__header">
      <slot name="header">
        <div class="app-card__heading">
          <q-icon v-if="icon" :name="icon" size="20px" class="app-card__icon" />
          <h2 class="ds-section-title">{{ title }}</h2>
        </div>
      </slot>
      <div v-if="$slots.actions" class="app-card__actions">
        <slot name="actions" />
      </div>
    </header>
    <slot />
  </component>
</template>

<script>
import { defineComponent } from 'vue'

// Variantes:
// - default: superfície branca com borda suave
// - highlight: gradiente da marca (usar só em elementos de destaque)
// - lavender: fundo lavanda para chamar atenção sem gradiente
export default defineComponent({
  name: 'AppCard',
  props: {
    variant: {
      type: String,
      default: 'default',
      validator: v => ['default', 'highlight', 'lavender'].includes(v)
    },
    title: { type: String, default: '' },
    icon: { type: String, default: '' },
    tag: { type: String, default: 'section' },
    // Remove o padding interno (para listas que ocupam a largura toda).
    flush: { type: Boolean, default: false }
  }
})
</script>

<style scoped>
.app-card {
  padding: var(--ds-space-4);
  border-radius: var(--ds-radius-card);
  background: var(--ds-color-surface);
  border: var(--ds-border-width) solid var(--ds-color-border);
  box-shadow: var(--ds-shadow-sm);
  color: var(--ds-color-text);
}

.app-card--flush {
  padding-left: 0;
  padding-right: 0;
}

.app-card--flush > .app-card__header {
  padding: 0 var(--ds-space-4);
}

.app-card--highlight {
  background: var(--ds-gradient-highlight);
  border-color: transparent;
  box-shadow: var(--ds-shadow-highlight);
  color: var(--ds-color-on-primary);
}

.app-card--highlight .ds-section-title {
  color: inherit;
}

.app-card--lavender {
  background: var(--ds-color-lavender);
  border-color: transparent;
  box-shadow: none;
  color: var(--ds-color-on-lavender);
}

.app-card__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-2);
  margin-bottom: var(--ds-space-3);
}

.app-card__heading {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2);
  min-width: 0;
}

.app-card__icon {
  color: var(--ds-color-primary);
}

.app-card--highlight .app-card__icon {
  color: inherit;
}

.app-card__actions {
  display: flex;
  align-items: center;
  gap: var(--ds-space-1);
  flex-shrink: 0;
}
</style>
