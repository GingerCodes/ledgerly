import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // Expose SB_URL and SB_ANON_KEY (no VITE_ prefix) to the client bundle.
  envPrefix: ['VITE_', 'SB_'],
  build: {
    rollupOptions: {
      output: {
        // Libraries change far less often than the app, so keeping them in their own files lets browsers (and the offline cache) reuse them across deploys.
        manualChunks: (id) => {
          if (!id.includes('node_modules')) return undefined
          if (/node_modules\/(react|react-dom|react-router|scheduler)\//.test(id)) return 'react'
          if (id.includes('@supabase')) return 'supabase'
          return undefined
        },
      },
    },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'favicon-32.png', 'favicon-16.png', 'apple-touch-icon.png', 'favicon-aurora-light.svg', 'favicon-aurora-dark.svg', 'favicon-aurora-light-32.png', 'favicon-aurora-light-16.png', 'favicon-aurora-dark-32.png', 'favicon-aurora-dark-16.png', 'apple-touch-icon-aurora-light.png', 'apple-touch-icon-aurora-dark.png'],
      manifest: {
        name: 'Ledgerly Personal Finance Tracker',
        short_name: 'Ledgerly',
        description: 'A private, cloud-backed personal finance tracker.',
        theme_color: '#245c48',
        background_color: '#f5f7f4',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/pwa-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
        ],
      },
    }),
  ],
})
