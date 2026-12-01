import { boot } from 'quasar/wrappers'
import '@fontsource-variable/inter'
import { aplicarTemaSalvo } from 'src/composables/useTema'

// Aplica o tema salvo antes da primeira renderização para evitar piscar.
export default boot(() => {
  aplicarTemaSalvo()
})
