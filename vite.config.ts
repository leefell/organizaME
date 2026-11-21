import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

const dir = (p: string) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // Service worker novo assume na hora; a casca é pequena e não há estado no SW.
      registerType: 'autoUpdate',
      // Registro feito em src/main.tsx (registerSW), que recarrega a página quando há versão nova.
      injectRegister: false,
      includeAssets: ['favicon.svg', 'theme-init.js', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'organizaME',
        short_name: 'organizaME',
        description: 'Finanças pessoais: lance um gasto escrevendo como se fala.',
        lang: 'pt-BR',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#000000',
        theme_color: '#000000',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Cache só da casca (JS, CSS, fontes, ícones). Dados sempre da rede.
        globPatterns: ['**/*.{js,css,html,woff2,svg,png}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        clientsClaim: true,
        skipWaiting: true,
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  resolve: {
    alias: {
      '@shared': dir('./shared'),
      '@server': dir('./server'),
      '@': dir('./src'),
    },
  },
  server: {
    proxy: {
      // O proxy mantém o Origin do navegador (http://localhost:5173), que o servidor confere.
      '/api': 'http://localhost:8787',
    },
  },
})
