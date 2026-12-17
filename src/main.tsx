import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/familjen-grotesk/400.css'
import '@fontsource/familjen-grotesk/500.css'
import '@fontsource/familjen-grotesk/600.css'
import '@fontsource/familjen-grotesk/700.css'
import './index.css'
import { App } from './App.tsx'
import { loadApi } from './api/index.ts'

// Em autoUpdate, registerSW recarrega a página assim que um service worker novo assume,
// então um deploy novo chega sem precisar fechar o app. Verifica de novo a cada 30 min.
if (import.meta.env.PROD) {
  void import('virtual:pwa-register').then(({ registerSW }) => {
    registerSW({
      immediate: true,
      onRegisteredSW(_url, reg) {
        if (reg) setInterval(() => void reg.update(), 30 * 60_000)
      },
    })
  })
}

const root = document.getElementById('root')
if (!root) throw new Error('Elemento #root não encontrado')

void loadApi().then(({ api, now }) => {
  createRoot(root).render(
    <StrictMode>
      <App api={api} now={now} />
    </StrictMode>,
  )
})
