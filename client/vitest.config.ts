import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // jsdom 提供 window / document / localStorage，用于测 Markdown 渲染与 store
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
