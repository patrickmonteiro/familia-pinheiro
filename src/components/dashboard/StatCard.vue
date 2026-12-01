<template>
  <div class="stat-card" :class="`stat-card--${tom}`">
    <span class="stat-card__icon" aria-hidden="true">
      <q-icon :name="icon" />
    </span>
    <span class="stat-card__valor">{{ valor }}</span>
    <span class="stat-card__descricao">{{ descricao }}</span>
  </div>
</template>

<script>
import { defineComponent } from 'vue'

export default defineComponent({
  name: 'StatCard',
  props: {
    icon: { type: String, required: true },
    valor: { type: Number, required: true },
    descricao: { type: String, required: true },
    tom: {
      type: String,
      default: 'lavender',
      validator: v => ['lavender', 'pink', 'green', 'blue'].includes(v)
    }
  }
})
</script>

<style scoped>
.stat-card {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-1);
  min-width: 0;
  padding: var(--ds-space-4);
  border-radius: var(--ds-radius-card);
  background: var(--ds-color-surface);
  border: var(--ds-border-width) solid var(--ds-color-border);
  box-shadow: var(--ds-shadow-sm);
}

.stat-card__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  margin-bottom: var(--ds-space-2);
  border-radius: var(--ds-radius-button);
  font-size: 20px;
}

.stat-card__valor {
  font-size: var(--ds-font-size-2xl);
  font-weight: var(--ds-font-weight-bold);
  line-height: var(--ds-line-height-tight);
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  color: var(--ds-color-text);
}

.stat-card__descricao {
  font-size: var(--ds-font-size-sm);
  line-height: var(--ds-line-height-tight);
  color: var(--ds-color-text-secondary);
}

.stat-card--lavender .stat-card__icon {
  background: var(--ds-color-lavender);
  color: var(--ds-color-on-lavender);
}

.stat-card--pink .stat-card__icon {
  background: var(--ds-color-pink-soft);
  color: var(--ds-color-on-pink-soft);
}

.stat-card--green .stat-card__icon {
  background: var(--ds-color-green-soft);
  color: var(--ds-color-on-green-soft);
}

.stat-card--blue .stat-card__icon {
  background: var(--ds-color-blue-soft);
  color: var(--ds-color-on-blue-soft);
}
</style>
