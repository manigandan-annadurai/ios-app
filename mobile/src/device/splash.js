import { Ledgerly } from './bridge.js'

const atMost = (ms, work) => Promise.race([work.catch(() => {}), new Promise(done => setTimeout(done, ms))])
let opening = false

// Called once there is something to show. The page's splash is drawn first, then the iPhone takes its own
// identical launch picture away, and then the splash opens. A slow step is not waited for.
export async function hideSplash() {
  const splash = document.getElementById('splash')
  if (!splash || opening) return
  opening = true
  await atMost(800, Promise.all([...splash.querySelectorAll('img')].map(img => img.decode())))
  await atMost(800, Ledgerly.ready({ color: getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim() }))
  requestAnimationFrame(() => splash.classList.add('done'))
  setTimeout(() => splash.remove(), 560)
}
