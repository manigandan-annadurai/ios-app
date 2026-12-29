import { useEffect, useRef, useState } from 'react'

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// Counts from the old amount to the new one when it changes. The first amount appears at once.
export function useRolling(target) {
  const [shown, setShown] = useState(target)
  const last = useRef(target)
  useEffect(() => {
    const start = last.current
    const set = value => { last.current = value; setShown(value) }
    if (start === target) return
    if (still()) return set(target)
    let frame
    let began
    const step = now => {
      began ??= now
      const t = Math.min(1, (now - began) / 500)
      // Whole rupees on the way, so the paise do not flicker.
      set(t === 1 ? target : Math.round((start + (target - start) * (1 - (1 - t) ** 3)) / 100) * 100)
      if (t < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target])
  return shown
}

// The entry saved a moment ago, so lists can point it out once.
let saved = { id: null, at: 0 }
export const markSaved = id => { saved = { id, at: Date.now() } }
export const isJustSaved = id => id === saved.id && Date.now() - saved.at < 4000
