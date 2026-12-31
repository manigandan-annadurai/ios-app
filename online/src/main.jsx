import { setupIonicReact } from '@ionic/react'
import { createRoot } from 'react-dom/client'
import { applyTheme } from '@app/lib/session.jsx'
import { isAndroid } from '@mobile/device/phone.js'
import { App } from './App.jsx'
import { native, startCheck } from './device/native.js'
import './app.css'

// The same look everywhere. Android has its own back gesture at the edge.
setupIonicReact({ mode: 'ios', swipeBackEnabled: !isAndroid, hardwareBackButton: isAndroid })
document.documentElement.toggleAttribute('data-native', native)
applyTheme(native ? localStorage.getItem('theme') ?? 'system' : 'system')
createRoot(document.getElementById('root')).render(<App />)
startCheck()
