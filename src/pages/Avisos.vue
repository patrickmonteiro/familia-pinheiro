<template>
  <q-page class="ds-page">
    <header class="ds-page-header">
      <h1 class="ds-title">Avisos</h1>
      <p class="ds-caption">Lembretes dos aniversários da família</p>
    </header>

    <AppCard class="ds-animate-in notificacoes">
      <AppAvatar icon="cake" variant="lavender" size="lg" class="notificacoes__icone" />
      <h2 class="ds-section-title">Notificações de aniversário</h2>
      <p class="ds-body notificacoes__texto">
        Receba lembretes quando alguém da família estiver fazendo aniversário.
      </p>

      <div v-if="aviso" class="callout" :class="`callout--${aviso.tom}`">
        <q-icon :name="aviso.icone" size="20px" class="callout__icone" />
        <p class="callout__texto">{{ aviso.texto }}</p>
      </div>

      <template v-else-if="ativado">
        <p class="notificacoes__ativo" role="status">
          <q-icon name="check_circle" size="20px" />
          Notificações ativadas neste aparelho
        </p>
        <AppButton
          variant="ghost"
          label="Desativar"
          :loading="loading"
          @click="unsubscribe"
        />
      </template>

      <AppButton
        v-else
        block
        icon="notifications_active"
        label="Ativar notificações"
        :loading="loading"
        @click="subscribe"
      />

      <p v-if="error" class="callout callout--alerta callout__texto notificacoes__erro" role="alert">
        {{ error }}
      </p>
    </AppCard>
  </q-page>
</template>

<script>
import { defineComponent, computed, onMounted } from 'vue'
import usePushNotifications, { STATUS_PUSH } from 'src/composables/usePushNotifications'
import AppCard from 'components/ui/AppCard.vue'
import AppButton from 'components/ui/AppButton.vue'
import AppAvatar from 'components/ui/AppAvatar.vue'

// Situações em que o botão não resolve: mostra só a orientação.
const MENSAGENS = {
  [STATUS_PUSH.SEM_SUPORTE]: {
    tom: 'neutro',
    icone: 'notifications_off',
    texto: 'Este navegador não recebe notificações. Tente pelo Chrome, Edge, Firefox ou Safari atualizados.'
  },
  [STATUS_PUSH.IOS_INSTALAR]: {
    tom: 'destaque',
    icone: 'ios_share',
    texto: 'No iPhone e iPad, primeiro instale o app: toque em “Compartilhar”, depois em “Adicionar à Tela de Início”, e abra o app por lá (iOS 16.4 ou superior).'
  },
  [STATUS_PUSH.CONFIGURACAO]: {
    tom: 'alerta',
    icone: 'error_outline',
    texto: 'As notificações ainda não estão disponíveis neste app.'
  },
  [STATUS_PUSH.BLOQUEADO]: {
    tom: 'alerta',
    icone: 'block',
    texto: 'As notificações estão bloqueadas. Para receber, libere-as nas configurações do navegador ou do sistema para este site.'
  }
}

export default defineComponent({
  name: 'PageAvisos',
  components: { AppCard, AppButton, AppAvatar },
  setup () {
    const push = usePushNotifications()
    const aviso = computed(() => MENSAGENS[push.status.value] || null)
    const ativado = computed(() => push.status.value === STATUS_PUSH.ATIVADO)

    onMounted(() => push.refresh())

    return {
      aviso,
      ativado,
      loading: push.loading,
      error: push.error,
      subscribe: push.subscribe,
      unsubscribe: push.unsubscribe
    }
  }
})
</script>

<style scoped>
.notificacoes {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--ds-space-3);
  padding: var(--ds-space-6) var(--ds-space-4);
  text-align: center;
}

.notificacoes__icone {
  margin-bottom: var(--ds-space-1);
}

.notificacoes__texto {
  max-width: 32ch;
  margin: 0 0 var(--ds-space-2);
  color: var(--ds-color-text-secondary);
}

.notificacoes__ativo {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2);
  margin: 0;
  font-weight: var(--ds-font-weight-semibold);
  color: var(--ds-color-on-green-soft);
}

.notificacoes__erro {
  width: 100%;
  margin: var(--ds-space-2) 0 0;
}

/* ---------- Callout ---------- */

.callout {
  display: flex;
  gap: var(--ds-space-3);
  width: 100%;
  padding: var(--ds-space-3) var(--ds-space-4);
  border-radius: var(--ds-radius-button);
  text-align: left;
}

.callout__icone {
  flex-shrink: 0;
  margin-top: 2px;
}

.callout__texto {
  margin: 0;
  font-size: var(--ds-font-size-sm);
}

.callout--neutro {
  background: var(--ds-color-surface-muted);
  color: var(--ds-color-text-secondary);
}

.callout--destaque {
  background: var(--ds-color-lavender);
  color: var(--ds-color-on-lavender);
}

.callout--alerta {
  background: var(--ds-color-danger-soft);
  color: var(--ds-color-danger);
}
</style>
