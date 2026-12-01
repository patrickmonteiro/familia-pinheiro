<template>
  <label class="app-field">
    <span v-if="label" class="app-field__label">{{ label }}</span>
    <q-input
      v-bind="$attrs"
      outlined
      dense
      class="app-field__input"
    >
      <template v-if="icon" #prepend>
        <q-icon :name="icon" />
      </template>
    </q-input>
  </label>
</template>

<script>
import { defineComponent } from 'vue'

// Campo de texto do design system. Repassa v-model e demais atributos ao QInput.
// O rótulo fica acima do campo (mais legível no mobile do que o label flutuante).
export default defineComponent({
  name: 'AppField',
  inheritAttrs: false,
  props: {
    label: { type: String, default: '' },
    icon: { type: String, default: '' }
  }
})
</script>

<style scoped>
.app-field {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-2);
}

.app-field__label {
  font-size: var(--ds-font-size-sm);
  font-weight: var(--ds-font-weight-medium);
  color: var(--ds-color-text);
}

.app-field__input :deep(.q-field__control) {
  min-height: 44px;
  border-radius: var(--ds-radius-button);
  background: var(--ds-color-surface);
  color: var(--ds-color-text);
}

.app-field__input :deep(.q-field__control::before) {
  border-color: var(--ds-color-border);
}

.app-field__input :deep(.q-field__control::after) {
  border-color: var(--ds-color-primary);
}

.app-field__input :deep(.q-field__native),
.app-field__input :deep(.q-field__prepend) {
  color: var(--ds-color-text);
}

.app-field__input :deep(.q-field__prepend) {
  color: var(--ds-color-text-secondary);
}
</style>
