import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { App } from './app/App.jsx'
import { ToastProvider } from './components/Toast.jsx'
import { applyTheme, SessionProvider } from './lib/session.jsx'
import './styles/index.css'

applyTheme(localStorage.getItem('theme') ?? 'system')
const client = new QueryClient({
  defaultOptions: {
    // Requests still run when the browser reports offline, so pages show a clear error instead of waiting forever.
    queries: { staleTime: 20_000, networkMode: 'always', retry: (count, err) => count < 1 && (err.status === 0 || err.status >= 500) && navigator.onLine },
    mutations: { networkMode: 'always' }
  }
})
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <BrowserRouter><SessionProvider><ToastProvider><App /></ToastProvider></SessionProvider></BrowserRouter>
    </QueryClientProvider>
  </StrictMode>
)
