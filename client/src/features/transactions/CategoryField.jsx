import { useId } from 'react'
import { Controller } from 'react-hook-form'
import { CategoryIcon } from '../../components/CategoryIcon.jsx'
import { Choices } from '../../components/Field.jsx'
import { useCategories } from '../../lib/queries.js'
import { categoryColour } from '../../lib/tones.js'

// Six categories within reach, the chosen and recent ones first, and the rest in a list.
export function CategoryField({ form, categories, recentIds }) {
  const name = useId()
  const all = useCategories().data ?? categories
  return (
    <Controller control={form.control} name="categoryId" render={({ field, fieldState }) => {
      const firsts = [...new Set([field.value, ...recentIds])].map(id => categories.find(c => c.id === id)).filter(Boolean)
      const quick = [...firsts, ...categories.filter(c => !firsts.includes(c))].slice(0, 6)
      return (
        <div>
          <Choices legend="Category" name={name} value={field.value} onChange={field.onChange} error={fieldState.error}
            options={quick.map(c => ({ value: c.id, label: c.name, icon: <span className="tint" style={{ color: categoryColour(c.id, all) }}><CategoryIcon name={c.icon} className="size-4" /></span> }))} />
          {categories.length > quick.length && (
            <select aria-label="All categories" className="control mt-2" value={quick.some(c => c.id === field.value) ? '' : field.value} onChange={e => e.target.value && field.onChange(e.target.value)}>
              <option value="">All categories</option>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
        </div>
      )
    }} />
  )
}
