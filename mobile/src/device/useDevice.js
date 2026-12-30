import { App as Device } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { useApi } from '@app/lib/queries.js'
import { useSession } from '@app/lib/session.jsx'
import { Ledgerly } from './bridge.js'
import { isAndroid } from './phone.js'
import { planReminders, readPreferences, widgetFigures } from './plan.js'

const native = Capacitor.isNativePlatform()
const KEY = ['device']
const readPayment = text => { try { return JSON.parse(text) } catch { return null } }
const load = async () => { const { preferences, payment, ...state } = await Ledgerly.getState(); return { ...state, preferences: readPreferences(preferences), payment: readPayment(payment) } }
export const isPaying = async () => Boolean((await load()).payment)
export const useDevice = () => useQuery({ queryKey: KEY, queryFn: load }).data

export function useSavedDevice() {
  const client = useQueryClient()
  return () => client.getQueryData(KEY)
}

export function useSetLock() {
  const client = useQueryClient()
  return useMutation({ mutationFn: on => Ledgerly.setLock({ on }), onSuccess: ({ lockOn }) => client.setQueryData(KEY, old => ({ ...old, lockOn })) })
}
// Asks for permission the first time a reminder is switched on.
export function useSetPreferences() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async change => {
      const preferences = { ...client.getQueryData(KEY).preferences, ...change }
      const allowed = !native || !['bills', 'weekly', 'monthly', 'backup'].some(k => change[k]) || (await LocalNotifications.requestPermissions()).display === 'granted'
      // The backup reminder also shows on Overview, so it works without notifications.
      if (!allowed && !change.backup) throw new Error(`Notifications are off for MG Wallet. Turn them on in ${isAndroid ? "your phone's Settings app, under Apps, MG Wallet" : 'the iPhone Settings app, under Notifications'}.`)
      await Ledgerly.setPreferences({ value: JSON.stringify(preferences) })
      return preferences
    },
    onSuccess: preferences => client.setQueryData(KEY, old => ({ ...old, preferences }))
  })
}
export async function resetDevice() {
  if (native) await LocalNotifications.cancelAll()
  await Ledgerly.reset()
}

// One at a time, so an older plan can never land after a newer one. The widget has its own line, so it never waits for iOS to answer about notifications.
const line = () => { let working = Promise.resolve(); return work => { working = working.then(work).catch(err => console.error('Device update failed', err?.message)) } }
const [planned, shownOnWidget] = [line(), line()]
// Android would otherwise open its settings to ask for exact alarms. A few minutes either way is fine for a reminder.
const ANDROID = { isExactNotification: false, channelId: 'reminders' }
async function schedule(reminders) {
  if (!native) return
  await LocalNotifications.cancelAll()
  if (!reminders.length || (await LocalNotifications.checkPermissions()).display !== 'granted') return
  if (isAndroid) await LocalNotifications.createChannel({ id: 'reminders', name: 'Reminders', importance: 3 })
  await LocalNotifications.schedule({ notifications: reminders.map(({ id, title, body, at, path }) => ({ id, title, body, schedule: { at, allowWhileIdle: true }, extra: { path }, ...(isAndroid && ANDROID) })) })
}

// Keeps reminders and the widget in step with the records. Every saved change reloads these queries.
export function DeviceSync() {
  const { user } = useSession()
  const client = useQueryClient()
  const navigate = useNavigate()
  const preferences = useDevice()?.preferences
  const bills = useApi('/bills').data
  const position = useApi('/overview').data?.position
  useEffect(() => {
    if (!preferences || !bills) return
    planned(() => schedule(planReminders({ preferences, obligations: bills.obligations, today: bills.today, now: new Date(), hideAmounts: user.hideAmounts, since: user.since })))
  }, [preferences, bills, user.hideAmounts, user.since])
  useEffect(() => { if (position) shownOnWidget(() => Ledgerly.updateWidget(widgetFigures({ position, hideAmounts: user.hideAmounts }))) }, [position, user.hideAmounts])
  useEffect(() => {
    // The day may have changed while the app was away.
    const back = Device.addListener('appStateChange', ({ isActive }) => { if (isActive) client.invalidateQueries({ predicate: q => q.queryKey[0] !== 'session' }) })
    const tapped = native && LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => { const path = notification.extra?.path; if (['/bills', '/overview', '/summary', '/settings'].includes(path)) navigate(path) })
    return () => { for (const l of [back, tapped]) if (l) l.then(x => x.remove()) }
  }, [client, navigate])
  return null
}
