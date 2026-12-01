<template>
  <q-dialog
    :model-value="modelValue"
    :position="$q.screen.gt.sm ? 'standard' : 'bottom'"
    @update:model-value="valor => $emit('update:modelValue', valor)"
  >
    <q-card v-if="pessoa" class="detalhes">
      <div v-if="!$q.screen.gt.sm" class="detalhes__alca" aria-hidden="true" />

      <header class="detalhes__topo">
        <AppAvatar
          :src="pessoa.foto || ''"
          :alt="pessoa.foto ? pessoa.nome : ''"
          :label="iniciais(pessoa.nome)"
          :variant="ocorrencia.diasAte === 0 ? 'primary' : 'lavender'"
          size="xl"
        />
        <h2 class="ds-title detalhes__nome">{{ pessoa.nome }}</h2>
        <p class="ds-caption">{{ dataNascimento }}</p>
        <AppBadge :variant="ocorrencia.diasAte === 0 ? 'primary' : 'soft'" :label="contagem" />
      </header>

      <div class="detalhes__grade">
        <section class="info info--destaque">
          <div class="info__rotulo">Signo</div>
          <div class="info__valor">
            <span class="info__simbolo" aria-hidden="true">{{ dadosSigno.simbolo }}</span>
            {{ dadosSigno.nome }}
          </div>
          <div class="ds-caption">
            {{ periodoSigno }} · {{ dadosSigno.elemento }} · regido por {{ dadosSigno.regente }}
          </div>
          <div class="info__tags">
            <AppBadge v-for="traco in dadosSigno.caracteristicas" :key="traco" :label="traco" variant="neutral" />
          </div>
        </section>

        <section class="info">
          <div class="info__rotulo">Cristal do signo</div>
          <div class="info__valor">💎 {{ dadosSigno.cristal }}</div>
        </section>

        <section class="info">
          <div class="info__rotulo">Pedra do mês</div>
          <div class="info__valor">💍 {{ pedra.nome }}</div>
          <div class="ds-caption">{{ pedra.significado }}</div>
        </section>

        <section class="info">
          <div class="info__rotulo">Próximo aniversário</div>
          <div class="info__valor">🎂 {{ diaSemanaProximo }}</div>
          <div class="ds-caption">{{ dataProximo }}</div>
        </section>

        <section class="info">
          <div class="info__rotulo">Estação</div>
          <div class="info__valor">{{ dadosEstacao.emoji }} {{ dadosEstacao.nome }}</div>
          <div class="ds-caption">no hemisfério sul</div>
        </section>

        <section class="info">
          <div class="info__rotulo">Dia do ano</div>
          <div class="info__valor">📅 {{ numeroDoAno }}º dia</div>
          <div class="ds-caption">de 365</div>
        </section>

        <section class="info">
          <div class="info__rotulo">Meio aniversário</div>
          <div class="info__valor">🌗 {{ meio }}</div>
          <div class="ds-caption">6 meses depois</div>
        </section>

        <section v-if="chines" class="info">
          <div class="info__rotulo">Horóscopo chinês</div>
          <div class="info__valor">🏮 {{ chines.animal }}</div>
          <div v-if="chines.alternativo" class="ds-caption">
            ou {{ chines.alternativo }}, conforme o Ano-Novo Chinês
          </div>
        </section>

        <section v-if="diaSemanaNascimento" class="info">
          <div class="info__rotulo">Nasceu numa</div>
          <div class="info__valor">👶 {{ diaSemanaNascimento }}</div>
        </section>
      </div>

      <AppButton
        class="detalhes__fechar"
        label="Fechar"
        variant="secondary"
        block
        @click="$emit('update:modelValue', false)"
      />
    </q-card>
  </q-dialog>
</template>

<script>
import { defineComponent, computed } from 'vue'
import useLembretes from 'src/composables/useLembretes'
import { proximaOcorrencia, textoContagem, textoIdade, iniciais } from 'src/services/aniversarios'
import {
  signo, pedraDoMes, estacao, diaDoAno, meioAniversario, signoChines, diaDaSemanaNascimento
} from 'src/services/curiosidades'
import AppAvatar from 'components/ui/AppAvatar.vue'
import AppBadge from 'components/ui/AppBadge.vue'
import AppButton from 'components/ui/AppButton.vue'

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

