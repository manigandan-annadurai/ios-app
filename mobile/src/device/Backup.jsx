import { useMutation } from '@tanstack/react-query'
import { addDays } from '@domain/dates.js'
import { ArchiveRestore, Download, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '@app/components/Button.jsx'
import { ErrorText } from '@app/components/Field.jsx'
import { Section } from '@app/components/Page.jsx'
import { ConfirmDialog } from '@app/components/Sheet.jsx'
import { useToast } from '@app/components/Toast.jsx'
import { openBackup, restore, saveBackup } from '@app/lib/api.js'
import { formatFullDate, todayIn } from '@app/lib/dates.js'
import { useSession } from '@app/lib/session.jsx'
import { backupDue } from './plan.js'
import { useDevice, useSetPreferences } from './useDevice.js'

const count = (n, one) => `${n.toLocaleString('en-IN')} ${one}${n === 1 ? '' : 's'}`

// Reads the chosen file first, then says what is in it before anything is replaced.
export function RestoreButton({ look = 'secondary', replaces }) {
  const input = useRef(null)
  const [backup, setBackup] = useState(null)
  const open = useMutation({ mutationFn: openBackup, onSuccess: setBackup })
  // Starting again drops every page that still shows the old records.
  const put = useMutation({ mutationFn: () => restore(backup), onSuccess: () => location.replace('/') })
  const choose = e => { const [file] = e.target.files; e.target.value = ''; if (file) open.mutate(file) }
  const { accounts, transactions, commitments, goals } = backup?.counts ?? {}
  return (
    <>
      <input ref={input} type="file" accept=".json,application/json" className="hidden" aria-label="Backup file" onChange={choose} />
      <Button look={look} icon={Upload} pending={open.isPending} onClick={() => { open.reset(); input.current.click() }}>Restore from a backup</Button>
      <ErrorText>{open.error?.message}</ErrorText>
      {backup && <ConfirmDialog title="Restore this backup?" action="Restore" onClose={() => { setBackup(null); put.reset() }} onConfirm={() => put.mutate()} pending={put.isPending || put.isSuccess} error={put.error}>
        <p>Saved on {formatFullDate(todayIn(backup.data.profile[0].timezone, new Date(backup.savedAt)))}. It has {count(accounts, 'account')}, {count(transactions, 'transaction')}, {count(commitments, 'bill')} and {count(goals, 'goal')}.</p>
        {replaces && <p className="mt-3">It replaces everything in the app now. Anything added since that day will be lost, so save a backup first if you may need it.</p>}
      </ConfirmDialog>}
    </>
  )
}
function useSaveBackup() {
  const { user } = useSession()
  const toast = useToast()
  const { mutate: note } = useSetPreferences()
  return useMutation({ mutationFn: saveBackup, onSuccess: saved => { if (saved) { note({ lastBackup: todayIn(user.timezone) }); toast('Backup saved') } } })
}
// Shown on Overview once a backup is due.
export function BackupNudge() {
  const { user } = useSession()
  const preferences = useDevice()?.preferences
  const { mutate: note } = useSetPreferences()
  const save = useSaveBackup()
  const today = todayIn(user.timezone)
  const due = preferences && backupDue({ preferences, since: user.since })
  if (!due || due > today) return null
  return (
    <section aria-label="Backup reminder" className="reveal mb-6 rounded-card border bg-surface p-4">
      <p className="flex items-center gap-2 font-semibold"><ArchiveRestore className="size-5 text-brand" aria-hidden="true" />Save a backup</p>
      <p className="mt-1 text-sm text-muted">{preferences.lastBackup ? `Your last one was on ${formatFullDate(preferences.lastBackup)}.` : 'You have not saved one yet.'} Your records are only on this phone.</p>
      <div className="mt-3 flex gap-2"><Button size="sm" pending={save.isPending} onClick={() => save.mutate()}>Save now</Button><Button size="sm" look="quiet" onClick={() => note({ backupLater: addDays(today, 7) })}>Remind me in a week</Button></div>
      <ErrorText>{save.error && 'The backup could not be saved. Try again.'}</ErrorText>
    </section>
  )
}
export function BackupSection({ last }) {
  const save = useSaveBackup()
  return (
    <Section title="Backup">
      <p className="max-w-[60ch] pt-4 text-muted">Saves everything in the app as one file. Keep it off this phone, for example in iCloud Drive or Google Drive. It is not locked, so anyone who opens it can read your records.</p>
      <p className="py-4 font-semibold">{last ? `Last backup: ${formatFullDate(last)}` : 'No backup saved yet'}</p>
      <div className="flex flex-wrap gap-3">
        <Button icon={Download} pending={save.isPending} onClick={() => save.mutate()}>Save a backup</Button>
        <RestoreButton replaces />
      </div>
      <ErrorText>{save.error && 'The backup could not be saved. Try again.'}</ErrorText>
    </Section>
  )
}
