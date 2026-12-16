import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// standard.css traz o eixo de largura, usado nos títulos condensados.
import '@fontsource-variable/instrument-sans/standard.css'
import '@fontsource-variable/bricolage-grotesque/standard.css'
import './estilo.css'
import App from './App'

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
