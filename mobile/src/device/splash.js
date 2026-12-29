import { Ledgerly } from './bridge.js'

// Opens the launch picture once there is something to show, then gives the web view the app's own background.
export function hideSplash() {
  const splash = document.getElementById('splash')
  if (!splash || splash.classList.contains('done')) return
  splash.classList.add('done')
  Ledgerly.ready({ color: getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim() }).catch(() => {})
  setTimeout(() => splash.remove(), 520)
}
