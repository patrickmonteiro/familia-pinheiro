import { defineConfig } from 'vitest/config'

// Os testes rodam no Node (Web Crypto e fetch são globais). O D1 é simulado por
// node:sqlite aplicando as migrations reais (ver test/helpers/d1.ts).
export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts']
  }
})
