import { GoalPicture } from './GoalPicture.jsx'

// How far a goal has got, around its picture. The text beside it says the same in words.
export function GoalRing({ value, max, label, colour, picture }) {
  const percent = Math.floor(Math.min(1, Math.max(0, value / max)) * 100)
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="relative size-20 shrink-0">
      <svg viewBox="0 0 80 80" className="size-full -rotate-90" fill="none" strokeWidth="7" aria-hidden="true">
        <circle cx="40" cy="40" r="35.5" stroke="var(--sunken)" />
        {percent > 0 && <circle className="goal-ring transition-[stroke-dasharray] duration-500" cx="40" cy="40" r="35.5" pathLength="100" stroke={colour} strokeLinecap={percent < 100 ? 'round' : 'butt'} strokeDasharray={`${percent < 100 ? percent : 101} 100`} />}
      </svg>
      <span className="glyph absolute inset-3 grid place-items-center rounded-full" style={{ '--glyph': colour }}><GoalPicture name={picture} className="size-[26px]" /></span>
    </div>
  )
}
