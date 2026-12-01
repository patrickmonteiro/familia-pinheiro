// Curiosidades derivadas da data de aniversário (signo, cristal, pedra do mês...).
// Funções puras: recebem mês/dia (e ano, quando houver) e devolvem só dados,
// sem formatação de tela. As associações de cristais e pedras seguem as listas
// mais difundidas, mas variam conforme a fonte.

const SIGNOS = [
  // [nome, símbolo, início (mês, dia), elemento, regente, cristal, características]
  { nome: 'Capricórnio', simbolo: '♑', inicio: [12, 22], fim: [1, 19], elemento: 'Terra', regente: 'Saturno', cristal: 'Ônix', caracteristicas: ['Disciplinado', 'Ambicioso', 'Responsável'] },
  { nome: 'Aquário', simbolo: '♒', inicio: [1, 20], fim: [2, 18], elemento: 'Ar', regente: 'Urano', cristal: 'Ametista', caracteristicas: ['Original', 'Independente', 'Humanitário'] },
  { nome: 'Peixes', simbolo: '♓', inicio: [2, 19], fim: [3, 20], elemento: 'Água', regente: 'Netuno', cristal: 'Água-marinha', caracteristicas: ['Sensível', 'Intuitivo', 'Criativo'] },
  { nome: 'Áries', simbolo: '♈', inicio: [3, 21], fim: [4, 19], elemento: 'Fogo', regente: 'Marte', cristal: 'Cornalina', caracteristicas: ['Corajoso', 'Enérgico', 'Determinado'] },
  { nome: 'Touro', simbolo: '♉', inicio: [4, 20], fim: [5, 20], elemento: 'Terra', regente: 'Vênus', cristal: 'Quartzo rosa', caracteristicas: ['Paciente', 'Leal', 'Persistente'] },
  { nome: 'Gêmeos', simbolo: '♊', inicio: [5, 21], fim: [6, 20], elemento: 'Ar', regente: 'Mercúrio', cristal: 'Citrino', caracteristicas: ['Comunicativo', 'Curioso', 'Versátil'] },
  { nome: 'Câncer', simbolo: '♋', inicio: [6, 21], fim: [7, 22], elemento: 'Água', regente: 'Lua', cristal: 'Pedra da lua', caracteristicas: ['Acolhedor', 'Protetor', 'Emotivo'] },
  { nome: 'Leão', simbolo: '♌', inicio: [7, 23], fim: [8, 22], elemento: 'Fogo', regente: 'Sol', cristal: 'Olho de tigre', caracteristicas: ['Generoso', 'Confiante', 'Carismático'] },
  { nome: 'Virgem', simbolo: '♍', inicio: [8, 23], fim: [9, 22], elemento: 'Terra', regente: 'Mercúrio', cristal: 'Amazonita', caracteristicas: ['Organizado', 'Prestativo', 'Detalhista'] },
  { nome: 'Libra', simbolo: '♎', inicio: [9, 23], fim: [10, 22], elemento: 'Ar', regente: 'Vênus', cristal: 'Lápis-lazúli', caracteristicas: ['Diplomático', 'Justo', 'Sociável'] },
  { nome: 'Escorpião', simbolo: '♏', inicio: [10, 23], fim: [11, 21], elemento: 'Água', regente: 'Plutão', cristal: 'Obsidiana', caracteristicas: ['Intenso', 'Leal', 'Perspicaz'] },
  { nome: 'Sagitário', simbolo: '♐', inicio: [11, 22], fim: [12, 21], elemento: 'Fogo', regente: 'Júpiter', cristal: 'Turquesa', caracteristicas: ['Otimista', 'Aventureiro', 'Sincero'] }
]

// Pedra do mês de nascimento (lista moderna mais usada).
const PEDRAS_DO_MES = [
  { nome: 'Granada', significado: 'Amizade e constância' },
  { nome: 'Ametista', significado: 'Calma e equilíbrio' },
  { nome: 'Água-marinha', significado: 'Coragem e serenidade' },
  { nome: 'Diamante', significado: 'Força e amor eterno' },
  { nome: 'Esmeralda', significado: 'Renovação e esperança' },
  { nome: 'Pérola', significado: 'Pureza e sabedoria' },
  { nome: 'Rubi', significado: 'Paixão e vitalidade' },
  { nome: 'Peridoto', significado: 'Força e boa sorte' },
  { nome: 'Safira', significado: 'Sabedoria e lealdade' },
  { nome: 'Opala', significado: 'Criatividade e esperança' },
  { nome: 'Topázio', significado: 'Amizade e alegria' },
  { nome: 'Turquesa', significado: 'Proteção e prosperidade' }
]

const ANIMAIS_CHINESES = ['Rato', 'Boi', 'Tigre', 'Coelho', 'Dragão', 'Serpente', 'Cavalo', 'Cabra', 'Macaco', 'Galo', 'Cão', 'Porco']

// Compara (mês, dia) como um número MMDD.
function chave (mes, dia) {
  return mes * 100 + dia
}

export function signo (mes, dia) {
  const atual = chave(mes, dia)
  // Capricórnio cruza a virada do ano; os demais são intervalos simples.
  return SIGNOS.find(s => {
    const inicio = chave(...s.inicio)
    const fim = chave(...s.fim)
    return inicio <= fim ? atual >= inicio && atual <= fim : atual >= inicio || atual <= fim
  })
}

export function pedraDoMes (mes) {
  return PEDRAS_DO_MES[mes - 1]
}

// Estação do ano no hemisfério sul (datas aproximadas dos solstícios/equinócios).
export function estacao (mes, dia) {
  const atual = chave(mes, dia)
  if (atual >= 1221 || atual <= 319) return { nome: 'Verão', emoji: '☀️' }
  if (atual <= 620) return { nome: 'Outono', emoji: '🍂' }
  if (atual <= 921) return { nome: 'Inverno', emoji: '❄️' }
  return { nome: 'Primavera', emoji: '🌸' }
}

// Dia N do ano (num ano não bissexto, para o número ser o mesmo todo ano).
// 29/02 conta como 59, o mesmo de 28/02 (dia em que é comemorado em anos comuns).
export function diaDoAno (mes, dia) {
  const base = new Date(Date.UTC(2023, mes - 1, mes === 2 && dia === 29 ? 28 : dia))
  return Math.round((base - Date.UTC(2023, 0, 1)) / 86400000) + 1
}

// Data seis meses depois do aniversário (o "meio aniversário").
export function meioAniversario (mes, dia) {
  const mesMeio = ((mes + 5) % 12) + 1
  const ultimoDia = new Date(Date.UTC(2023, mesMeio, 0)).getUTCDate()
  return { mes: mesMeio, dia: Math.min(dia, ultimoDia) }
}

// Signo do horóscopo chinês. O Ano-Novo Chinês cai entre 21/01 e 20/02, então
// quem nasceu nesse período pode ser do animal do ano anterior.
export function signoChines (ano, mes, dia) {
  if (!ano) return null
  const animal = ANIMAIS_CHINESES[((ano - 2020) % 12 + 12) % 12]
  const anterior = ANIMAIS_CHINESES[((ano - 2021) % 12 + 12) % 12]
  const duvida = chave(mes, dia) <= 220
  return { animal, alternativo: duvida ? anterior : null }
}

// Dia da semana em que a pessoa nasceu (precisa do ano).
export function diaDaSemanaNascimento (ano, mes, dia) {
  if (!ano) return null
  return new Date(ano, mes - 1, dia).toLocaleDateString('pt-BR', { weekday: 'long' })
}
