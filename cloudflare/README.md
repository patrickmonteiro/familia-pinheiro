# Notificações push — Família Pinheiro (Cloudflare Workers + D1)

Backend que envia, todos os dias às **08:00 de Brasília**, uma notificação push
para os aparelhos inscritos quando alguém da família faz aniversário. Funciona com
o app fechado, porque o envio parte do servidor (Web Push) e não do app.

Tudo roda no plano gratuito da Cloudflare: Workers, D1, Cron Triggers e Rate Limiting.
Não há Firebase, Supabase nem outro serviço pago. O Web Push (VAPID + criptografia
aes128gcm) é implementado com Web Crypto, sem dependências de runtime.

## Arquitetura

```
 Netlify (PWA Quasar)                         Cloudflare
 ┌──────────────────────────┐   POST /subscribe ┌──────────────────────────┐
 │ /avisos: "Ativar"        │ ────────────────▶ │ Worker                   │
 │ usePushNotifications.js  │   /unsubscribe    │  src/index.ts            │──▶ D1 (inscrições,
 │                          │   /test           │                          │      histórico)
 │ service-worker.js        │                   │ Cron 0 11 * * * (UTC)    │
 │  └ importScripts         │ ◀── push ───────  │  └ runDailyJob           │
 │     (push-sw.js)         │   (FCM / Mozilla  │     ├ GET aniversarios.json ◀── Netlify
 │ /aniversarios.json       │    / Apple / WNS) │     └ Web Push p/ inscritos
 └──────────────────────────┘                   └──────────────────────────┘
```

- **Fonte dos aniversários:** `src/constantes/nivers.js` (frontend). O build do Quasar
  publica `/aniversarios.json` com apenas `id`, `nome`, `dia` e `mes`
  (`scripts/aniversarios-json.js`). Os dados não são copiados para o D1.
- **Service worker:** continua o único SW gerado pelo Workbox (`GenerateSW`). Os eventos
  `push`/`notificationclick` ficam em `public/push-sw.js`, que o Workbox inclui via
  `importScripts`.
- **Identificador do aniversário:** `MM-DD-Nome`, o mesmo id usado pelo frontend
  (`src/services/aniversarios.js`). O ano de nascimento não é usado.

### Estrutura

```
cloudflare/
  src/
    index.ts                      roteador HTTP + handler do cron
    env.ts                        tipos dos bindings
    handlers/
      subscribe.ts                POST /subscribe
      unsubscribe.ts              POST /unsubscribe
      test.ts                     POST /test
      admin.ts                    POST /admin/run-daily (token)
    services/
      birthday.service.ts         lê/valida o JSON, aniversariantes do dia, texto
      push.service.ts             Web Push: VAPID (ES256) + aes128gcm (RFC 8291)
      daily-job.service.ts        rotina diária idempotente
      subscription.repository.ts  consultas no D1
    utils/
      date.ts                     datas no fuso America/Sao_Paulo, 29/02
      validation.ts               validação de payloads/inscrições
      http.ts                     CORS, JSON, limite de corpo, rate limit
  migrations/0001_initial_schema.sql
  schema.sql                      referência do schema completo
  scripts/generate-vapid-keys.mjs
  test/                           testes (Vitest; D1 simulado com node:sqlite)
  wrangler.jsonc
```

## Endpoints

| Método | Rota | Proteção | Descrição |
|---|---|---|---|
| GET | `/health` | nenhuma | `{"status":"ok","database":"ok"}` |
| POST | `/subscribe` | CORS + rate limit por IP | Corpo: `PushSubscription.toJSON()` + `deviceName` opcional. Faz upsert pelo `endpoint` (sem duplicar). |
| POST | `/unsubscribe` | CORS + rate limit + prova de posse | `{ endpoint, keys: { auth } }`. Apaga a inscrição. |
| POST | `/test` | CORS + rate limit (IP e inscrição) + prova de posse | `{ endpoint, keys: { auth } }`. Envia um teste **só para essa inscrição**. |
| POST | `/admin/run-daily` | `Authorization: Bearer ADMIN_TOKEN` | `{ "date"?: "YYYY-MM-DD", "dryRun"?: true }`. Roda a rotina diária sob demanda. |

