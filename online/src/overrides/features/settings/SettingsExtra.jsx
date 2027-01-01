import { useState } from 'react'
import { Button } from '@app/components/Button.jsx'
import { Section } from '@app/components/Page.jsx'
import { useSession } from '@app/lib/session.jsx'
import { Lock, Reminders } from '@mobile/device/DeviceSettings.jsx'
import { useDevice } from '@mobile/device/useDevice.js'
import { DeleteAccount, SignOut } from '../../../account.jsx'
import { native } from '../../../device/native.js'

function OnThisPhone() {
  const device = useDevice()
  return device && <><Lock device={device} /><Reminders device={device} /></>
}
export function SettingsExtra() {
  const { user } = useSession()
  const [deleting, setDeleting] = useState(false)
  return (
    <>
      {native && <OnThisPhone />}
      <Section title="Your account">
        <p className="max-w-[60ch] py-4 text-muted">Signed in as <span className="font-semibold break-words text-ink">{user.email}</span>. Your records are kept online, so every device you sign in on shows the same.{native && ' The app lock and reminders are for this phone only, and signing out turns them off.'}</p>
        <div className="flex flex-wrap gap-3"><SignOut /><SignOut everywhere /></div>
        <div className="mt-6"><Button look="danger" onClick={() => setDeleting(true)}>Delete my account</Button></div>
        {deleting && <DeleteAccount email={user.email} onClose={() => setDeleting(false)} />}
      </Section>
    </>
  )
}
