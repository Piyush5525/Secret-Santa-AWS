import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // Locally the app calls /api/... on its own origin and Vite forwards it to the API, so no CORS
  // setup is needed. On AWS, set VITE_API_URL to the API Gateway URL at build time instead.
  const apiTarget = env.API_PROXY_TARGET ?? 'http://localhost:4000'
  // Link previews (WhatsApp, iMessage, Slack...) need an absolute image URL. Set VITE_PUBLIC_URL to
  // the site's public address (e.g. https://secretsanta.example.com) when it is deployed.
  const publicUrl = (env.VITE_PUBLIC_URL ?? '').replace(/\/$/, '')

  return {
    plugins: [
      react(),
      {
        name: 'public-url-in-html',
        transformIndexHtml: (html) => html.replaceAll('__PUBLIC_URL__', publicUrl),
      },
    ],
    // Absolute base for clean URLs (deep links like /e/:id/match). The hash-router preview
    // build (VITE_ROUTER=hash) uses a relative base so it works from any sub-path.
    base: process.env.VITE_ROUTER === 'hash' ? './' : '/',
    server: {
      // Same port as WEB_ORIGIN's default, so invite links (<WEB_ORIGIN>/?invite=CODE) open this app.
      port: 5173,
      proxy: {
        '/api': { target: apiTarget, changeOrigin: true, rewrite: (p) => p.replace(/^\/api/, '') },
      },
    },
    preview: {
      port: 4173,
      proxy: {
        '/api': { target: apiTarget, changeOrigin: true, rewrite: (p) => p.replace(/^\/api/, '') },
      },
    },
    build: {
      // three + r3f + postprocessing form one lazily-loaded chunk by design.
      chunkSizeWarningLimit: 1200,
    },
  }
})
