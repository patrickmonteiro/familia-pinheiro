<template>
  <q-page class="ds-page ds-page--wide">
    <header class="ds-page-header">
      <h1 class="ds-title">Avisos</h1>
      <p class="ds-caption">Lembretes dos aniversários da família</p>
    </header>

    <div class="layout">
      <!-- Central de avisos -->
      <AppCard title="Central de avisos" icon="inbox" flush class="central ds-animate-in">
        <template #actions>
          <AppButton
            v-if="naoLidos"
            variant="ghost"
            label="Marcar como lidos"
            @click="marcarTodosLidos"
          />
          <AppButton
            v-if="estado.avisos.length"
            variant="ghost"
            icon-only
            icon="delete_sweep"
            aria-label="Limpar avisos"
            @click="limparAvisos"
          />
        </template>

        <ul v-if="estado.avisos.length" class="avisos">
          <li v-for="aviso in estado.avisos" :key="aviso.id">
            <button
              type="button"
              class="aviso"
              :class="{ 'aviso--nao-lido': !aviso.lido }"
              :aria-label="`${aviso.titulo}. ${aviso.lido ? 'Lido' : 'Não lido'}. Toque para alternar.`"
              @click="marcarLido(aviso.id, !aviso.lido)"
            >
              <AppAvatar icon="cake" :variant="aviso.lido ? 'lavender' : 'primary'" />
              <span class="aviso__texto">
                <span class="aviso__titulo">{{ aviso.titulo }}</span>
                <span class="ds-caption">{{ aviso.mensagem }}</span>
              </span>
              <span v-if="!aviso.lido" class="aviso__ponto" />
            </button>
          </li>
        </ul>

        <EmptyState
          v-else
          icon="notifications_none"
          title="Nenhum aviso por enquanto"
          description="Quando um aniversário estiver chegando, o aviso aparece aqui."
        />
      </AppCard>

      <div class="ds-stack configuracoes">
        <!-- Notificações push (chegam com o app fechado) -->
        <AppCard title="Notificações de aniversário" icon="cake" class="ds-animate-in" style="animation-delay: 60ms">
          <template v-if="push.status.value === STATUS_PUSH.ATIVADO" #actions>
            <AppBadge variant="soft" label="Ativadas" />
          </template>

          <p class="ds-body q-mt-none q-mb-md">
            Receba lembretes quando alguém da família estiver fazendo aniversário.
          </p>

          <div v-if="avisoPush" class="callout" :class="`callout--${avisoPush.tom}`">
            <q-icon :name="avisoPush.icone" size="20px" class="callout__icone" />
            <p class="callout__texto">{{ avisoPush.texto }}</p>
          </div>

          <template v-else-if="push.status.value === STATUS_PUSH.ATIVADO">
            <p class="ds-caption q-mt-none q-mb-md">
              Você vai receber um aviso às 8h nos dias de aniversário, mesmo com o app fechado.
            </p>
            <div class="acoes-push">
              <AppButton
                variant="secondary"
                icon="send"
                label="Testar notificação"
                :loading="push.loading.value && acaoPush === 'testar'"
                :disable="push.loading.value"
                @click="testarPush"
              />
              <AppButton
                variant="ghost"
                icon="notifications_off"
                label="Desativar"
                :loading="push.loading.value && acaoPush === 'desativar'"
                :disable="push.loading.value"
                @click="desativarPush"
              />
            </div>
          </template>

          <template v-else>
            <p v-if="push.status.value === STATUS_PUSH.PERMISSAO_NECESSARIA" class="ds-caption q-mt-none q-mb-md">
              O navegador vai pedir sua permissão para mostrar notificações.
            </p>
            <AppButton
              block
              icon="notifications_active"
              label="Ativar notificações"
              :loading="push.loading.value"
              @click="ativarPush"
            />
          </template>

          <p v-if="push.error.value" class="callout callout--alerta callout__texto q-mt-md q-mb-none" role="alert">
            {{ push.error.value }}
          </p>
          <p v-else-if="mensagemPush" class="ds-caption q-mt-md q-mb-none" role="status">
            {{ mensagemPush }}
          </p>
        </AppCard>

        <!-- Configuração de lembretes -->
        <AppCard title="Lembrar aniversários" icon="schedule" class="ds-animate-in" style="animation-delay: 120ms">
          <div v-for="opcao in OPCOES_ANTECEDENCIA" :key="opcao.valor" class="ds-row">
            <span class="ds-row__main ds-body">{{ opcao.label }}</span>
            <q-toggle
              :model-value="estado.config.antecedencias.includes(opcao.valor)"
              :aria-label="opcao.label"
              color="primary"
              @update:model-value="ativo => alternarAntecedencia(opcao.valor, ativo)"
            />
          </div>
        </AppCard>

        <!-- Notificações do navegador -->
        <AppCard title="Notificações" icon="notifications_active" class="ds-animate-in" style="animation-delay: 180ms">
          <div v-if="aviso" class="callout" :class="`callout--${aviso.tom}`">
            <q-icon :name="aviso.icone" size="20px" class="callout__icone" />
            <p class="callout__texto">{{ aviso.texto }}</p>
          </div>

          <template v-else-if="status === STATUS.PENDENTE">
            <p class="ds-body q-mt-none q-mb-md">
              Receba um aviso do sistema quando houver aniversários próximos.
            </p>
            <AppButton
              block
              icon="notifications_active"
              label="Ativar notificações"
              :loading="solicitando"
              @click="ativar"
            />
          </template>

          <div v-else class="ds-row">
            <span class="ds-row__main ds-body">Mostrar notificações do sistema</span>
            <q-toggle
              :model-value="estado.config.notificacoesNavegador"
              aria-label="Mostrar notificações do sistema"
              color="primary"
              @update:model-value="definirNotificacoesNavegador"
            />
          </div>

          <p class="ds-caption q-mb-none q-mt-md">
            Estes lembretes aparecem apenas quando o app é aberto ou está aberto.
            Para ser avisado com o app fechado, ative as notificações de aniversário.
          </p>
        </AppCard>
      </div>
    </div>
  </q-page>