function diaMes (mes, dia) {
  return `${dia} de ${MESES[mes - 1]}`
}

// Painel com curiosidades baseadas na data de aniversário.
// `pessoa`: { nome, mes, dia, ano?, foto? } com mês e dia numéricos.
export default defineComponent({
  name: 'PessoaDetalhes',
  components: { AppAvatar, AppBadge, AppButton },
  props: {
    modelValue: { type: Boolean, default: false },
    pessoa: { type: Object, default: null }
  },
  emits: ['update:modelValue'],
  setup (props) {
    const { estado } = useLembretes()

    // Os computeds só são lidos com o card aberto (v-if="pessoa").
    const p = () => props.pessoa
    const ocorrencia = computed(() => proximaOcorrencia(p(), estado.hoje))
    const dadosSigno = computed(() => signo(p().mes, p().dia))

    const contagem = computed(() => {
      const idade = textoIdade(ocorrencia.value.idade)
      const texto = textoContagem(ocorrencia.value.diasAte)
      return idade ? `${texto} · ${idade}` : texto
    })

    return {
      iniciais,
      ocorrencia,
      dadosSigno,
      contagem,
      dataNascimento: computed(() => {
        const data = diaMes(p().mes, p().dia)
        return p().ano ? `${data} de ${p().ano}` : data
      }),
      periodoSigno: computed(() => {
        const s = dadosSigno.value
        return `${s.inicio[1]}/${String(s.inicio[0]).padStart(2, '0')} a ${s.fim[1]}/${String(s.fim[0]).padStart(2, '0')}`
      }),
      pedra: computed(() => pedraDoMes(p().mes)),
      dadosEstacao: computed(() => estacao(p().mes, p().dia)),
      numeroDoAno: computed(() => diaDoAno(p().mes, p().dia)),
      meio: computed(() => {
        const m = meioAniversario(p().mes, p().dia)
        return diaMes(m.mes, m.dia)
      }),
      chines: computed(() => signoChines(p().ano, p().mes, p().dia)),
      diaSemanaNascimento: computed(() => diaDaSemanaNascimento(p().ano, p().mes, p().dia)),
      diaSemanaProximo: computed(() => {
        const texto = ocorrencia.value.data.toLocaleDateString('pt-BR', { weekday: 'long' })
        return texto.charAt(0).toUpperCase() + texto.slice(1)
      }),
      dataProximo: computed(() => {
        const data = ocorrencia.value.data
        return `${diaMes(data.getMonth() + 1, data.getDate())} de ${data.getFullYear()}`
      })
    }
  }
})
</script>

<style scoped>
.detalhes {
  width: 100%;
  max-width: 560px;
  max-height: 90vh;
  padding: var(--ds-space-4) var(--ds-space-4) var(--ds-space-6);
  overflow-y: auto;
}

.detalhes__alca {
  width: 40px;
  height: 4px;
  margin: 0 auto var(--ds-space-4);
  border-radius: var(--ds-radius-full);
  background: var(--ds-color-border);
}

.detalhes__topo {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--ds-space-2);
  margin-bottom: var(--ds-space-6);
  text-align: center;
}

.detalhes__nome {
  margin-top: var(--ds-space-2);
}

.detalhes__grade {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--ds-space-3);
}

.info {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-1);
  padding: var(--ds-space-3);
  border-radius: var(--ds-radius-button);
  background: var(--ds-color-surface-muted);
  min-width: 0;
}

.info--destaque {
  grid-column: 1 / -1;
  background: var(--ds-color-lavender);
  color: var(--ds-color-on-lavender);
}

.info--destaque .ds-caption {
  color: inherit;
  opacity: 0.85;
}

.info__rotulo {
  font-size: var(--ds-font-size-xs);
  font-weight: var(--ds-font-weight-semibold);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--ds-color-text-secondary);
}

.info--destaque .info__rotulo {
  color: inherit;
}

.info__valor {
  font-size: var(--ds-font-size-md);
  font-weight: var(--ds-font-weight-semibold);
  color: var(--ds-color-text);
}

.info--destaque .info__valor {
  font-size: var(--ds-font-size-xl);
  color: inherit;
}

.info__simbolo {
  margin-right: var(--ds-space-1);
}

.info__tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ds-space-1);
  margin-top: var(--ds-space-2);
}

.detalhes__fechar {
  margin-top: var(--ds-space-6);
}
</style>
