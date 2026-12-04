# Família Pinheiro (familia-pinheiro)

App da Família Pinheiro

## Install the dependencies
```bash
yarn
```

### Start the app in development mode (hot-code reloading, error reporting, etc.)
```bash
quasar dev
```

### Run the unit tests
```bash
yarn test
```

### Push notifications
The daily birthday push notifications are sent by a Cloudflare Worker in [`cloudflare/`](cloudflare/README.md), which is deployed separately from the Netlify frontend.

### Lint the files
```bash
yarn run lint
```

### Build the app for production
```bash
quasar build
```

### Customize the configuration
See [Configuring quasar.conf.js](https://quasar.dev/quasar-cli/quasar-conf-js).
