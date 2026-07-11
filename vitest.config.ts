import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

// Unit tests target pure logic (validators, rate limiter, role predicates,
// formatting utils) — node environment, no DOM needed. Component/DOM tests
// can add a jsdom project later if required.
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/lib/**'],
      reporter: ['text', 'html'],
    },
  },
})
