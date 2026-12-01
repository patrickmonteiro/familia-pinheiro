<template>
  <div class="app-avatar" :class="[`app-avatar--${size}`, `app-avatar--${variant}`]" :aria-label="ariaLabel || undefined">
    <img v-if="src" :src="src" :alt="alt" class="app-avatar__img">
    <q-icon v-else-if="icon" :name="icon" />
    <span v-else class="app-avatar__label">{{ label }}</span>
  </div>
</template>

<script>
import { defineComponent } from 'vue'

export default defineComponent({
  name: 'AppAvatar',
  props: {
    src: { type: String, default: '' },
    alt: { type: String, default: '' },
    label: { type: [String, Number], default: '' },
    icon: { type: String, default: '' },
    ariaLabel: { type: String, default: '' },
    size: {
      type: String,
      default: 'md',
      validator: v => ['sm', 'md', 'lg', 'xl'].includes(v)
    },
    // primary: cor sólida; lavender: fundo suave; on-highlight: sobre gradiente
    variant: {
      type: String,
      default: 'lavender',
      validator: v => ['primary', 'lavender', 'on-highlight'].includes(v)
    }
  }
})
</script>

<style scoped>
.app-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
  border-radius: var(--ds-radius-full);
  font-weight: var(--ds-font-weight-semibold);
  font-variant-numeric: tabular-nums;
}

.app-avatar--sm { width: 32px; height: 32px; font-size: var(--ds-font-size-xs); }
.app-avatar--md { width: 40px; height: 40px; font-size: var(--ds-font-size-sm); }
.app-avatar--lg { width: 56px; height: 56px; font-size: var(--ds-font-size-lg); }
.app-avatar--xl { width: 88px; height: 88px; font-size: var(--ds-font-size-xl); }

.app-avatar--primary {
  background: var(--ds-color-primary);
  color: var(--ds-color-on-primary);
}

.app-avatar--lavender {
  background: var(--ds-color-lavender);
  color: var(--ds-color-on-lavender);
}

.app-avatar--on-highlight {
  background: rgba(255, 255, 255, 0.18);
  color: var(--ds-color-on-primary);
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.35);
}

.app-avatar__img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
