import { ChevronDown } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useController } from 'react-hook-form'
import { CategoryIcon } from '../../components/CategoryIcon.jsx'
import { Choices } from '../../components/Field.jsx'
import { useCategories } from '../../lib/queries.js'
import { categoryColour } from '../../lib/tones.js'

// Six categories within reach, the recent ones first, then a list of all of them. They keep their places while you choose.
export function CategoryField({ form, categories, recentIds }) {
  const name = useId()
  const box = useRef(null)
  const all = useCategories().data ?? categories
  const { field, fieldState } = useController({ control: form.control, name: 'categoryId' })
  const [start] = useState(field.value)
  const find = id => categories.find(c => c.id === id)
  const firsts = [...new Set([start, ...recentIds])].map(find).filter(Boolean)
  const six = [...firsts, ...categories.filter(c => !firsts.includes(c))].slice(0, 6)
  const chosen = find(field.value)
  const quick = chosen && !six.includes(chosen) ? [chosen, ...six] : six
  // Brings the chosen one into view when a shop or the full list picked it.
  useEffect(() => {
    const chip = box.current?.querySelector('input:checked')?.closest('label')
    const line = chip?.parentElement
    if (!line) return
    const [c, l] = [chip.getBoundingClientRect(), line.getBoundingClientRect()]
    if (c.left < l.left + 20 || c.right > l.right - 20) line.scrollLeft += c.left - l.left - 20
  }, [field.value])
  return (
    <div ref={box}>
      <Choices oneLine legend="Category" name={name} value={field.value} onChange={field.onChange} error={fieldState.error}
        options={quick.map(c => ({ value: c.id, label: c.name, icon: <span className="tint" style={{ color: categoryColour(c.id, all) }}><CategoryIcon name={c.icon} className="size-4" /></span> }))}
        extra={categories.length > quick.length && (
          <span className="chip shrink-0 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand">All<ChevronDown className="size-4 text-muted" aria-hidden="true" />
            <select aria-label="All categories" className="absolute inset-0 w-full cursor-pointer text-base opacity-0" value="" onChange={e => e.target.value && field.onChange(e.target.value)}>
              <option value="">All categories</option>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </span>
        )} />
    </div>
  )
}
