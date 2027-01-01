import { Ledgerly } from './bridge.js'

const atMost = (ms, work) => Promise.race([work.catch(() => {}), new Promise(done => setTimeout(done, ms))])
let opening = false

// The times and sizes in index.html: the ring is drawn for DRAW, then the page opens. The inside of the ring is INNER, and its centre is UP above the middle.
const [DRAW, OPEN, INNER, UP] = [960, 560, 57, 90]
const wait = ms => new Promise(done => setTimeout(done, ms))
const frame = () => new Promise(done => requestAnimationFrame(done))
// The app behind is still being drawn. Frames that come quickly one after another mean that a movement will be seen from its start.
async function calm() {
  for (let quick = 0, last = await frame(); quick < 3;) { const now = await frame(); quick = now - last < 40 ? quick + 1 : 0; last = now }
}

// Called once there is something to show. The page's splash is drawn first, then the phone takes its own
// identical launch picture away, and then the splash opens. A slow step is not waited for, except the lock:
// an animation behind it would never be seen. Resolves when the app shows.
export async function hideSplash() {
  const splash = document.getElementById('splash')
  if (!splash || opening) return
  opening = true
  await atMost(800, Promise.all([...splash.querySelectorAll('img')].map(img => img.decode())))
  await atMost(800, Ledgerly.ready({ color: getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim() }))
  await Ledgerly.unlocked().catch(() => {})
  await atMost(1000, calm())
  const { draw = DRAW, up = UP, inner = INNER } = splash.dataset // Semippom has its own picture
  const reach = Math.ceil(Math.hypot(innerWidth / 2, innerHeight / 2 + +up)) + 2
  splash.style.setProperty('--reach', `${reach}px`)
  splash.style.setProperty('--grow', reach / inner)
  requestAnimationFrame(() => splash.classList.add('done'))
  await wait(+draw + OPEN / 2)
  setTimeout(() => splash.remove(), OPEN / 2 + 80)
}
