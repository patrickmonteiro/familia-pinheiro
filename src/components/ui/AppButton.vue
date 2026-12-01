<template>
  <q-btn
    v-bind="$attrs"
    unelevated
    no-caps
    :ripple="variant !== 'ghost'"
    class="app-button"
    :class="[`app-button--${variant}`, { 'app-button--block': block, 'app-button--icon-only': iconOnly }]"
  >
    <slot />
  </q-btn>
</template>

<script>
import { defineComponent } from 'vue'

// Wrapper de QBtn com as variantes do design system. Repassa todos os atributos
// (label, icon, to, loading, @click...) para o QBtn.
export default defineComponent({
  name: 'AppButton',
  inheritAttrs: false,
  props: {
    variant: {
      type: String,
      default: 'primary',
      validator: v => ['primary', 'secondary', 'ghost'].includes(v)
    },
    block: { type: Boolean, default: false },
    iconOnly: { type: Boolean, default: false }
  }
})
</script>

<style scoped>
.app-button {
  min-height: 44px;
  padding: 0 var(--ds-space-4);
  border-radius: var(--ds-radius-button);
  font-size: var(--ds-font-size-sm);
  font-weight: var(--ds-font-weight-semibold);
  letter-spacing: 0;
  transition: background-color var(--ds-duration-fast) var(--ds-ease), transform var(--ds-duration-fast) var(--ds-ease);
}

.app-button:active {
  transform: scale(0.98);
}

.app-button--block {
  width: 100%;
}

.app-button--icon-only {
  min-width: 44px;
  padding: 0;
}

.app-button--primary {
  background: var(--ds-color-primary);
  color: var(--ds-color-on-primary);
}

.app-button--primary:hover {
  background: var(--ds-color-primary-strong);
}

.app-button--secondary {
  background: var(--ds-color-lavender);
  color: var(--ds-color-on-lavender);
}

.app-button--ghost {
  background: transparent;
  color: var(--ds-color-primary-text);
}

.app-button--ghost:hover {
  background: var(--ds-color-surface-muted);
}

.app-button :deep(.q-icon) {
  font-size: 20px;
}
</style>
