<template>
  <div class="empty-state" :class="{ 'empty-state--compact': compact }">
    <div class="empty-state__icon">
      <q-icon :name="icon" />
    </div>
    <p class="empty-state__title">{{ title }}</p>
    <p v-if="description" class="ds-caption empty-state__description">{{ description }}</p>
    <div v-if="$slots.default" class="empty-state__action">
      <slot />
    </div>
  </div>
</template>

<script>
import { defineComponent } from 'vue'

export default defineComponent({
  name: 'EmptyState',
  props: {
    icon: { type: String, default: 'inbox' },
    title: { type: String, required: true },
    description: { type: String, default: '' },
    // Versão em linha, para dentro de cards.
    compact: { type: Boolean, default: false }
  }
})
</script>

<style scoped>
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: var(--ds-space-8) var(--ds-space-4);
}

.empty-state--compact {
  flex-direction: row;
  text-align: left;
  gap: var(--ds-space-3);
  padding: var(--ds-space-2) 0;
}

.empty-state__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  margin-bottom: var(--ds-space-3);
  border-radius: var(--ds-radius-full);
  background: var(--ds-color-lavender);
  color: var(--ds-color-on-lavender);
  font-size: 28px;
}

.empty-state--compact .empty-state__icon {
  width: 40px;
  height: 40px;
  margin-bottom: 0;
  font-size: 20px;
  flex-shrink: 0;
}

.empty-state__title {
  margin: 0;
  font-size: var(--ds-font-size-md);
  font-weight: var(--ds-font-weight-medium);
  color: var(--ds-color-text);
}

.empty-state--compact .empty-state__title {
  font-size: var(--ds-font-size-sm);
  font-weight: var(--ds-font-weight-regular);
  color: var(--ds-color-text-secondary);
}

.empty-state__description {
  max-width: 320px;
  margin: var(--ds-space-1) 0 0;
}

.empty-state__action {
  margin-top: var(--ds-space-4);
}
</style>