### Segurança e limitações

- **Sem login de usuários.** O app não tem identidade, e não foi criada uma. A proteção é:
  - **CORS restrito** às origens em `ALLOWED_ORIGINS`. Navegadores de outros sites
    recebem 403. Ferramentas como `curl` não enviam `Origin`, e o CORS não as bloqueia.
    Por isso existem as próximas camadas.
  - **Prova de posse:** `/unsubscribe` e `/test` exigem o `endpoint` **e** o segredo
    `keys.auth` da inscrição (16 bytes aleatórios que só o navegador inscrito conhece).
    Ninguém consegue cancelar a inscrição de outra pessoa nem mandar teste para o aparelho dela.
  - **Allowlist de serviços de push:** o `endpoint` precisa ser HTTPS em FCM, Mozilla,
    Apple ou WNS. Isso impede usar o Worker como proxy para URLs arbitrárias (SSRF).
  - **Rate limiting** (binding da Cloudflare): 10 req/min por IP e rota, e 3 testes/min
    por inscrição. O contador é por data center, então o limite é aproximado.
  - **Corpo:** só `application/json`, até 4 KB.
- **Limitação conhecida:** qualquer pessoa pode chamar `/subscribe` com uma inscrição
  válida própria. Isso só faz essa pessoa receber os avisos de aniversário da família,
  que já são públicos no PWA. Se o app ganhar login, troque essa camada.
- **Rotas administrativas** ficam desligadas (404) sem `ADMIN_TOKEN` com 32+ caracteres.
  O token é comparado em tempo constante.
- Erros inesperados retornam mensagem genérica. Detalhes só aparecem nos logs do Worker.
- O D1 guarda só `endpoint`, `p256dh`, `auth`, um rótulo genérico do aparelho
  (`Android`, `iPhone`...), `active` e datas. O histórico guarda o id do aniversário,
  a data, o status e um resumo de erros (sem endpoints).

### Idempotência (sem notificação duplicada)

`notification_logs` tem `UNIQUE(birthday_key, notification_date)`. Antes de enviar, a
rotina "reserva" cada aniversariante do dia com `INSERT ... ON CONFLICT`. Só o que foi
reservado **nesta** execução entra na notificação. Assim:

- reexecutar o cron, ou chamar `/admin/run-daily` no mesmo dia, não repete o envio;
- status `failed` (nenhum aparelho recebeu) pode ser retomado numa nova execução;
- status `partial` (alguns receberam) **não** é repetido, para não duplicar;
- se o JSON estiver indisponível, nada é reservado, e uma reexecução manual envia normalmente.

Vários aniversariantes no mesmo dia geram **uma** notificação agregada. A falha de um
aparelho não afeta os demais. Respostas `404`/`410` do serviço de push indicam
inscrição expirada, e a linha é apagada.

**Caso não coberto:** se o Worker cair no meio do envio, as linhas ficam como
`processing` e não são reenviadas automaticamente. A escolha prefere perder um aviso a
duplicar. Para reenviar:
`UPDATE notification_logs SET status='failed' WHERE notification_date='AAAA-MM-DD' AND status='processing'`
e depois `/admin/run-daily`.

### Limites do plano gratuito

- **Subrequests:** cada execução pode fazer 50 subrequests externos (1 para o JSON e 1
  por aparelho). Até ~45 aparelhos inscritos funciona no plano gratuito. Acima disso o
  Worker registra um aviso no log. Com mais aparelhos, considere o Workers Paid (US$ 5/mês).
- D1, Cron e Rate Limiting ficam muito abaixo das cotas gratuitas para este uso.

## Configuração (passo a passo)

Pré-requisitos: Node 22.12+ e uma conta Cloudflare. Todos os comandos rodam dentro de `cloudflare/`.

```bash
cd cloudflare
npm install
npx wrangler login
```

### 1. Banco D1

