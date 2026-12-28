import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const config = loadEnv(mode, process.cwd(), 'VITE_')
  const api = process.env.VITE_API_URL || config.VITE_API_URL
  if (process.env.VERCEL === '1' || process.env.CRYPTOHEALTH_DEPLOY_BUILD === '1') {
    let url: URL
    try { url = new URL(api || '') } catch { throw new Error('Set VITE_API_URL to your Render HTTPS origin') }
    if (url.protocol !== 'https:' || url.pathname !== '/' || url.search || url.hash || url.username || url.password) throw new Error('VITE_API_URL must be an HTTPS origin without a path or credentials')
  }
  return {
  plugins: [
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  server: {
    port: 3000,
  },
  }
})
