import { reactive, computed, readonly } from 'vue'
import { ler, gravar } from 'src/services/storage'
import { aniversariosProximos, inicioDoDia, paraISO } from 'src/services/aniversarios'
import { retirarRecebidas, aoReceberPush } from 'src/services/notificacoes/recebidas'

// Estado único (singleton de módulo) compartilhado por layout e páginas.
// Persistido em localStorage; nada sai do dispositivo.
//
// Alimenta a Central de avisos (/central) com:
// - avisos gerados aqui a partir das datas (hoje, amanhã, 3 e 7 dias antes);
// - as notificações push recebidas, que o service worker guarda no IndexedDB
//   (importarRecebidas). As notificações do sistema vêm só do Web Push.

const CHAVES = {
  config: 'fp.lembretes.config.v1',
  historico: 'fp.lembretes.historico.v1',
  avisos: 'fp.avisos.v1'
}

const MAX_AVISOS = 100
const DIAS_RETENCAO = 60

const CONFIG_PADRAO = {
  antecedencias: [0, 1, 3, 7]
}

const estado = reactive({
  hoje: inicioDoDia(),
  config: { ...CONFIG_PADRAO, ...ler(CHAVES.config, {}) },
  avisos: ler(CHAVES.avisos, [])
})

function salvarAvisos () {
  gravar(CHAVES.avisos, estado.avisos)
}

function montarAviso (ocorrencia, chave) {
  const { nome, diasAte } = ocorrencia
  let titulo
  if (diasAte === 0) titulo = `Hoje é aniversário de ${nome}! 🎉`
  else if (diasAte === 1) titulo = `Amanhã é aniversário de ${nome}`
  else titulo = `Faltam ${diasAte} dias para o aniversário de ${nome}`

  const [ano, mes, dia] = ocorrencia.dataISO.split('-')
  return {
    id: chave,
    titulo,
    mensagem: `${nome} faz aniversário em ${dia}/${mes}/${ano}.`,
    pessoa: nome,
    dataAniversario: ocorrencia.dataISO,
    criadoEm: new Date().toISOString(),
    lido: false
  }
}

// Remove registros de aniversários que já passaram há mais de DIAS_RETENCAO dias.
function podar (historico, hoje) {
  const limite = paraISO(new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - DIAS_RETENCAO))
  for (const chave of Object.keys(historico)) {
    if (historico[chave] < limite) delete historico[chave]
  }
  estado.avisos = estado.avisos
    .filter(aviso => aviso.dataAniversario >= limite)
    .slice(0, MAX_AVISOS)
}

// Gera avisos para os aniversários próximos conforme as antecedências escolhidas.
//
// Para cada pessoa, usa a MENOR antecedência configurada que ainda cobre os dias
// que faltam. Assim, quem só abre o app 2 dias antes ainda recebe o aviso de
// "3 dias antes", e a chave pessoa|data|antecedência impede repetições.
export function verificar () {
  estado.hoje = inicioDoDia()

  // Relê do storage para respeitar o que outra aba já registrou.
  const historico = ler(CHAVES.historico, {})
  estado.avisos = ler(CHAVES.avisos, estado.avisos)

  const antecedencias = [...estado.config.antecedencias].sort((a, b) => a - b)
  const maxima = antecedencias[antecedencias.length - 1]
  const novos = []

  if (maxima !== undefined) {
    for (const ocorrencia of aniversariosProximos(estado.hoje, maxima)) {
      const antecedencia = antecedencias.find(valor => ocorrencia.diasAte <= valor)
      const chave = `${ocorrencia.id}|${ocorrencia.dataISO}|${antecedencia}`
      if (historico[chave]) continue

      historico[chave] = ocorrencia.dataISO
      novos.push(montarAviso(ocorrencia, chave))
    }
  }

  estado.avisos.unshift(...novos)
  podar(historico, estado.hoje)
  gravar(CHAVES.historico, historico)
  salvarAvisos()
}

const ISO = /^\d{4}-\d{2}-\d{2}$/

