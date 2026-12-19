import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Absolute base for clean URLs (deep links like /delivery/:id). The hash-router
  // preview build (VITE_ROUTER=hash) uses a relative base so it works from any sub-path.
  base: process.env.VITE_ROUTER === 'hash' ? './' : '/',
  build: {
    // three + r3f + postprocessing form one lazily-loaded ~280 kB (gzip) chunk by design.
    chunkSizeWarningLimit: 1200,
  },
})
