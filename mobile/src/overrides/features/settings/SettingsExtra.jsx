import { useMutation } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@app/components/Button.jsx'
import { ErrorText, Segmented } from '@app/components/Field.jsx'
import { Section } from '@app/components/Page.jsx'
import { ConfirmDialog } from '@app/components/Sheet.jsx'
import { api, eraseDevice } from '@app/lib/api.js'
import { useSession } from '@app/lib/session.jsx'
import { BackupSection } from '../../../device/Backup.jsx'
import { isAndroid, phone } from '../../../device/phone.js'
import { MEALS } from '../../../device/plan.js'
import { resetDevice, useDevice, useSavedDevice, useSetLock, useSetPreferences } from '../../../device/useDevice.js'

// Moves at once, then settles on what was really saved. read picks this switch's value out of the device settings.
function Switch({ label, note, read, disabled, save }) {
  const device = useDevice()
  const latest = useSavedDevice()
  const saved = read(device)
  const [on, setOn] = useState(saved)
  useEffect(() => setOn(saved), [saved])
  const change = next => { setOn(next); save(next, { onSettled: () => setOn(read(latest())) }) }
  return (
    <label className="flex cursor-pointer items-center justify-between gap-6 py-5"><span><span className="block font-semibold">{label}</span><span className="block text-sm text-muted">{note}</span></span><input type="checkbox" className="size-5 shrink-0 accent-brand" checked={on} disabled={disabled} onChange={e => change(e.target.checked)} /></label>
  )
}
function Lock({ device }) {
  const lock = useSetLock()
  const method = device.lockMethod
  return (
    <Section title="App lock">
      <Switch label={method && method !== 'passcode' ? `Lock with ${method}` : isAndroid ? 'Lock with your screen lock' : 'Lock with your passcode'} read={d => d.lockOn} disabled={lock.isPending || (!method && !device.lockOn)} save={lock.mutate}
        note={method ? `Asks each time you open or come back to the app.${method === 'passcode' ? '' : isAndroid ? ' Your PIN, pattern or password works too.' : ' Your iPhone passcode works too.'}` : `Set a ${isAndroid ? 'screen lock' : 'passcode'} on this ${phone} first.`} />
      <ErrorText>{lock.error?.message}</ErrorText>
    </Section>
  )
}
function Meals({ preferences, change }) {
  const [off, setOff] = useState(preferences.mealsOff)
  const turn = (meal, on) => { const next = on ? off.filter(m => m !== meal) : [...off, meal]; setOff(next); change({ mealsOff: next }) }
  return (
    <ul aria-label="Meals" className="divide-y py-2">{MEALS.map(meal => {
      const on = !off.includes(meal)
      const name = meal[0].toUpperCase() + meal.slice(1)
      return (
        <li key={meal} className="flex items-center gap-4 py-2 pl-4">
          <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3"><input type="checkbox" className="size-5 shrink-0 accent-brand" checked={on} onChange={e => turn(meal, e.target.checked)} />{name}</label>
          <input type="time" required aria-label={`${name} time`} className="control w-32!" disabled={!on} defaultValue={preferences[meal]} onChange={e => e.target.value && change({ [meal]: e.target.value })} />
        </li>
      )
    })}</ul>
  )
}
function Reminders({ device }) {
  const save = useSetPreferences()
  const { bills, daysBefore, meals } = device.preferences
  return (
    <Section title="Reminders">
      <div className="divide-y">
        <Switch label="Bills and card payments" note="At 9 am before each due date, and again on the day if it is still unpaid." read={d => d.preferences.bills} disabled={save.isPending} save={(v, done) => save.mutate({ bills: v }, done)} />
        {bills && <div className="grid items-center gap-3 py-5 sm:grid-cols-2"><p className="font-semibold">Remind me</p><Segmented legend="Remind me" name="days-before" value={String(daysBefore)} onChange={v => save.mutate({ daysBefore: Number(v) })} options={[['1', '1 day before'], ['2', '2 days'], ['3', '3 days']].map(([value, label]) => ({ value, label }))} /></div>}
        <Switch label="Meal payments" note="Asks at the times you choose if you have not added that meal. You can add it or skip it." read={d => d.preferences.meals} disabled={save.isPending} save={(v, done) => save.mutate({ meals: v }, done)} />
        {meals && <Meals preferences={device.preferences} change={save.mutate} />}
        <Switch label="Weekly summary" note="Monday at 9 am. Your week is on the Overview page." read={d => d.preferences.weekly} disabled={save.isPending} save={(v, done) => save.mutate({ weekly: v }, done)} />
        <Switch label="Monthly summary" note="On the 1st at 9 am, for the month that just ended." read={d => d.preferences.monthly} disabled={save.isPending} save={(v, done) => save.mutate({ monthly: v }, done)} />
        <Switch label="Backup reminder" note="When you have not saved a backup for 30 days. It also shows on Overview." read={d => d.preferences.backup} disabled={save.isPending} save={(v, done) => save.mutate({ backup: v }, done)} />
      </div>
      <ErrorText>{save.error?.message}</ErrorText>
    </Section>
  )
}
export function SettingsExtra() {
  const { enter } = useSession()
  const device = useDevice()
  const [confirming, setConfirming] = useState(false)
  const erase = useMutation({ mutationFn: async () => { await eraseDevice(); await resetDevice(); return api.get('/auth/session') }, onSuccess: enter })
  return (
    <>
      {device && <><Lock device={device} /><Reminders device={device} /><BackupSection last={device.preferences.lastBackup} /></>}
      <Section title="Data on this phone">
        <p className="max-w-[60ch] py-4 text-muted">Everything you enter is stored on this phone{isAndroid ? '. It is not in your Google backup' : ', and in your iPhone backups if you make them'}. The app never sends it to a server. Deleting the app deletes it too, so save a backup first.</p>
        <Button look="danger" icon={Trash2} onClick={() => setConfirming(true)}>Erase all data</Button>
        {confirming && <ConfirmDialog title="Erase all data?" action="Erase" onClose={() => { setConfirming(false); erase.reset() }} onConfirm={() => erase.mutate()} pending={erase.isPending} error={erase.error}>Every account, transaction, bill and goal on this phone will be removed. This cannot be undone without a backup.</ConfirmDialog>}
      </Section>
    </>
  )
}
