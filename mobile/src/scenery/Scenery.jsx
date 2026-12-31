import { useSyncExternalStore } from 'react'
import { usePartOfDay } from '@app/features/greeting/Greeting.jsx'
import { useSession } from '@app/lib/session.jsx'
import { PAGE_TINTS, skyOf } from './skies.js'
import './scenery.css'

// Pictures behind a page. They sit in the fixed place of the content, so they move with the page and not with what is read.
// They only decorate: a screen reader skips them, and nothing on a page depends on them.
const watchTheme = changed => {
  const observer = new MutationObserver(changed)
  observer.observe(document.documentElement, { attributeFilter: ['data-theme'] })
  return () => observer.disconnect()
}
export const useDark = () => useSyncExternalStore(watchTheme, () => document.documentElement.dataset.theme === 'dark')

const Palm = ({ x, y, s, flip = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${s * flip} ${s})`}>
    <path d="M-1.6 0C-.6-14 1-26 6-38l2.6 1C4.4-26 2.6-13 2.4 0Z" />
    <path d="M7-38c-6-7-15-7-20-1 7-3 13-2 20 1Zm0 0c-9-2-16 3-17 11 5-6 10-9 17-11Zm0 0c1-8 8-12 16-9-7 1-11 4-16 9Zm0 0c8-4 16 0 18 8-6-5-11-7-18-8Zm0 0c5 3 8 9 6 16-1-7-3-11-6-16Z" />
  </g>
)
const Cloud = ({ x, y, s, o }) => <path transform={`translate(${x} ${y}) scale(${s})`} fill="#fff" opacity={o} d="M4 16a8 8 0 0 1 2-15.6A12 12 0 0 1 28-2a9 9 0 0 1 9 5 7 7 0 0 1 2 13Z" />
const Birds = ({ at, colour }) => <g className="birds" fill="none" stroke={colour} strokeWidth="1.8" strokeLinecap="round">{at.map(([x, y, s]) => <path key={x} transform={`translate(${x} ${y}) scale(${s})`} d="M0 0q4-5 8 0 4-5 8 0" />)}</g>
const STARS = [[24, 22, 1.2], [70, 38, 0.9], [118, 16, 1.3], [150, 50, 0.9], [182, 26, 1], [212, 62, 1.2], [262, 18, 0.9], [300, 40, 1.3], [352, 22, 1], [374, 58, 0.9], [40, 122, 1], [96, 116, 0.8], [160, 112, 1.1], [330, 120, 0.9], [236, 104, 0.8]]

const LIGHTS = {
  morning: <><circle cx="206" cy="148" r="46" fill="#FFD08A" opacity=".45" /><circle cx="206" cy="148" r="28" fill="#F9A94F" /></>,
  afternoon: <><circle cx="205" cy="40" r="34" fill="#FFF0B8" opacity=".55" /><circle cx="205" cy="40" r="20" fill="#FFD45E" /></>,
  evening: <><circle cx="206" cy="155" r="44" fill="#FFCF8F" opacity=".5" /><circle cx="206" cy="155" r="27" fill="#D9512F" /></>,
  night: <><circle cx="206" cy="124" r="30" fill="#F6ECC9" opacity=".12" /><path d="M212 104a20 20 0 1 0 14 33 17 17 0 0 1-14-33Z" fill="#F6ECC9" /></>
}
const Reflection = ({ colour, opacity }) => <path d="M190 187h32M196 192h20M200 197h12" stroke={colour} strokeWidth="2.2" strokeLinecap="round" opacity={opacity} />
const AIR = {
  morning: c => <><Cloud x={286} y={112} s={0.8} o={0.7} /><Birds at={[[120, 122, 1], [140, 131, 0.7]]} colour={c} /></>,
  afternoon: () => <><Cloud x={92} y={122} s={1} o={0.85} /><Cloud x={296} y={116} s={1.15} o={0.85} /><Cloud x={208} y={128} s={0.6} o={0.75} /></>,
  evening: c => <Birds at={[[98, 118, 1.1], [120, 128, 0.8], [82, 132, 0.7], [300, 122, 0.9]]} colour={c} />,
  night: () => <g fill="#FDF6DC" opacity=".85">{STARS.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} />)}</g>
}
// The land is drawn once, 390 wide. Wider screens get mirrored copies beside it, whose edges meet.
const COPIES = ['scale(-1 1)', 'translate(780) scale(-1 1)', 'translate(-780)', 'translate(780)', 'translate(-780) scale(-1 1)', 'translate(1560) scale(-1 1)']

/** The same place in the morning, afternoon, evening and at night. */
export function Sky({ part, dark }) {
  const c = skyOf(part, dark)
  return (
    <div className="sky" style={{ background: `linear-gradient(${c.sky.join(',')})` }}>
      <svg viewBox="0 0 390 236" width="390" height="236">
        <g className={part === 'afternoon' ? 'high-sun' : undefined}><g key={part} className="sun-up">{LIGHTS[part]}</g></g>
        <g id="scene-land">
          <g opacity={dark && part !== 'night' ? 0.3 : 1}>{AIR[part](c.birds)}</g>
          <path fill={c.far} d="M0 178C40 150 78 146 118 166c30-22 62-10 88 6 34-30 74-34 108-10 28-14 54-14 76-2v76H0Z" />
          <path fill={c.mid} d="M0 190c36-20 82-22 126-3 26 4 60 4 96-1 50-24 112-24 168-4v54H0Z" />
          <path fill={c.lake} d="M96 186c50-5 160-5 212 1 20 6 10 20-20 26H120c-34-6-50-22-24-27Z" />
          <path fill={c.near} d="M0 188c44-8 86 0 118 16 40 14 96 12 146-2 40-16 84-22 126-16v50H0Z" />
          <g transform="translate(304 194)"><path d="M0 0v-13h22V0Z" fill={c.wall} /><path d="M-4-12 11-23l15 11Z" fill={c.roof} /><path d="M4-9h5v5H4Zm9 0h5v9h-5Z" fill={c.light} /></g>
          <g fill={c.front}><Palm x={50} y={197} s={0.95} /><Palm x={70} y={200} s={0.7} flip={-1} /><Palm x={350} y={196} s={0.85} flip={-1} /></g>
          <path fill={c.front} d="M0 204c60-10 120 10 190 8s140-24 200-8v32H0Z" />
        </g>
        {part === 'evening' && <Reflection colour="#D9512F" opacity=".7" />}
        {part === 'night' && <Reflection colour="#F6ECC9" opacity=".6" />}
        {COPIES.map(place => <use key={place} href="#scene-land" transform={place} />)}
      </svg>
    </div>
  )
}
/** The sky behind the top of Overview. */
export function OverviewScene() {
  const part = usePartOfDay(useSession().user.timezone)
  return <div slot="fixed" className="scenery" data-testid="scene" data-part={part} aria-hidden="true"><Sky part={part} dark={useDark()} /></div>
}

// Fill and line in the page's colour. Both stay so faint that the text on top keeps its contrast.
const fill = o => ({ fill: 'var(--c)', fillOpacity: o })
const line = (o, width) => ({ fill: 'none', stroke: 'var(--c)', strokeOpacity: o, strokeWidth: width, strokeLinecap: 'round', strokeLinejoin: 'round' })
const Rest = ({ r }) => <circle cx="50" cy="700" r={r} {...fill(0.043)} />
const TOPS = {
  transactions: <><path d="M-20 250C80 190 150 300 260 230S400 150 420 160" {...line(0.084, 26)} /><path d="M-20 330C90 280 170 390 290 310S400 250 420 250" {...line(0.049, 26)} /><circle cx="330" cy="150" r="34" {...fill(0.085)} /><circle cx="330" cy="150" r="25" {...line(0.14, 2)} /><path transform="translate(320 137) scale(1.13)" d="M0 0h18M0 8h18M4 0c14 0 14 15 0 15H0l13 13" {...line(0.18, 2.6)} /></>,
  bills: <g transform="rotate(9 320 210)"><rect x="236" y="120" width="190" height="190" rx="22" {...fill(0.068)} /><path d="M236 168h190M280 104v34M344 104v34" {...line(0.12, 4)} />{[0, 1, 2].flatMap(r => [0, 1, 2, 3].map(c => <rect key={`${r}${c}`} x={254 + c * 42} y={188 + r * 38} width="26" height="22" rx="6" {...fill(r === 1 && c === 1 ? 0.13 : 0.06)} />))}</g>,
  more: <><circle cx="350" cy="170" r="120" {...fill(0.06)} /><circle cx="350" cy="170" r="76" {...line(0.09, 18)} /></>,
  accounts: <g transform="translate(222 118)"><path d="M0 60 92 6l92 54v14H0Z" {...fill(0.1)} />{[14, 58, 102, 146].map(x => <rect key={x} x={x} y="84" width="22" height="84" rx="5" {...fill(0.077)} />)}<rect x="-6" y="176" width="200" height="16" rx="6" {...fill(0.11)} /></g>,
  budgets: <><circle cx="336" cy="190" r="92" {...line(0.063, 34)} /><path d="M336 98a92 92 0 0 1 80 138" {...line(0.12, 34)} /></>,
  goals: <><path d="M150 330 268 158l44 60 30-36 90 148Z" {...fill(0.085)} /><path d="m268 158-28 41 18-4 12 13 14-14 12 3Z" {...fill(0.12)} /><path d="M268 158v-42l34 12-34 12" {...line(0.22, 4)} /></>,
  owed: <><circle cx="296" cy="150" r="32" {...fill(0.1)} /><path d="M236 250c0-38 26-58 60-58s60 20 60 58Z" {...fill(0.077)} /><circle cx="376" cy="176" r="26" {...fill(0.085)} /><path d="M330 262c0-32 20-48 46-48s46 16 46 48Z" {...fill(0.06)} /></>,
  reports: <>{[[214, 90], [258, 140], [302, 108], [346, 180]].map(([x, h]) => <rect key={x} x={x} y={300 - h} width="32" height={h} rx="8" {...fill(0.077)} />)}<path d="M196 230c40-20 50-50 90-44s50-40 116-70" {...line(0.14, 5)} /></>,
  summary: <g transform="rotate(7 320 210)"><rect x="230" y="116" width="180" height="210" rx="20" {...fill(0.068)} /><path d="M256 160h70M256 188h120M256 214h96" {...line(0.12, 5)} /><path d="m262 270 22 22 44-48" {...line(0.18, 7)} /></g>,
  settings: <><circle cx="332" cy="190" r="62" {...line(0.07, 26)} />{Array.from({ length: 8 }, (_, i) => <rect key={i} transform={`rotate(${i * 45} 332 190)`} x="321.5" y="97" width="21" height="25" rx="5.5" {...fill(0.085)} />)}</>
}
const FEET = {
  transactions: <path d="M-20 740C70 680 190 800 290 720S400 680 420 680" {...line(0.042, 40)} />,
  bills: <path transform="rotate(-8 70 640)" d="M-10 560h150v220l-19-12-19 12-19-12-18 12-19-12-19 12-19-12-18 12Z" {...fill(0.043)} />,
  more: <><circle cx="30" cy="640" r="150" {...fill(0.05)} /><path d="M30 540a100 100 0 1 1-86 50" {...line(0.084, 22)} /></>,
  accounts: <rect transform="rotate(-12 90 660)" x="-40" y="610" width="220" height="136" rx="20" {...fill(0.043)} />,
  budgets: <Rest r="112" />,
  goals: <path d="M-30 760C60 640 130 700 200 650s120-10 220-60v260H-30Z" {...fill(0.06)} />,
  owed: <><Rest r="96" /><circle cx="178" cy="752" r="44" {...fill(0.043)} /></>,
  reports: <path d="M-20 700c70 0 80-90 150-80s80 50 140 20 90-90 150-100v260H-20Z" {...fill(0.06)} />,
  summary: <Rest r="110" />,
  settings: <Rest r="104" />
}
/** Each other page has its own colour and picture. */
export function PageArt({ page }) {
  if (!TOPS[page]) return null
  return (
    <div slot="fixed" className="scenery" data-testid="page-art" data-page={page} style={{ '--c': `var(${PAGE_TINTS[page]})` }} aria-hidden="true">
      <div className="wash">
        <svg className="art-top" viewBox="0 0 390 420" width="390" height="420">{TOPS[page]}</svg>
        <svg className="art-foot" viewBox="0 462 390 340" width="390" height="340">{FEET[page]}</svg>
      </div>
    </div>
  )
}
