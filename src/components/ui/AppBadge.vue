<template>
  <span class="app-badge" :class="`app-badge--${variant}`">
    <slot>{{ label }}</slot>
  </span>
</template>

<script>
import { defineComponent } from 'vue'

export default defineComponent({
  name: 'AppBadge',
  props: {
    label: { type: [String, Number], default: '' },
    variant: {
      type: String,
      default: 'neutral',
      validator: v => ['neutral', 'primary', 'soft', 'danger', 'on-highlight'].includes(v)
    }
  }
})
</script>

<style scoped>
.app-badge {
  display: inline-flex;
  align-items: center;
  height: 24px;
  padding: 0 var(--ds-space-2);
  border-radius: var(--ds-radius-full);
  font-size: var(--ds-font-size-xs);
  font-weight: var(--ds-font-weight-semibold);
  line-height: 1;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.app-badge--neutral {
  background: var(--ds-color-surface-muted);
  color: var(--ds-color-text-secondary);
}

.app-badge--primary {
  background: var(--ds-color-primary);
  color: var(--ds-color-on-primary);
}

.app-badge--soft {
  background: var(--ds-color-lavender);
  color: var(--ds-color-on-lavender);
}

.app-badge--danger {
  background: var(--ds-color-danger);
  color: #FFFFFF;
}

.app-badge--on-highlight {
  background: rgba(255, 255, 255, 0.2);
  color: var(--ds-color-on-primary);
}
</style>
