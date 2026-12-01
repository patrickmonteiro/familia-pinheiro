<template>
  <q-layout view="hHh lpr fFf" class="app-layout">
    <q-header class="app-header">
      <div class="app-header__inner">
        <router-link to="/" class="app-brand" aria-label="Família Pinheiro — início">
          <img src="brasao.svg" alt="" width="40" height="40" class="app-brand__emblema">
          <span class="app-brand__texto">
            <span class="app-brand__name">Família Pinheiro</span>
            <span class="app-brand__subtitle">Aniversários da nossa família</span>
          </span>
        </router-link>

        <nav v-if="desktop" class="app-nav app-nav--top" aria-label="Navegação principal">
          <router-link
            v-for="item in navegacao"
            :key="item.to"
            :to="item.to"
            class="app-nav__item"
            exact-active-class="app-nav__item--active"
          >
            <span class="app-nav__icon">
              <q-icon :name="item.icone" />
              <span v-if="item.alerta" class="app-nav__dot" />
            </span>
            <span>{{ item.label }}</span>
          </router-link>
        </nav>

        <div class="app-header__acoes">
          <AppButton
            variant="ghost"
            icon-only
            :icon="escuro ? 'light_mode' : 'dark_mode'"
            :aria-label="escuro ? 'Usar tema claro' : 'Usar tema escuro'"
            @click="alternarTema"
          />
          <AppButton
            v-if="!desktop"
            variant="ghost"
            icon-only
            icon="notifications"
            to="/avisos"
            class="app-header__sino"
            :aria-label="naoLidos ? `Avisos, ${naoLidos} não lidos` : 'Avisos'"
          >
            <span v-if="naoLidos" class="app-header__ponto" aria-hidden="true" />
          </AppButton>
        </div>
      </div>
    </q-header>

    <q-footer v-if="!desktop" class="app-footer">
      <nav class="app-nav app-nav--bottom" aria-label="Navegação principal">
        <router-link
          v-for="item in navegacao"
          :key="item.to"
          :to="item.to"
          class="app-nav__item"
          exact-active-class="app-nav__item--active"
        >
          <span class="app-nav__icon">
            <q-icon :name="item.icone" />
            <span v-if="item.alerta" class="app-nav__dot" />
          </span>
          <span class="app-nav__label">{{ item.label }}</span>
        </router-link>
      </nav>
    </q-footer>

    <q-page-container>
      <router-view />
    </q-page-container>
  </q-layout>
</template>

<script>
import { defineComponent, computed, onMounted } from 'vue'
import { useQuasar } from 'quasar'
import useLembretes, { iniciarLembretes } from 'src/composables/useLembretes'
import useTema from 'src/composables/useTema'
import AppButton from 'components/ui/AppButton.vue'

export default defineComponent({
  name: 'MainLayout',

  components: { AppButton },

  setup () {
    const $q = useQuasar()
    const { naoLidos } = useLembretes()
    const { escuro, alternarTema } = useTema()

    const desktop = computed(() => $q.screen.gt.sm)

    const navegacao = computed(() => [
      { to: '/', label: 'Início', icone: 'home' },
      { to: '/niver', label: 'Aniversários', icone: 'cake' },
      { to: '/avisos', label: 'Avisos', icone: 'notifications', alerta: naoLidos.value > 0 }
    ])

    onMounted(() => {
      iniciarLembretes()

      // Solução para recarregar Safari quando não encontrar arquivos JS.
      // Recarrega no máximo uma vez a cada 30s, para não entrar em loop
      // se o arquivo continuar indisponível (ex.: offline).
      window.addEventListener('error', (e) => {
        const srcError = (e.target && e.target.src) || ''
        if (!srcError.includes('/js/')) return

        const chave = 'recarga-chunk'
        const ultima = Number(sessionStorage.getItem(chave) || 0)
        if (Date.now() - ultima < 30000) return

        sessionStorage.setItem(chave, String(Date.now()))
        window.location.reload()
      }, true)
    })

    return {
      desktop,
      navegacao,
      naoLidos,
      escuro,
      alternarTema
    }
  }
})
</script>

<style scoped>
.app-layout {
  background: var(--ds-color-bg);
}

/* ---------- Cabeçalho ---------- */

.app-header {
  background: var(--ds-color-bg); /* fallback: color-mix só no iOS 16.2+ */
  background: color-mix(in srgb, var(--ds-color-bg) 88%, transparent);
  color: var(--ds-color-text);
  border-bottom: var(--ds-border-width) solid var(--ds-color-border);
  -webkit-backdrop-filter: saturate(180%) blur(12px);
  backdrop-filter: saturate(180%) blur(12px);
}

