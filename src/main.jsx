import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/figtree'
import './index.css'
import App from './App.jsx'
import { openDb } from './db'

const root = createRoot(document.getElementById('root'))

openDb()
  .then(() =>
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    ),
  )
  .catch((e) => {
    root.render(<p style={{ padding: 24 }}>Não foi possível abrir os dados: {e.message}</p>)
  })
