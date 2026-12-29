import { setupIonicReact } from '@ionic/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { applyTheme, SessionProvider } from '@app/lib/session.jsx'
import { App } from './App.jsx'
import { Ledgerly } from './device/bridge.js'
import './app.css'

setupIonicReact({ mode: 'ios', swipeBackEnabled: true })
applyTheme(localStorage.getItem('theme') ?? 'system')
// Data is on the device, so reads are cheap and never wait for a network.
const client = new QueryClient({ defaultOptions: { queries: { staleTime: 5000, retry: false, networkMode: 'always' }, mutations: { networkMode: 'always' } } })
createRoot(document.getElementById('root')).render(<QueryClientProvider client={client}><SessionProvider><App /></SessionProvider></QueryClientProvider>)
// Only a debug build on the simulator can ask for this.
Ledgerly.getState().then(state => state.checkBackup && import('./device/backupCheck.js').then(m => m.runBackupCheck())).catch(() => {})
