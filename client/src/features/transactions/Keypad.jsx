import { Delete } from 'lucide-react'

export const pressKey = (text, key) => {
  if (key === 'back') return text.slice(0, -1)
  if (key === '.' && text.includes('.')) return text
  if (/\.\d\d$/.test(text) || text.replace('.', '').length >= 12) return text
  return text === '0' && key !== '.' ? key : text + key
}
export function Keypad({ onPress }) {
  return (
    <div role="group" aria-label="Amount keypad" className="mt-4 grid grid-cols-3 gap-1.5 md:hidden">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'].map(key => (
        <button key={key} type="button" onClick={() => onPress(key)} aria-label={key === 'back' ? 'Delete last digit' : key === '.' ? 'Decimal point' : key}
          className="grid h-11 place-items-center rounded-card bg-sunken text-lg font-semibold select-none transition-transform duration-100 active:scale-90 active:bg-line">{key === 'back' ? <Delete className="size-5" aria-hidden="true" /> : key}</button>
      ))}
    </div>
  )
}
