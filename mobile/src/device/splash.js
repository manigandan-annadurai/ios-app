import { Ledgerly } from './bridge.js'

const atMost = (ms, work) => Promise.race([work.catch(() => {}), new Promise(done => setTimeout(done, ms))])
let opening = false

const DRAW = 960 // the times in index.html: the ring is drawn, then the page opens
const OPEN = 560
const INNER = 57 // inside of the ring, whose centre is 90 above the middle
const wait = ms => new Promise(done => setTimeout(done, ms))

// Called once there is something to show. The page's splash is drawn first, then the iPhone takes its own
// identical launch picture away, and then the splash opens. A slow step is not waited for, except the lock:
// an animation behind it would never be seen. Resolves when the app shows.
export async function hideSplash() {
  const splash = document.getElementById('splash')
  if (!splash || opening) return
  opening = true
  await atMost(800, Promise.all([...splash.querySelectorAll('img')].map(img => img.decode())))
  await atMost(800, Ledgerly.ready({ color: getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim() }))
  await Ledgerly.unlocked().catch(() => {})
  const reach = Math.ceil(Math.hypot(innerWidth / 2, innerHeight / 2 + 90)) + 2
  splash.style.setProperty('--reach', `${reach}px`)
  splash.style.setProperty('--grow', reach / INNER)
  requestAnimationFrame(() => splash.classList.add('done'))
  await wait(DRAW + OPEN / 2)
  setTimeout(() => splash.remove(), OPEN / 2 + 80)
}
