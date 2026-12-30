import { Baby, Bike, Car, Check, Gem, Gift, GraduationCap, HeartHandshake, HeartPulse, House, Laptop, Plane, ShieldCheck, Smartphone, Sofa, Target } from 'lucide-react'
import { useWatch } from 'react-hook-form'
import { SLOTS } from '../../lib/tones.js'

// The names match GOAL_PICTURES in server/src/domain/goals.js.
const PICTURES = {
  target: [Target, 'Target'], shield: [ShieldCheck, 'Emergency fund'], plane: [Plane, 'Trip'], phone: [Smartphone, 'Phone'], gem: [Gem, 'Jewellery'],
  home: [House, 'Home'], car: [Car, 'Car'], bike: [Bike, 'Bike'], studies: [GraduationCap, 'Studies'], laptop: [Laptop, 'Laptop'],
  family: [HeartHandshake, 'Family'], gift: [Gift, 'Gift'], baby: [Baby, 'Baby'], health: [HeartPulse, 'Health'], furniture: [Sofa, 'Furniture']
}
const COLOURS = ['Green', 'Orange', 'Blue', 'Pink', 'Gold']
// Goals saved before colours could be chosen keep the one they had, which came from their place in the list.
export const goalColour = (goal, place) => goal?.colour ?? (place + 2) % SLOTS + 1

export function GoalPicture({ name, className }) {
  const [Icon] = PICTURES[name] ?? PICTURES.target
  return <Icon className={className} strokeWidth={1.9} aria-hidden="true" />
}
const FOCUS = 'cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand'
export function PictureFields({ form }) {
  const picture = useWatch({ control: form.control, name: 'picture' })
  const colour = useWatch({ control: form.control, name: 'colour' })
  const choose = (name, value) => form.setValue(name, value, { shouldDirty: true })
  return (
    <div className="space-y-5" style={{ '--goal': `var(--chart-${colour})` }}>
      <fieldset className="min-w-0">
        <legend className="mb-2 text-sm font-semibold">Picture: <span className="font-medium text-muted">{(PICTURES[picture] ?? PICTURES.target)[1]}</span></legend>
        <div className="grid grid-cols-5 gap-2">{Object.entries(PICTURES).map(([key, [, label]]) => (
          <label key={key} className={`grid h-12 place-items-center rounded-card border transition-colors has-checked:border-2 has-checked:border-(--goal) has-checked:bg-[color-mix(in_srgb,var(--goal)_15%,var(--surface))] has-checked:text-(--goal) ${FOCUS}`}>
            <input type="radio" name="goal-picture" className="sr-only" checked={picture === key} onChange={() => choose('picture', key)} /><span className="sr-only">{label}</span><GoalPicture name={key} className="size-[22px]" />
          </label>
        ))}</div>
      </fieldset>
      <fieldset className="min-w-0">
        <legend className="mb-2 text-sm font-semibold">Colour: <span className="font-medium text-muted">{COLOURS[colour - 1]}</span></legend>
        <div className="grid grid-cols-5 gap-2">{COLOURS.map((label, i) => (
          <label key={label} className={`grid h-12 place-items-center rounded-card ${FOCUS}`}>
            <input type="radio" name="goal-colour" className="peer sr-only" checked={colour === i + 1} onChange={() => choose('colour', i + 1)} /><span className="sr-only">{label}</span>
            <span className="grid size-9 place-items-center rounded-full text-on-tone ring-ink ring-offset-3 ring-offset-surface peer-checked:ring-2" style={{ background: `var(--chart-${i + 1})` }}>{colour === i + 1 && <Check className="size-5" strokeWidth={3} aria-hidden="true" />}</span>
          </label>
        ))}</div>
      </fieldset>
    </div>
  )
}
