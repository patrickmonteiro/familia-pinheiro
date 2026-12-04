# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

"Família Pinheiro" — a small Quasar (Vue 3) PWA for a family: currently a home page and a birthdays ("Aniversários") list page. Content is in Portuguese (pt-BR).

## Commands

```bash
yarn                  # install dependencies
quasar dev            # dev server with hot reload (opens on port 8080)
yarn run lint         # eslint on .js/.vue files
quasar build          # production build (SPA)
quasar dev -m pwa     # dev server in PWA mode (service worker active)
quasar build -m pwa   # production PWA build -> dist/pwa
yarn run icon         # regenerate PWA icons from icon.png (needs icongenie)
```

`yarn test` runs the frontend unit tests (Vitest 3, `test/unit/`, config in `vitest.config.mjs`). The push Worker in `cloudflare/` has its own `package.json` (npm), tests (`npm test`) and README. There is no `dev`/`build` alias in `package.json` scripts — always invoke `quasar` directly (via the locally installed `@quasar/app-webpack` CLI).

## Architecture

Standard Quasar CLI project on `@quasar/app-webpack` v3 (the successor of the deprecated `@quasar/app`), not Vite-based Quasar. `babel-loader` is a direct devDependency because Quasar resolves it from the project root. `browserslist` in `package.json` uses explicit minimum versions (iOS/Safari ≥ 13); don't switch back to `last N versions`, which narrowed the targets to only the newest browsers once caniuse-lite was updated. Structure and conventions follow Quasar's defaults:

- `src/router/routes.js` — single source of truth for pages/routes. Adding a page means creating it under `src/pages/` and registering a route here as a child of `MainLayout`.
- `src/layouts/MainLayout.vue` — the only layout. Renders a header (title only) and a footer `q-tabs` nav bar (`q-route-tab`) linking to each top-level route (`/`, `/niver`, `/avisos`). New top-level pages should get a corresponding tab here. The header bell (with the unread dot) opens `/central`, the notification center, which is not a tab.
- `src/pages/` — route-level views (`Index.vue` = home + upcoming-birthdays dashboard, `Niver.vue` = birthdays list, `Avisos.vue` = a single "enable push notifications" card, `CentralAvisos.vue` = notification center).
- `src/constantes/` — plain data/composables, not Pinia stores. `nivers.js` exports a `useNiver()` composable-style function that returns `{ aniversarios }`, a static array of `{ mes, descricao, pessoas: [{ dia, nome }] }` — this is the family birthday data itself, hardcoded (not fetched). Adding/editing a birthday means editing this array directly.
- `src/boot/axios.js` — registers `$axios`/`$api` as global properties; `baseURL` is a placeholder (`https://api.example.com`) and unused by any current page. The push Worker is called with plain `fetch` from `src/services/push.service.js`, not through this instance.
- Birthday date math is centralized in `src/services/aniversarios.js`: pure functions that take `hoje` and optionally the people list. `resumoDashboard()` feeds the home dashboard, `aniversariosProximos()` feeds the reminders. Feb 29 falls back to Feb 28 in non-leap years, day differences use `Date.UTC` so DST can't skew them, and the optional `ano`/`foto` fields on a person in `nivers.js` enable the age and photo display. Don't re-implement these rules in components. Date-based trivia (zodiac sign, sign crystal, birthstone, Southern Hemisphere season, Chinese zodiac when `ano` exists) lives in `src/services/curiosidades.js` and is shown by `src/components/pessoa/PessoaDetalhes.vue`, the dialog opened by tapping a person in `Niver.vue` or in the home lists.
- Notification center (in-app only): `src/services/storage.js` (safe `localStorage`) and `src/composables/useLembretes.js`, a module-level singleton holding the notices shown in `/central` and the duplicate-prevention history (key `pessoa|data|antecedência`, lead times fixed at the defaults 0/1/3/7 days). `MainLayout` calls `iniciarLembretes()`, which checks on open, on `visibilitychange` and at midnight while the app is visible. It no longer shows system notifications; those come only from Web Push. Received pushes also land in the center: `public/push-sw.js` stores each one in IndexedDB (`familia-pinheiro-push`/`recebidas`), and `importarRecebidas()` drains it on open, on `visibilitychange` and on the SW's `push-recebido` message. Birthday pushes carry `data` + `aniversarios[{id,nome}]` and reuse the local key `id|data|0`, so the same birthday never appears twice. `src/components/pessoa/ConfeteAniversario.vue` (mounted in `MainLayout`) shows CSS confetti plus a banner once per day when someone has a birthday (`fp.confete.v1`); in dev, `/?confete` forces it. `src/services/notificacoes/suporte.js` keeps the Notification API support/permission helpers used by the push code.
- Push notifications (app closed): a Cloudflare Worker + D1 in `cloudflare/` (deployed separately, Root Directory `cloudflare`) sends one Web Push per day at 08:00 America/Sao_Paulo (cron `0 11 * * *` UTC). It reads `/aniversarios.json`, which `scripts/aniversarios-json.js` (webpack plugin wired in `quasar.conf.js`) generates from `nivers.js` on every build, so `nivers.js` stays the single source. The frontend side is `src/services/push.service.js` + `src/composables/usePushNotifications.js` and the card in `Avisos.vue`. `PUSH_API_URL` and `VAPID_PUBLIC_KEY` are build-time env vars (`build.env`, set in the Netlify UI). The birthday id `MM-DD-Nome` must stay identical in `aniversarios.js`, `aniversarios-json.js` and the Worker, because it's the dedup key.
- No state management library (no Pinia/Vuex) is wired up despite `pinia` appearing in the skills list — don't assume a store exists.
- Quasar config (build, PWA manifest, dev server, framework plugins) lives entirely in `quasar.conf.js`. The `Dialog` Quasar plugin is enabled; `lang` is fixed to `pt-BR`.
- Router uses `history` mode, so the production host must fall back to `index.html` for unknown paths. That fallback and the Node version (22, also in `.nvmrc`) are set in the root `netlify.toml`; the build command and publish folder are set in the Netlify UI. Dependencies need Node ≥ 18.20 (`babel-loader` 10).
- PWA: `quasar.conf.js` uses `workboxPluginMode: 'GenerateSW'`, so Workbox generates the service worker and `src-pwa/custom-service-worker.js` is **not** used (it only applies in `InjectManifest` mode). Edit `pwa.workboxOptions` / `src-pwa/register-service-worker.js` instead. Web Push handlers (`push`, `notificationclick`) live in `public/push-sw.js`, pulled into the generated SW via `workboxOptions.importScripts`: still a single service worker, don't register a second one. Keep that file free of very recent syntax (a parse error breaks SW install and offline). Updates are automatic: `skipWaiting: true` (no `clientsClaim`, so first visits don't reload) and `register-service-worker.js` reloads once on `controllerchange`. There is no "update available" dialog; don't reintroduce one that only calls `location.reload()`, since a waiting worker never activates that way and the dialog loops. `MainLayout.vue` has a workaround in `onMounted` that force-reloads the page on Safari when a `/js/` chunk fails to load (stale-cache issue after deploys).

