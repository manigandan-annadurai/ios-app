import { Archive, ArchiveRestore, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useWatch } from 'react-hook-form'
import { z } from 'zod'
import { Button, IconButton } from '../../components/Button.jsx'
import { CategoryIcon, ICONS } from '../../components/CategoryIcon.jsx'
import { Choices, ErrorText, FormError, Segmented, SelectField, TextField } from '../../components/Field.jsx'
import { Page, Section } from '../../components/Page.jsx'
import { ConfirmDialog, Sheet } from '../../components/Sheet.jsx'
import { Loaded } from '../../components/Status.jsx'
import { useToast } from '../../components/Toast.jsx'
import { api } from '../../lib/api.js'
import { useApiForm, useSave } from '../../lib/form.js'
import { useCategories } from '../../lib/queries.js'
import { hasName } from '../../lib/person.js'
import { useSession } from '../../lib/session.jsx'
import { SettingsExtra } from './SettingsExtra.jsx'
import { DAYS } from '../onboarding/OnboardingPage.jsx'

const name = max => z.string().trim().min(1, 'Enter a name.').max(max, `Use up to ${max} characters.`)
const iconName = key => key.replaceAll('-', ' ')
function CategoryForm({ category, kind, onClose }) {
  const toast = useToast()
  const [confirming, setConfirming] = useState(false)
  const form = useApiForm({
    schema: z.object({ name: name(40), icon: z.string() }), defaultValues: { name: category?.name ?? '', icon: category?.icon ?? 'tag' },
    save: input => category ? api.patch(`/categories/${category.id}`, input) : api.post('/categories', { ...input, kind }), onDone: () => { toast('Category saved'); onClose() }
  })
  const icon = useWatch({ control: form.control, name: 'icon' })
  const remove = useSave({ save: () => api.delete(`/categories/${category.id}`), onDone: () => { toast('Category deleted'); onClose() } })
  return (
    <>
      <Sheet title={category ? 'Edit category' : `Add ${kind} category`} onClose={onClose} onSubmit={form.submit} dirty={form.dirty} initialFocus="[name=name]" footer={<>{category && <Button look="danger" icon={Trash2} onClick={() => setConfirming(true)}>Delete</Button>}<Button type="submit" className="flex-1" pending={form.pending}>Save category</Button></>}>
        <div className="space-y-5"><FormError form={form} /><TextField form={form} name="name" label="Category name" />
          <Choices legend="Icon" name="icon-choice" value={icon} onChange={v => form.setValue('icon', v, { shouldDirty: true })} options={Object.keys(ICONS).map(value => ({ value, label: <span className="sr-only">{iconName(value)}</span>, icon: <CategoryIcon name={value} /> }))} /></div>
      </Sheet>
      {confirming && <ConfirmDialog title={`Delete ${category.name}?`} onClose={() => { setConfirming(false); remove.reset() }} onConfirm={() => remove.mutate()} pending={remove.isPending} error={remove.error}>Only unused categories can be deleted. Archive one that has history.</ConfirmDialog>}
    </>
  )
}
function Categories() {
  const query = useCategories()
  const toast = useToast()
  const [sheet, setSheet] = useState(null)
  const archive = useSave({ save: c => api.patch(`/categories/${c.id}`, { archived: !c.archived }), onDone: c => toast(c.archived ? 'Category archived' : 'Category restored') })
  const list = (all, kind, title) => (
    <div className="min-w-0"><div className="flex items-center justify-between border-b pt-4 pb-1.5"><h3 className="font-semibold">{title}</h3><Button look="quiet" size="sm" icon={Plus} aria-label={`Add ${kind} category`} onClick={() => setSheet({ kind })}>Add</Button></div>
      <ul className="divide-y">{all.filter(c => c.kind === kind).map(c => (
        <li key={c.id} className={`flex min-h-12 items-center gap-3 ${c.archived ? 'text-muted' : ''}`}><CategoryIcon name={c.icon} className="size-[18px] text-brand" /><span className="min-w-0 flex-1 truncate font-medium">{c.name}{c.archived && ' (archived)'}</span>
          <IconButton label={`Edit ${c.name}`} icon={Pencil} onClick={() => setSheet({ category: c, kind })} /><IconButton label={c.archived ? `Restore ${c.name}` : `Archive ${c.name}`} icon={c.archived ? ArchiveRestore : Archive} disabled={archive.isPending} onClick={() => archive.mutate(c)} /></li>
      ))}</ul></div>
  )
  return (
    <Section title="Categories"><ErrorText>{archive.error?.message}</ErrorText>
      <Loaded query={query}>{all => <div className="grid gap-x-12 gap-y-6 lg:grid-cols-2">{list(all, 'expense', 'Expenses')}{list(all, 'income', 'Income')}</div>}</Loaded>
      {sheet && <CategoryForm {...sheet} onClose={() => setSheet(null)} />}
    </Section>
  )
}
export function SettingsPage() {
  const { user, setUser, setPreference } = useSession()
  const toast = useToast()
  const known = hasName(user) ? user.name : ''
  const form = useApiForm({
    schema: z.object({ name: name(80), paydayDay: z.number().nullable() }), defaultValues: { name: known, paydayDay: user.paydayDay ?? '' },
    save: input => api.patch('/me', input), onDone: next => { setUser(next); form.reset({ name: next.name, paydayDay: next.paydayDay ?? '' }); toast('Settings saved') }
  })
  // This page can stay open behind others while the name is added elsewhere.
  const { reset, dirty } = form
  useEffect(() => { if (!dirty) reset({ name: known, paydayDay: user.paydayDay ?? '' }) }, [known]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Page title="Settings" line="Payday, display and categories">
      <div className="space-y-12">
        <Section title="You and your payday">
          <form noValidate onSubmit={form.submit} className="grid max-w-2xl gap-5 pt-5 sm:grid-cols-2">
            <div className="empty:hidden sm:col-span-2"><FormError form={form} /></div>
            <TextField form={form} name="name" label="Name" autoComplete="name" hint={user.email} />
            <SelectField form={form} name="paydayDay" number label="Payday" options={[...DAYS, { value: '', label: 'No fixed payday' }]} hint="In shorter months this moves to the last day." />
            <Button type="submit" className="justify-self-start" pending={form.pending} disabled={!form.dirty}>Save</Button>
          </form>
        </Section>
        <Section title="Display">
          <div className="max-w-2xl divide-y">
            <div className="grid items-center gap-3 py-5 sm:grid-cols-2"><p className="font-semibold">Theme</p><Segmented legend="Theme" name="theme" value={user.theme} onChange={theme => setPreference({ theme })} options={[{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} /></div>
            <label className="flex cursor-pointer items-center justify-between gap-6 py-5"><span><span className="block font-semibold">Larger amounts</span><span className="block text-sm text-muted">Makes rupee figures bigger. Other text stays the same.</span></span><input type="checkbox" className="size-5 shrink-0 accent-brand" checked={user.largeAmounts} onChange={e => setPreference({ largeAmounts: e.target.checked })} /></label>
            <label className="flex cursor-pointer items-center justify-between gap-6 py-5"><span><span className="block font-semibold">Hide amounts</span><span className="block text-sm text-muted">Masks figures on screen. Forms and exports still show them.</span></span><input type="checkbox" className="size-5 shrink-0 accent-brand" checked={user.hideAmounts} onChange={e => setPreference({ hideAmounts: e.target.checked })} /></label>
            <p className="py-5 text-sm text-muted">Amounts are in Indian rupees. Dates follow {user.timezone.replace('_', ' ')} time.</p>
          </div>
        </Section>
        <Categories />
        <SettingsExtra />
      </div>
    </Page>
  )
}
