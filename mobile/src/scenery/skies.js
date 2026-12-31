// The colours of the Overview scene at each time of day, and the colour of every other page.
const SKIES = {
  morning: { sky: ['#FBDDB8', '#FBEBD0', '#E8F1DD'], far: '#C6DDC4', mid: '#97C3A5', near: '#5A9E82', front: '#2F7560', lake: '#D8ECE4', wall: '#F8EAD2', roof: '#C9694E', light: '#7A5A44', birds: '#7F6A55' },
  afternoon: { sky: ['#A9D7EC', '#CBE7EF', '#EAF5EC'], far: '#B4D9BE', mid: '#7DBC93', near: '#45976F', front: '#246A50', lake: '#9CD0E4', wall: '#FFF6E4', roof: '#C9694E', light: '#6B8A94' },
  evening: { sky: ['#EFA27C', '#F6C095', '#FBE0BE'], far: '#D59F86', mid: '#A47A72', near: '#5F625F', front: '#2B4A44', lake: '#F4B98E', wall: '#D9A98A', roof: '#6E3F3A', light: '#FFE3A0', birds: '#6B4038' },
  night: { sky: ['#0A1B28', '#12323A', '#1D4A4A'], far: '#1D4F4B', mid: '#163F3C', near: '#0F302E', front: '#0A2422', lake: '#2A5F62', wall: '#23433F', roof: '#0C211F', light: '#FFD27A' }
}
export const PAGE_TINTS = { transactions: '--move', bills: '--chart-2', more: '--chart-1', accounts: '--chart-3', budgets: '--chart-4', goals: '--chart-1', owed: '--chart-4', reports: '--chart-1', summary: '--chart-5', settings: '--muted' }

const mix = (a, b, share) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - share) + parseInt(b.slice(i, i + 2), 16) * share).toString(16).padStart(2, '0')).join('')
// Dark mode has a darker version of every scene. Night needs only a little.
export function skyOf(part, dark) {
  const s = SKIES[part]
  if (!dark) return s
  const night = part === 'night'
  const dim = colour => colour && mix(colour, '#0A2027', night ? 0.25 : 0.7)
  return {
    ...s, far: dim(s.far), mid: dim(s.mid), near: dim(s.near), lake: dim(s.lake), wall: dim(s.wall), roof: dim(s.roof),
    front: mix(s.front, '#0A2027', 0.6), light: '#FFD27A',
    sky: [mix(s.sky[0], '#081820', night ? 0.3 : 0.8), dim(s.sky[1]), mix(s.sky[2], '#0A2027', night ? 0.25 : 0.62)]
  }
}
// The pages with a sky at the top: Overview, and the sign-in pages of the online edition.
export const hasSky = page => page === 'overview' || page === 'sign-in'
// The colour at the very top of a page. Android shows it behind the clock where the page cannot reach.
export function topColour(page, part, dark) {
  if (hasSky(page)) return skyOf(part, dark).sky[0]
  const styles = getComputedStyle(document.documentElement)
  const canvas = styles.getPropertyValue('--canvas').trim()
  return PAGE_TINTS[page] ? mix(canvas, styles.getPropertyValue(PAGE_TINTS[page]).trim(), 0.17) : canvas
}
