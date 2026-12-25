import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/system/**/*.test.{ts,tsx}'],
    environment: 'jsdom',
    css: true,
    restoreMocks: true,
    clearMocks: true,
    testTimeout: 30_000,
  },
})
