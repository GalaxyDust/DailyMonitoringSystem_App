import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// Test frontend (Tahap 10): jsdom tanpa browser fisik — cukup untuk
// helper murni dan komponen UI kunci. Backend tetap diuji unittest Python.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{js,jsx}'],
  },
})
