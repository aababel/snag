import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    globals: true,
    // Date logic is local-time logic; pin the zone so tests are the same on a
    // laptop and in CI. Los Angeles has daylight-saving changes to exercise.
    // Tests never read a developer's .env.local: Supabase is always "not
    // configured" unless a test passes its own settings.
    env: {
      TZ: 'America/Los_Angeles',
      VITE_SUPABASE_URL: '',
      VITE_SUPABASE_PUBLISHABLE_KEY: '',
    },
    environment: 'jsdom',
    exclude: ['e2e/**', 'node_modules/**'],
    coverage: {
      provider: 'v8',
      include: ['src/domain/**'],
      exclude: ['src/domain/**/*.test.ts', 'src/domain/index.ts'],
      // Pricing and budget logic must stay well covered (CLAUDE.md: 80%).
      thresholds: { statements: 80, branches: 80 },
    },
    setupFiles: ['./src/shared/test/setup.ts'],
  },
})