## Design system

- All visual values live in `src/css/tokens.css` as `--ds-*` CSS custom properties (colors, type scale, 4px spacing scale, radii: card 16px / button 12px, shadows, motion). Light theme is `:root`; dark theme overrides colors only under `body.body--dark` (Quasar's Dark plugin class). Don't hardcode colors or sizes in components. Use tokens or the shared classes in `src/css/app.css` (`ds-page`, `ds-title`, `ds-section-title`, `ds-caption`, `ds-row`, `ds-stack`, `ds-animate-in`).
- The `brand` colors in `quasar.conf.js` mirror the tokens so Quasar's `color="primary"` props still match. Change both together.
- Reusable UI components live in `src/components/ui/` (`AppCard`, `AppButton`, `AppAvatar`, `AppBadge`, `AppField`, `EmptyState`). They are imported locally in each page, not registered globally.
- Theme: `src/composables/useTema.js` toggles and persists light/dark (light is the default). `src/boot/tema.js` applies the saved theme before mount and loads the Inter font, which is self-hosted via `@fontsource-variable/inter` so it works offline.
- Layout is mobile-first: bottom nav below 1024px (`$q.screen.gt.sm` false), nav moves to the header on desktop.

## Brand assets

- The emblem (a pine tree in a shield) lives in `public/brasao.svg` and is the single source for the header logo, the SVG favicon and the PWA icons.
- To regenerate the icons, render the SVG to `icon.png` (1024px, transparent background), e.g. `rsvg-convert -w 1024 -h 1024 public/brasao.svg -o icon.png`, then run `yarn icon`. The current `icongenie` no longer generates `icons/ms-icon-144x144.png` or `icons/apple-launch-1242x2208.png`, but both are still referenced, so redo those two by hand (emblem centered on `#FAF8FF`). Every splash screen in `public/icons/` must have a matching `<link rel="apple-touch-startup-image">` in `src/index.template.html`; delete any extras, because Workbox precaches everything in `public/`.
- `public/og-image.png` (1200×630) is the social sharing image. The Open Graph tags in `src/index.template.html` use the absolute production URL `https://familia-pinheiro.netlify.app/`.

## Conventions

- Vue 3 Composition API via `defineComponent({ setup() {...} })` in `<script>` blocks (not `<script setup>`).
- ESLint config extends `standard` + `plugin:vue/vue3-essential` (see `.eslintrc.js`); no semicolons, standard JS style.
