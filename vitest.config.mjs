import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// Testes unitários do frontend (yarn test). O Worker tem os próprios em cloudflare/.
export default defineConfig({
  resolve: {
    alias: {
      src: fileURLToPath(new URL('./src', import.meta.url)),
      components: fileURLToPath(new URL('./src/components', import.meta.url))
    }
  },
  test: {
    environment: 'node',
    include: ['test/unit/**/*.test.js']
  }
})
