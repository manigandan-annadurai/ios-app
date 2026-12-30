import { useEffect, useRef, useState } from 'react'
import { BrandMark } from '@app/components/BrandMark.jsx'
import { Button } from '@app/components/Button.jsx'
import { mark } from '@app/config/brand.js'
import { isAndroid } from '../device/phone.js'
import { useBackButton } from '../device/useBackButton.js'
import { EntryScene, SafeScene, WalletScene } from './scenes.jsx'
import './welcome.css'

const SLIDES = [
  { title: 'See what is free to spend', text: 'Your bills and goals are set aside first. What is left is yours until payday.', Scene: WalletScene },
  { title: 'Add an expense in seconds', text: 'Type the amount, tap a category and save. After Scan & Pay, just say that it went through.', Scene: EntryScene },
  { title: 'Your records stay with you', text: 'No sign-up, and nothing is sent to a server. Lock the app and save a backup in Settings.', Scene: SafeScene }
]
// The ring from the app's mark, large and faint. It turns as the pages move.
const Background = () => (
  <svg className="w-back" viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <g className="turning"><g transform="translate(10 -150) scale(0.625)" fill="none" strokeWidth="88" opacity="0.1">{mark.ring.map(([colour, d]) => <path key={colour} d={d} stroke={colour} />)}</g></g>
    <g className="drifting" fill="#c5f4d8">{[[34, 520, 3], [352, 566, 4], [70, 120, 3.5], [300, 700, 3], [120, 760, 4], [470, 180, 3.5], [430, 640, 4]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} opacity="0.22" />)}</g>
  </svg>
)
// Shown once, before setup, to someone who has not told the app their name yet. started is true when the opening animation is over.
export function Welcome({ started, onDone }) {
  const [at, setAt] = useState(0)
  const page = useRef(null)
  const track = useRef(null)
  const current = useRef(0)
  const width = useRef(0)
  const headings = useRef([])
  const follow = useRef(false) // after a button, the reader moves to the new heading. After a swipe it stays where it is.
  const last = at === SLIDES.length - 1
  const go = next => {
    follow.current = true
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    track.current.scrollTo({ left: next * track.current.clientWidth, behavior: calm ? 'instant' : 'smooth' })
  }
  useEffect(() => { if (follow.current) headings.current[at].focus({ preventScroll: true }); follow.current = false }, [at])
  // The page is dark green in both themes, so the clock and battery have to be light. App.jsx reads this.
  useEffect(() => { document.documentElement.dataset.scene = 'green'; return () => { delete document.documentElement.dataset.scene } }, [])
  // Turning the phone changes the width, so the same page is brought back into place.
  useEffect(() => {
    const settle = new ResizeObserver(() => { width.current = track.current.clientWidth; track.current.scrollTo({ left: current.current * width.current, behavior: 'instant' }) })
    settle.observe(track.current)
    return () => settle.disconnect()
  }, [])
  const moved = () => {
    if (track.current.clientWidth !== width.current) return // being turned, not swiped
    const place = track.current.scrollLeft / width.current
    page.current.style.setProperty('--at', place.toFixed(3))
    current.current = Math.round(place)
    setAt(current.current)
  }
  useBackButton(() => { if (!at) return false; go(at - 1); return true }, 2)
  return (
    <div ref={page} data-android={isAndroid || undefined} className="welcome relative h-full overflow-hidden pt-(--ion-safe-area-top) pb-(--ion-safe-area-bottom)">
      <Background />
      <div className="relative mx-auto flex h-full max-w-[560px] flex-col short:max-w-[820px]">
        <header className="flex min-h-17 items-center justify-between py-3 pr-3 pl-6 short:min-h-13 short:py-1"><BrandMark inverse />{!last && <Button look="quiet" className="text-mint! hover:bg-white/10!" onClick={onDone}>Skip</Button>}</header>
        <div ref={track} onScroll={moved} className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {SLIDES.map(({ title, text, Scene }, i) => (
            <section key={title} aria-label={`${i + 1} of ${SLIDES.length}`} inert={i !== at} className="flex w-full shrink-0 snap-start snap-always flex-col overflow-y-auto px-6 short:grid short:grid-cols-2 short:items-center short:gap-x-8">
              <svg viewBox="0 0 320 290" data-on={started && i === at} className="w-scene min-h-40 w-full flex-1 short:h-full short:min-h-0" aria-hidden="true"><Scene /></svg>
              <div className="min-h-38 pt-5 short:min-h-0 short:pt-0">
                <h1 ref={el => { headings.current[i] = el }} tabIndex={-1} className="text-[28px] leading-tight font-bold tracking-tight outline-none">{title}</h1>
                <p className="mt-2 text-base text-[#d5e4dc]">{text}</p>
              </div>
            </section>
          ))}
        </div>
        <footer className="px-6 pt-3 pb-6 short:flex short:items-center short:gap-6 short:pt-1 short:pb-3">
          <div className="mb-5 flex justify-center gap-2 short:mb-0" aria-hidden="true">{SLIDES.map((s, i) => <span key={s.title} className={`h-2 rounded-full transition-all duration-300 ${i === at ? 'w-6 bg-mint' : 'w-2 bg-white/30'}`} />)}</div>
          <Button className="h-12! w-full bg-mint! text-[#0d2a24]! short:w-auto short:flex-1" onClick={() => last ? onDone() : go(at + 1)}>{last ? 'Set up MG Wallet' : 'Continue'}</Button>
        </footer>
      </div>
    </div>
  )
}
