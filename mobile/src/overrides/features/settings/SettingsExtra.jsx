import { useMutation } from '@tanstack/react-query'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@app/components/Button.jsx'
import { Section } from '@app/components/Page.jsx'
import { ConfirmDialog } from '@app/components/Sheet.jsx'
import { api, eraseDevice } from '@app/lib/api.js'
import { useSession } from '@app/lib/session.jsx'
import { BackupSection } from '../../../device/Backup.jsx'
import { Lock, Reminders } from '../../../device/DeviceSettings.jsx'
import { isAndroid } from '../../../device/phone.js'
import { resetDevice, useDevice } from '../../../device/useDevice.js'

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