.app-header__inner {
  display: flex;
  align-items: center;
  gap: var(--ds-space-4);
  max-width: var(--ds-content-max-width-wide);
  height: var(--ds-header-height);
  margin: 0 auto;
  padding: 0 var(--ds-space-3) 0 var(--ds-space-4);
}

.app-brand {
  display: flex;
  align-items: center;
  gap: var(--ds-space-3);
  flex: 1;
  min-width: 0;
  color: inherit;
  text-decoration: none;
}

.app-brand__emblema {
  flex-shrink: 0;
  width: 40px;
  height: 40px;
}

.app-brand__texto {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.app-brand__name {
  font-size: var(--ds-font-size-md);
  font-weight: var(--ds-font-weight-bold);
  line-height: var(--ds-line-height-tight);
  letter-spacing: -0.01em;
  white-space: nowrap;
}

.app-brand__subtitle {
  font-size: var(--ds-font-size-xs);
  line-height: var(--ds-line-height-tight);
  color: var(--ds-color-text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.app-header__acoes {
  display: flex;
  align-items: center;
  gap: var(--ds-space-1);
}

.app-header__sino {
  position: relative;
}

.app-header__ponto {
  position: absolute;
  top: 10px;
  right: 11px;
  width: 8px;
  height: 8px;
  border-radius: var(--ds-radius-full);
  background: var(--ds-color-danger);
  box-shadow: 0 0 0 2px var(--ds-color-bg);
}

/* ---------- Navegação ---------- */

.app-nav {
  display: flex;
}

.app-nav__item {
  display: flex;
  align-items: center;
  color: var(--ds-color-text-secondary);
  text-decoration: none;
  font-weight: var(--ds-font-weight-medium);
  transition: color var(--ds-duration-fast) var(--ds-ease), background-color var(--ds-duration-fast) var(--ds-ease);
}

.app-nav__item--active {
  color: var(--ds-color-primary-text);
}

.app-nav__icon {
  position: relative;
  display: inline-flex;
  font-size: 24px;
}

.app-nav__dot {
  position: absolute;
  top: 0;
  right: -2px;
  width: 8px;
  height: 8px;
  border-radius: var(--ds-radius-full);
  background: var(--ds-color-danger);
  box-shadow: 0 0 0 2px var(--ds-color-surface);
}

/* Topo (desktop) */
.app-nav--top {
  gap: var(--ds-space-1);
}

.app-nav--top .app-nav__item {
  gap: var(--ds-space-2);
  height: 40px;
  padding: 0 var(--ds-space-3);
  border-radius: var(--ds-radius-button);
  font-size: var(--ds-font-size-sm);
}

.app-nav--top .app-nav__icon {
  font-size: 20px;
}

.app-nav--top .app-nav__item:hover {
  background: var(--ds-color-surface-muted);
}

.app-nav--top .app-nav__item--active,
.app-nav--top .app-nav__item--active:hover {
  background: var(--ds-color-lavender);
  color: var(--ds-color-primary);
  font-weight: var(--ds-font-weight-semibold);
}

/* Inferior (mobile) */
.app-footer {
  background: var(--ds-color-surface);
  color: var(--ds-color-text);
  border-top: var(--ds-border-width) solid var(--ds-color-border);
  padding-bottom: env(safe-area-inset-bottom);
}

.app-nav--bottom {
  justify-content: space-around;
  height: 64px;
}

.app-nav--bottom .app-nav__item {
  flex: 1;
  flex-direction: column;
  justify-content: center;
  gap: var(--ds-space-1);
  font-size: var(--ds-font-size-xs);
}

.app-nav--bottom .app-nav__icon {
  justify-content: center;
  width: 56px;
  height: 28px;
  align-items: center;
  border-radius: var(--ds-radius-full);
  transition: background-color var(--ds-duration-base) var(--ds-ease);
}

.app-nav--bottom .app-nav__item--active {
  color: var(--ds-color-primary);
  font-weight: var(--ds-font-weight-semibold);
}

.app-nav--bottom .app-nav__item--active .app-nav__icon {
  background: var(--ds-color-lavender);
  color: var(--ds-color-primary);
}

.app-nav--bottom .app-nav__dot {
  top: 2px;
  right: 14px;
}
</style>
