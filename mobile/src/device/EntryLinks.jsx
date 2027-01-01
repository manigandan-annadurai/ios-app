import { App as Device } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { useEffect } from 'react'
import { useEntry } from '@app/features/transactions/EntryProvider.jsx'
import { readEntryLink } from '../entryLink.js'
import { isPaying } from '../pay/kept.js'

// The browser preview has no app links, so it takes one from the address: /?link=ledgerly://add
const previewLink = Capacitor.isNativePlatform() ? null : new URLSearchParams(location.search).get('link')

// iOS holds a link that starts the app until this listens, so it also works before the first screen is ready.
export function EntryLinks() {
  const openEntry = useEntry()
  useEffect(() => {
    // After Scan & Pay the app asks about that payment, so a shortcut that runs when Google Pay closes must not add it twice.
    const open = async link => { const preset = readEntryLink(link); if (preset && !await isPaying()) openEntry({ preset, keepOpen: true }) }
    if (previewLink) open(previewLink)
    const listener = Device.addListener('appUrlOpen', e => open(e.url))
    return () => { listener.then(l => l.remove()) }
  }, [openEntry])
  return null
}