O banco já existe: `familia-pinheiro-db` (id `543c45b7-a0e6-493e-aa2f-20022d00b836`),
configurado em `wrangler.jsonc` (`d1_databases[0]`). O id não é segredo. Para recriar
em outra conta:

```bash
npx wrangler d1 create familia-pinheiro-db
```

e troque o `database_id` no `wrangler.jsonc` pelo id retornado.

### 2. Executar as migrations

```bash
npm run db:migrate:remote   # produção
npm run db:migrate:local    # banco local do `wrangler dev`
```

As migrations só criam objetos (`IF NOT EXISTS`). Para mudar o schema, crie um arquivo
novo `migrations/0002_....sql` e nunca edite os anteriores. `schema.sql` é só uma
referência do estado final.

### 3. Gerar as chaves VAPID

```bash
npm run vapid
```

O script imprime `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e um `ADMIN_TOKEN` aleatório.
Nada é gravado em disco. Gere as chaves **uma vez**: trocá-las invalida todas as
inscrições, e cada pessoa precisa tocar em "Ativar notificações" de novo. O app
substitui a inscrição antiga automaticamente nesse momento.

### 4. Configurar os secrets (nunca no git)

```bash
npx wrangler secret put VAPID_PRIVATE_KEY
npx wrangler secret put ADMIN_TOKEN
```

Também dá para configurar no painel: Workers & Pages → `familia-pinheiro-push` →
Settings → Variables and Secrets → tipo **Secret**.

### 5. Variáveis de ambiente

Worker (`wrangler.jsonc` → `vars`, públicas e versionadas):

| Variável | Valor |
|---|---|
| `VAPID_PUBLIC_KEY` | chave pública gerada no passo 3 |
| `VAPID_SUBJECT` | `https://familia-pinheiro.netlify.app` (ou `mailto:voce@exemplo.com`) |
| `BIRTHDAYS_JSON_URL` | `https://familia-pinheiro.netlify.app/aniversarios.json` |
| `ALLOWED_ORIGINS` | `https://familia-pinheiro.netlify.app` (lista separada por vírgula) |
| `APP_URL` | `https://familia-pinheiro.netlify.app` |

Frontend (Netlify → Site configuration → Environment variables). São lidas **no
build**, então faça um novo deploy depois de criá-las:

| Variável | Valor |
|---|---|
| `PUSH_API_URL` | URL do Worker, ex.: `https://familia-pinheiro-push.<subdominio>.workers.dev` |
| `VAPID_PUBLIC_KEY` | a mesma chave pública do Worker |

Sem essas variáveis, o card mostra "ainda não foram configuradas" e o resto do app
funciona normalmente. O comando de build e a pasta publicada no Netlify não mudam.

### 6. Binding do D1

Já está declarado em `wrangler.jsonc` (`binding: "DB"`). O `database_id` está configurado (passo 1).

### 7. Deploy pelo GitHub (Workers Builds)

No painel da Cloudflare: **Workers & Pages → Create → Import a repository**:

1. Conecte o GitHub e escolha o repositório `familia-pinheiro`.
2. **Project name:** `familia-pinheiro-push` (igual ao `name` do `wrangler.jsonc`).
3. **Root directory:** `cloudflare`
4. **Build command:** deixe vazio. As dependências são instaladas pelo `package-lock.json`.
5. **Deploy command:** `npm run deploy`
   (equivale a `wrangler d1 migrations apply familia-pinheiro-db --remote && wrangler deploy`:
   aplica as migrations pendentes, que nunca são destrutivas, e publica.)
6. **Branch de produção:** `master`.
7. Opcional: em *Build watch paths*, inclua só `cloudflare/*` para mudanças no frontend
   não redeployarem o Worker.

O token de API que o Workers Builds cria precisa da permissão **D1: Edit** para aplicar
as migrations. Se a primeira build falhar com erro de autorização no D1, edite o token
em *Settings → Builds → API token*.

Deploy manual (alternativa): `npm run deploy`.

### 8. Cron Trigger