// Coloca na Central as notificações push recebidas (mais antigas primeiro).
// Push de aniversário usa a mesma chave do aviso local do dia (id|data|0): se o
// app já tinha gerado "Hoje é aniversário de X", o push não duplica, e vice-versa.
// Push sem aniversário (ex.: teste) vira um aviso com o título e o texto recebidos.
export function registrarRecebidas (lista) {
  if (!Array.isArray(lista) || !lista.length) return 0

  const historico = ler(CHAVES.historico, {})
  estado.avisos = ler(CHAVES.avisos, estado.avisos)
  const grupos = [] // um grupo de avisos por mensagem, na ordem de chegada

  for (const mensagem of lista) {
    const novos = []
    grupos.push(novos)
    if (!mensagem || typeof mensagem !== 'object') continue
    const data = ISO.test(mensagem.data) ? mensagem.data : null
    const aniversarios = (Array.isArray(mensagem.aniversarios) ? mensagem.aniversarios : [])
      .filter(item => item && typeof item.id === 'string' && typeof item.nome === 'string')

    if (data && aniversarios.length) {
      for (const { id, nome } of aniversarios) {
        const chave = `${id}|${data}|0`
        if (historico[chave]) continue
        historico[chave] = data
        novos.push(montarAviso({ nome, diasAte: 0, dataISO: data }, chave))
      }
      continue
    }

    const recebidaEm = typeof mensagem.recebidaEm === 'string' ? mensagem.recebidaEm : new Date().toISOString()
    const id = `push|${recebidaEm}`
    if (estado.avisos.some(aviso => aviso.id === id)) continue
    novos.push({
      id,
      titulo: typeof mensagem.titulo === 'string' && mensagem.titulo ? mensagem.titulo : 'Família Pinheiro',
      mensagem: typeof mensagem.corpo === 'string' ? mensagem.corpo : '',
      pessoa: null,
      dataAniversario: paraISO(new Date(recebidaEm)), // usada só para a retenção
      criadoEm: recebidaEm,
      lido: false
    })
  }

  // Mensagem mais recente no topo, mantendo a ordem das pessoas dentro dela.
  const novos = grupos.reverse().flat()
  if (!novos.length) return 0
  estado.avisos.unshift(...novos)
  podar(historico, inicioDoDia())
  gravar(CHAVES.historico, historico)
  salvarAvisos()
  return novos.length
}

export async function importarRecebidas () {
  return registrarRecebidas(await retirarRecebidas())
}

let iniciado = false
let timerMeiaNoite = null

function agendarVirada () {
  clearTimeout(timerMeiaNoite)
  const agora = new Date()
  const amanha = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + 1, 0, 0, 5)
  timerMeiaNoite = setTimeout(() => {
    // Só verifica com o app visível; se estiver em segundo plano, a verificação
    // acontece quando o usuário voltar (visibilitychange).
    if (document.visibilityState === 'visible') verificar()
    agendarVirada()
  }, amanha - agora)
}

// Chamado uma vez pelo MainLayout. Verifica ao abrir, ao voltar para o app e na
// virada do dia enquanto ele estiver aberto, e importa os pushes recebidos.
// Não há agendamento em segundo plano.
export function iniciarLembretes () {
  if (iniciado) return
  iniciado = true

  verificar()
  importarRecebidas()
  agendarVirada()

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      verificar()
      importarRecebidas()
    }
  })

  // Push chegando com o app aberto: entra na Central na hora.
  aoReceberPush(importarRecebidas)

  window.addEventListener('storage', evento => {
    if (evento.key === CHAVES.avisos) estado.avisos = ler(CHAVES.avisos, [])
    if (evento.key === CHAVES.config) estado.config = { ...CONFIG_PADRAO, ...ler(CHAVES.config, {}) }
  })
}

export default function useLembretes () {
  const naoLidos = computed(() => estado.avisos.filter(aviso => !aviso.lido).length)

  function marcarLido (id, lido = true) {
    const aviso = estado.avisos.find(a => a.id === id)
    if (aviso) {
      aviso.lido = lido
      salvarAvisos()
    }
  }

  function marcarTodosLidos () {
    estado.avisos.forEach(aviso => { aviso.lido = true })
    salvarAvisos()
  }

  // Limpa só a lista visível; o histórico de duplicidade é mantido para que os
  // mesmos avisos não reapareçam.
  function limparAvisos () {
    estado.avisos = []
    salvarAvisos()
  }

  return {
    estado: readonly(estado),
    naoLidos,
    marcarLido,
    marcarTodosLidos,
    limparAvisos
  }
}
