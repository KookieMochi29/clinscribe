import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  // Only scan the app's own page, so throwaway pages in spikes/ are never picked up.
  optimizeDeps: { entries: ['index.html'] },
  test: {
    include: ['functions/**/*.test.ts'],
    environment: 'node',
  },
})
