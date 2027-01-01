import { App as Device } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { brand } from '@app/config/brand.js'
import { useEntry } from '@app/features/transactions/EntryProvider.jsx'
import { api } from '@app/lib/api.js'
import { useApi, useCategories } from '@app/lib/queries.js'
import { useSession } from '@app/lib/session.jsx'
import { Ledgerly } from './bridge.js'
import { isAndroid } from './phone.js'
import { isDining, mealId, mealPreset, mealsAdded, planReminders, readPreferences, widgetFigures } from './plan.js'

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
      const allowed = !native || !['bills', 'meals', 'weekly', 'monthly', 'backup'].some(k => change[k]) || (await LocalNotifications.requestPermissions()).display === 'granted'
      // The backup reminder also shows on Overview, so it works without notifications.
      if (!allowed && !change.backup) throw new Error(`Notifications are off for ${brand.name}. Turn them on in ${isAndroid ? `your phone's Settings app, under Apps, ${brand.name}` : 'the iPhone Settings app, under Notifications'}.`)
      await Ledgerly.setPreferences({ value: JSON.stringify(preferences) })
      return preferences
    },
    onSuccess: preferences => client.setQueryData(KEY, old => ({ ...old, preferences }))
  })
}

// One at a time, so an older plan can never land after a newer one. The widget has its own line, so it never waits for iOS to answer about notifications.
const line = () => { let working = Promise.resolve(); return work => { const done = working.then(work); working = done.catch(err => console.error('Device update failed', err?.message)); return done } }
const [planned, shownOnWidget] = [line(), line()]
// Forgets the lock, the reminders and the widget. It waits its turn, so an update that is still on its way cannot bring them back.
export const resetDevice = () => Promise.all([
  planned(async () => { if (native) { await LocalNotifications.cancelAll(); await LocalNotifications.removeAllDeliveredNotifications() } }),
  shownOnWidget(() => Ledgerly.reset())
])
// Android would otherwise open its settings to ask for exact alarms. A few minutes either way is fine for a reminder.
const ANDROID = { isExactNotification: false, channelId: 'reminders' }
// Skip does not open the app: iOS only closes the reminder, and MainActivity goes straight back on Android.
const MEAL = { id: 'meal', actions: [{ id: 'add', title: 'Add', foreground: true }, { id: 'skip', title: 'Skip' }] }
async function schedule(reminders, done = []) {
  if (!native) return
  await LocalNotifications.cancelAll()
  if (done.length) await LocalNotifications.removeDeliveredNotificationsById({ ids: done })
  if (!reminders.length || (await LocalNotifications.checkPermissions()).display !== 'granted') return
  if (isAndroid) await LocalNotifications.createChannel({ id: 'reminders', name: 'Reminders', importance: 3 })
  await LocalNotifications.registerActionTypes({ types: [MEAL] })
  await LocalNotifications.schedule({ notifications: reminders.map(({ id, title, body, at, path, meal, date }) => ({ id, title, body, schedule: { at, allowWhileIdle: true }, extra: { path, meal, date }, ...(meal && { actionTypeId: MEAL.id }), ...(isAndroid && ANDROID) })) })
}

// Keeps reminders and the widget in step with the records. Every saved change reloads these queries.
export function DeviceSync() {
  const { user } = useSession()
  const client = useQueryClient()
  const navigate = useNavigate()
  const openEntry = useEntry()
  const preferences = useDevice()?.preferences
  const bills = useApi('/bills').data
  const categories = useCategories().data
  const spent = useApi(`/transactions?types=expense&from=${bills?.today}&to=${bills?.today}&limit=100`, { enabled: Boolean(preferences?.meals && bills) }).data
  const position = useApi('/overview').data?.position
  useEffect(() => {
    if (!preferences || !bills || (preferences.meals && !(spent && categories))) return
    const eating = new Set(categories?.filter(isDining).map(c => c.id))
    const dining = preferences.meals ? spent.items.filter(t => eating.has(t.categoryId)) : []
    const done = [...mealsAdded({ preferences, dining })].map(meal => mealId(bills.today, meal))
    planned(() => schedule(planReminders({ preferences, dining, obligations: bills.obligations, today: bills.today, now: new Date(), hideAmounts: user.hideAmounts, since: brand.backups ? user.since : null }), done)).catch(() => {})
  }, [preferences, bills, spent, categories, user.hideAmounts, user.since])
  useEffect(() => { if (position) shownOnWidget(() => Ledgerly.updateWidget(widgetFigures({ position, hideAmounts: user.hideAmounts }))).catch(() => {}) }, [position, user.hideAmounts])
  useEffect(() => {
    // The day may have changed while the app was away.
    const back = Device.addListener('appStateChange', ({ isActive }) => { if (isActive) client.invalidateQueries({ predicate: q => q.queryKey[0] !== 'session' }) })
    const tapped = native && LocalNotifications.addListener('localNotificationActionPerformed', async ({ actionId, notification }) => {
      if (['skip', 'dismiss'].includes(actionId)) return
      const { path, meal } = notification.extra ?? {}
      if (meal) return openEntry({ preset: mealPreset(notification.extra, await client.fetchQuery({ queryKey: ['categories'], queryFn: () => api.get('/categories') })), keepOpen: true })
      if (['/bills', '/overview', '/summary', '/settings'].includes(path)) navigate(path)
    })
    return () => { for (const l of [back, tapped]) if (l) l.then(x => x.remove()) }
  }, [client, navigate, openEntry])
  return null
}
