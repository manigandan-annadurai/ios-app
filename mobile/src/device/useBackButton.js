import { App as Device } from '@capacitor/app'
import { useEffect } from 'react'
import { useNavigate } from 'react-router'
import { isAndroid } from './phone.js'

// Android's back button. An open sheet closes first (Ionic gives those 100) and an inner page goes back (0).
// This sits between them for the main tabs: any other tab returns to Overview, and Overview leaves the app.
export function useBackButton(back, priority = 1) {
  useEffect(() => {
    if (!isAndroid) return
    const listen = e => e.detail.register(priority, next => { if (!back()) next() })
    document.addEventListener('ionBackButton', listen)
    return () => document.removeEventListener('ionBackButton', listen)
  }, [back, priority])
}
export const leave = () => { Device.minimizeApp(); return true }
export function LeaveOnBack() { useBackButton(leave); return null }
export function TabsBack() {
  const navigate = useNavigate()
  useBackButton(() => {
    if (location.pathname === '/overview') return leave()
    if (!['/transactions', '/bills', '/more'].includes(location.pathname)) return false
    navigate('/overview', { replace: true })
    return true
  })
  return null
}
