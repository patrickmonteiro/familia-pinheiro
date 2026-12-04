/* eslint-env node */
// Plugin de webpack que publica /aniversarios.json a partir de src/constantes/nivers.js.
//
// O Worker de notificações (cloudflare/) lê esse arquivo para saber quem faz
// aniversário. nivers.js continua sendo a única fonte dos dados: o JSON é gerado
// em todo build (e no dev server) e nunca é editado à mão.
//
// Só vão para o JSON os campos necessários para notificar: id, nome, dia, mes.
// Os mesmos dados já estão no bundle do app; ano e foto (opcionais) ficam de fora.

const fs = require('fs')
const path = require('path')

const NOME = 'AniversariosJsonPlugin'
const ARQUIVO_SAIDA = 'aniversarios.json'
const ORIGEM = path.resolve(__dirname, '../src/constantes/nivers.js')

// nivers.js é um módulo ES sem imports. Importar como data: URL funciona em
// qualquer Node suportado e sempre lê a versão atual do arquivo (sem cache).
async function carregarAniversarios () {
  const codigo = fs.readFileSync(ORIGEM, 'utf8')
  const modulo = await import(`data:text/javascript;charset=utf-8,${encodeURIComponent(codigo)}`)
  return modulo.default().aniversarios
}

// Mesmo id usado em src/services/aniversarios.js ("MM-DD-Nome"), sem o ano.
async function gerarJson () {
  const grupos = await carregarAniversarios()
  const pessoas = grupos.flatMap(grupo => grupo.pessoas.map(pessoa => ({
    id: `${grupo.mes}-${pessoa.dia}-${pessoa.nome}`,
    nome: pessoa.nome,
    dia: Number(pessoa.dia),
    mes: Number(grupo.mes)
  })))
  return JSON.stringify({ versao: 1, pessoas }, null, 2) + '\n'
}

class AniversariosJsonPlugin {
  apply (compiler) {
    const { Compilation, sources } = compiler.webpack

    compiler.hooks.thisCompilation.tap(NOME, compilation => {
      compilation.fileDependencies.add(ORIGEM)
      compilation.hooks.processAssets.tapPromise(
        { name: NOME, stage: Compilation.PROCESS_ASSETS_STAGE_ADDITIONAL },
        async () => {
          // Se falhar, o build falha: sem o JSON, as notificações param em silêncio.
          compilation.emitAsset(ARQUIVO_SAIDA, new sources.RawSource(await gerarJson()))
        }
      )
    })
  }
}

module.exports = { AniversariosJsonPlugin, gerarJson }
