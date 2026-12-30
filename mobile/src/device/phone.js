import { Capacitor } from '@capacitor/core'

// Which phone this runs on, for the few places where Android and iPhone differ. A browser preview is an iPhone unless the address says /?phone=android.
const previewing = !Capacitor.isNativePlatform() && globalThis.location ? new URLSearchParams(location.search).get('phone') : null
export const isAndroid = (previewing ?? Capacitor.getPlatform()) === 'android'
export const phone = isAndroid ? 'phone' : 'iPhone'
