import useNiver from 'src/constantes/nivers'

// Cálculo de datas dos aniversários — fonte única das regras usadas pelo
// dashboard, pela lista e pelos lembretes.
//
// Funções puras: recebem "hoje" (e, opcionalmente, a lista de pessoas) como
// parâmetro, para que o resultado seja determinístico e fácil de verificar.
// Todas as comparações são feitas por dia de calendário LOCAL (sem horário),
// usando Date.UTC só para medir a diferença em dias sem sofrer com horário de verão.

const MS_POR_DIA = 24 * 60 * 60 * 1000

// Campos opcionais lidos se existirem em src/constantes/nivers.js:
//   ano  — ano de nascimento (habilita "vai completar N anos")
//   foto — caminho da foto (senão o avatar usa as iniciais)
export const pessoas = useNiver().aniversarios.flatMap(grupo =>
  grupo.pessoas.map(pessoa => ({
    id: `${grupo.mes}-${pessoa.dia}-${pessoa.nome}`,
    nome: pessoa.nome,
    mes: Number(grupo.mes),
    dia: Number(pessoa.dia),
    ano: pessoa.ano ? Number(pessoa.ano) : null,
    foto: pessoa.foto || null
  }))
)

function ehBissexto (ano) {
  return (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0
}

// 29/02 em ano não bissexto é comemorado em 28/02.
function dataNoAno (ano, mes, dia) {
  const diaAjustado = mes === 2 && dia === 29 && !ehBissexto(ano) ? 28 : dia
  return new Date(ano, mes - 1, diaAjustado)
}

function diaUTC (data) {
  return Date.UTC(data.getFullYear(), data.getMonth(), data.getDate())
}

export function paraISO (data) {
  const mm = String(data.getMonth() + 1).padStart(2, '0')
  const dd = String(data.getDate()).padStart(2, '0')
  return `${data.getFullYear()}-${mm}-${dd}`
}

export function inicioDoDia (data = new Date()) {
  return new Date(data.getFullYear(), data.getMonth(), data.getDate())
}

function somarDias (data, dias) {
  return new Date(data.getFullYear(), data.getMonth(), data.getDate() + dias)
}

export function diasEntre (de, ate) {
  return Math.round((diaUTC(ate) - diaUTC(de)) / MS_POR_DIA)
}

// Próxima data de aniversário a partir de `aPartirDe` (inclusive). Se a data
// deste ano já passou, usa o ano seguinte — é isso que faz janeiro aparecer
// como "próximo" quando hoje é dezembro.
// `diasAte` é sempre contado a partir de `hoje`.
export function proximaOcorrencia (pessoa, hoje, aPartirDe = hoje) {
  let data = dataNoAno(aPartirDe.getFullYear(), pessoa.mes, pessoa.dia)
  if (diaUTC(data) < diaUTC(aPartirDe)) {
    data = dataNoAno(aPartirDe.getFullYear() + 1, pessoa.mes, pessoa.dia)
  }
  return {
    ...pessoa,
    data,
    dataISO: paraISO(data),
    diasAte: diasEntre(hoje, data),
    idade: pessoa.ano ? data.getFullYear() - pessoa.ano : null
  }
}

function ordenar (a, b) {
  return a.diasAte - b.diasAte || a.nome.localeCompare(b.nome, 'pt-BR')
}

// Aniversários de hoje até `maxDias` dias à frente, ordenados por proximidade.
export function aniversariosProximos (hoje, maxDias, lista = pessoas) {
  return lista
    .map(pessoa => proximaOcorrencia(pessoa, hoje))
    .filter(ocorrencia => ocorrencia.diasAte <= maxDias)
    .sort(ordenar)
}

// Tudo o que o dashboard precisa, calculado de uma vez.
// - hoje: quem faz aniversário hoje
// - proximos: todos a partir de amanhã, em ordem cronológica. Quem faz
//   aniversário hoje reaparece aqui com a ocorrência do ano que vem.
// - proximo: o(s) primeiro(s) de `proximos` (pode haver empate na mesma data)
export function resumoDashboard (hoje, lista = pessoas) {
  const amanha = somarDias(hoje, 1)
  const aniversariantesHoje = aniversariosProximos(hoje, 0, lista)
  const proximos = lista.map(pessoa => proximaOcorrencia(pessoa, hoje, amanha)).sort(ordenar)
  const primeiro = proximos[0]

  return {
    total: lista.length,
    hoje: aniversariantesHoje,
    proximos,
    proximo: primeiro ? proximos.filter(o => o.diasAte === primeiro.diasAte) : [],
    em7Dias: proximos.filter(o => o.diasAte <= 7).length,
    em30Dias: proximos.filter(o => o.diasAte <= 30).length
  }
}

// ---------- Formatação ----------

export function formatarData (data) {
  return data.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })
}

// "25 de janeiro"
export function formatarDiaMes (data) {
  return data.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })
}

// "Amanhã" · "3 dias"
export function textoDias (dias) {
  if (dias === 0) return 'Hoje'
  if (dias === 1) return 'Amanhã'
  return `${dias} dias`
}

// "Faltam 3 dias!" · "É amanhã!"
export function textoContagem (dias) {
  if (dias === 0) return 'É hoje!'
  if (dias === 1) return 'É amanhã!'
  return `Faltam ${dias} dias!`
}

export function textoIdade (idade) {
  if (idade === null || idade === undefined || idade < 0) return ''
  return idade === 1 ? '1 ano' : `${idade} anos`
}

export function iniciais (nome) {
  const partes = nome.trim().split(/\s+/)
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : ''
  return (partes[0][0] + ultima).toUpperCase()
}
