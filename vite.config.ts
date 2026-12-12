import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { forcedScheme } from './forcedScheme'

// Served from https://fotiskechagias.github.io/myProgress/
const base = '/myProgress/'

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? 'dev'),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  // Dark rules also follow Ρυθμίσεις → Εμφάνιση, not only the iPhone (forcedScheme.ts).
  css: { postcss: { plugins: [forcedScheme()] } },
  plugins: [
    react(),
    VitePWA({
      // Our own service worker (src/sw.ts): offline files plus push notifications.
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        id: base,
        name: 'myProgress',
        short_name: 'myProgress',
        description: 'Προσωπική εφαρμογή αυτοβελτίωσης',
        lang: 'el',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f2f3f7',
        theme_color: '#f2f3f7',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
      },
    }),
  ],
})
