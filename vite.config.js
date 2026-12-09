import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Satu origin di development: cookie sesi Flask tetap first-party.
// host + allowedHosts diperlukan untuk preview dan akses dari jaringan.
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    allowedHosts: true,
    proxy: {
      '/api': 'http://localhost:8000',
      '/static': 'http://localhost:8000',
      '/qr': 'http://localhost:8000',
      // Hanya rute QR /s/<token>; jangan menangkap /src milik Vite.
      '^/s/': 'http://localhost:8000',
      '/tv': 'http://localhost:8000',
      '/tv-legacy': 'http://localhost:8000',
      '/admin': 'http://localhost:8000',
      '/healthz': 'http://localhost:8000',
      '/fonts': 'http://localhost:8000',
    },
  },
  preview: { host: true, allowedHosts: true },
})
