import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/contract/**/*.test.{ts,tsx}'],
    environment: 'node',
    restoreMocks: true,
    clearMocks: true,
    testTimeout: 60_000,
  },
})
