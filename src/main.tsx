import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/familjen-grotesk/400.css'
import '@fontsource/familjen-grotesk/500.css'
import '@fontsource/familjen-grotesk/600.css'
import '@fontsource/familjen-grotesk/700.css'
import './index.css'
import { App } from './App.tsx'
import { loadApi } from './api/index.ts'

const root = document.getElementById('root')
if (!root) throw new Error('Elemento #root não encontrado')

void loadApi().then((api) => {
  createRoot(root).render(
    <StrictMode>
      <App api={api} />
    </StrictMode>,
  )
})
