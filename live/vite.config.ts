import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: './',
  plugins: [react()],
  server: { host: true, port: 5180 },
  preview: { host: true, port: 4180 },
  build: { target: 'es2022', cssCodeSplit: false, assetsInlineLimit: (file: string) => (file.endsWith('.woff2') ? true : undefined), chunkSizeWarningLimit: 4000 },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
})