</template>

<script>
import { defineComponent, computed, ref, onMounted } from 'vue'
import useLembretes, { OPCOES_ANTECEDENCIA, verificar } from 'src/composables/useLembretes'
import usePushNotifications, { STATUS_PUSH } from 'src/composables/usePushNotifications'
import { STATUS } from 'src/services/notificacoes/suporte'
import AppCard from 'components/ui/AppCard.vue'
import AppButton from 'components/ui/AppButton.vue'
import AppAvatar from 'components/ui/AppAvatar.vue'
import AppBadge from 'components/ui/AppBadge.vue'
import EmptyState from 'components/ui/EmptyState.vue'

// Mensagens para os casos em que não é possível ativar notificações.
const MENSAGENS = {
  [STATUS.SEM_SUPORTE]: {
    tom: 'neutro',
    icone: 'notifications_off',
    texto: 'Este navegador não suporta notificações. Os avisos continuam aparecendo na central do app.'
  },
  [STATUS.IOS_INSTALAR]: {
    tom: 'destaque',
    icone: 'ios_share',
    texto: 'No iPhone e iPad, as notificações só funcionam com o app instalado (iOS 16.4 ou superior). Toque em “Compartilhar”, depois em “Adicionar à Tela de Início”, e abra o app por lá.'
  },
  [STATUS.NEGADO]: {
    tom: 'alerta',
    icone: 'block',
    texto: 'As notificações foram bloqueadas. Para receber, libere-as nas configurações do navegador ou do sistema para este site.'
  }
}

