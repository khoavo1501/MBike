import process from 'node:process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const target = env.VITE_API_PROXY_TARGET || 'http://localhost:8000'

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      port: 5173,
      watch: {
        // Docker Desktop bind mounts on Windows often do not forward native file events.
        usePolling: env.VITE_USE_POLLING === 'true',
        interval: 1000,
      },
      proxy: {
        '/api': { target, changeOrigin: true },
        '/up': { target, changeOrigin: true },
      },
    },
  }
})