Já configurado em `wrangler.jsonc`:

```jsonc
"triggers": { "crons": ["0 11 * * *"] }
```

Os Cron Triggers usam UTC. 11:00 UTC = 08:00 em Brasília, porque `America/Sao_Paulo`
é UTC-3 o ano todo desde o fim do horário de verão, em 2019. Se o horário de verão
voltar, ajuste o cron. O "dia" usado para os aniversários é sempre calculado em
`America/Sao_Paulo`, independente do horário de execução. Confira em
*Settings → Triggers → Cron Triggers* depois do deploy.

## Desenvolvimento e testes locais

```bash
cp .dev.vars.example .dev.vars   # preencha com as chaves do `npm run vapid`
npm run db:migrate:local
npm run dev                      # http://localhost:8787 (cron de teste habilitado)
```

- Saúde: `curl http://localhost:8787/health`
- Rodar o cron localmente: `curl "http://localhost:8787/__scheduled?cron=0+11+*+*+*"`
- Frontend apontando para o Worker local (na raiz do repo):
  `PUSH_API_URL=http://localhost:8787 VAPID_PUBLIC_KEY=<pública> quasar dev -m pwa`
  Inclua `http://localhost:8080` em `ALLOWED_ORIGINS` no `.dev.vars`. O push exige o
  modo PWA, porque só nele existe service worker.
- `BIRTHDAYS_JSON_URL` local aponta para produção. Enquanto o frontend novo não estiver
  publicado, o arquivo não existe, e o Worker reporta "resposta não é JSON".

Testes automatizados e checagem de tipos:

```bash
npm test          # Vitest: datas/fuso, 29/02, múltiplos aniversariantes, duplicidade,
                  # inscrições duplicadas/expiradas, falha de envio, JSON indisponível,
                  # CORS, rate limit, admin, criptografia Web Push e JWT VAPID
npm run typecheck
```

Os testes de criptografia descriptografam a mensagem com uma implementação independente
(`node:crypto`), simulando o navegador. Os testes de banco aplicam a migration real
num SQLite em memória (`node:sqlite`).

## Validar o envio real em produção

1. `curl https://familia-pinheiro-push.<subdominio>.workers.dev/health` deve retornar `{"status":"ok","database":"ok"}`.
2. Confira se o JSON está publicado: `curl -I https://familia-pinheiro.netlify.app/aniversarios.json`
   deve responder com `content-type: application/json`.
3. No celular ou computador, abra o app → **Avisos** → **Notificações de aniversário** →
   **Ativar notificações** e aceite a permissão. No iPhone, primeiro instale o app pela
   Tela de Início (iOS 16.4+).
4. Toque em **Testar notificação**. Ela deve chegar em segundos, mesmo com o app em
   segundo plano.
5. Simule a rotina diária sem enviar nada:
   ```bash
   curl -X POST https://<worker>/admin/run-daily \
     -H "Authorization: Bearer $ADMIN_TOKEN" -H "Content-Type: application/json" \
     -d '{"date":"2027-01-29","dryRun":true}'
   ```
   A resposta lista os aniversariantes daquela data e quantos aparelhos receberiam.
6. Envio real para uma data com aniversário. Atenção: notifica **todos** os inscritos,
   uma única vez por data, por causa da idempotência:
   `-d '{"date":"2027-01-29"}'`
7. Histórico: `npx wrangler d1 execute familia-pinheiro-db --remote --command "SELECT * FROM notification_logs ORDER BY id DESC LIMIT 20"`
8. Logs do cron: painel → Worker → *Logs* (observability ligada) ou `npx wrangler tail`.

## Manutenção

- **Pausar um aparelho:** `UPDATE push_subscriptions SET active = 0 WHERE id = '...'`.
  O cron e o `/test` só usam inscrições `active = 1`. O `/subscribe` do próprio aparelho
  reativa a inscrição.
- **Novo aniversário:** edite `src/constantes/nivers.js` no frontend. O próximo deploy do
  Netlify atualiza o JSON, e o Worker não precisa de redeploy.