// Estados do push em que não há ação possível (ou a ação é fora do app).
const MENSAGENS_PUSH = {
  [STATUS_PUSH.SEM_SUPORTE]: {
    tom: 'neutro',
    icone: 'notifications_off',
    texto: 'Este navegador não suporta notificações push. Tente pelo Chrome, Edge, Firefox ou Safari atualizados.'
  },
  [STATUS_PUSH.IOS_INSTALAR]: MENSAGENS[STATUS.IOS_INSTALAR],
  [STATUS_PUSH.CONFIGURACAO]: {
    tom: 'alerta',
    icone: 'error_outline',
    texto: 'As notificações de aniversário ainda não foram configuradas neste app. Avise quem cuida dele.'
  },
  [STATUS_PUSH.BLOQUEADO]: MENSAGENS[STATUS.NEGADO]
}

export default defineComponent({
  name: 'PageAvisos',
  components: { AppCard, AppButton, AppAvatar, AppBadge, EmptyState },
  setup () {
    const lembretes = useLembretes()
    const solicitando = ref(false)
    const status = computed(() => lembretes.estado.statusNotificacoes)
    const aviso = computed(() => MENSAGENS[status.value] || null)

    const push = usePushNotifications()
    const acaoPush = ref('')
    const mensagemPush = ref('')
    const avisoPush = computed(() => MENSAGENS_PUSH[push.status.value] || null)

    onMounted(() => push.refresh())

    async function executarPush (acao, fn, sucesso) {
      acaoPush.value = acao
      mensagemPush.value = ''
      const ok = await fn()
      if (ok) mensagemPush.value = sucesso
      acaoPush.value = ''
      // A permissão é compartilhada com os lembretes locais: atualiza o outro card.
      verificar()
    }

    const ativarPush = () => executarPush('ativar', push.subscribe, 'Notificações ativadas neste aparelho.')
    const desativarPush = () => executarPush('desativar', push.unsubscribe, 'Notificações desativadas neste aparelho.')
    const testarPush = () => executarPush('testar', push.testNotification, 'Notificação de teste enviada. Ela deve chegar em instantes.')

    async function ativar () {
      solicitando.value = true
      try {
        await lembretes.ativarNotificacoes()
      } finally {
        solicitando.value = false
      }
    }

    return {
      ...lembretes,
      STATUS,
      OPCOES_ANTECEDENCIA,
      status,
      aviso,
      solicitando,
      ativar,
      push,
      STATUS_PUSH,
      avisoPush,
      acaoPush,
      mensagemPush,
      ativarPush,
      desativarPush,
      testarPush
    }
  }
})
</script>

<style scoped>
.layout {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--ds-space-4);
  align-items: start;
}

@media (min-width: 1024px) {
  .layout {
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
  }
}

/* ---------- Central ---------- */

.avisos {
  margin: 0;
  padding: 0;
  list-style: none;
}

.avisos li + li {
  border-top: var(--ds-border-width) solid var(--ds-color-border);
}

.aviso {
  display: flex;
  align-items: center;
  gap: var(--ds-space-3);
  width: 100%;
  padding: var(--ds-space-3) var(--ds-space-4);
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--ds-duration-fast) var(--ds-ease);
}

.aviso:hover {
  background: var(--ds-color-surface-muted);
}

.aviso:focus-visible {
  outline: 2px solid var(--ds-color-primary);
  outline-offset: -2px;
}

.aviso__texto {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.aviso__titulo {
  font-size: var(--ds-font-size-md);
  color: var(--ds-color-text-secondary);
}

.aviso--nao-lido .aviso__titulo {
  font-weight: var(--ds-font-weight-semibold);
  color: var(--ds-color-text);
}

.aviso__ponto {
  width: 8px;
  height: 8px;
  flex-shrink: 0;
  border-radius: var(--ds-radius-full);
  background: var(--ds-color-primary);
}

/* ---------- Push ---------- */

.acoes-push {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ds-space-2);
}

/* ---------- Callout ---------- */

.callout {
  display: flex;
  gap: var(--ds-space-3);
  padding: var(--ds-space-3) var(--ds-space-4);
  border-radius: var(--ds-radius-button);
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
