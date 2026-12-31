import { Capacitor } from '@capacitor/core'
import { StatusBar, Style } from '@capacitor/status-bar'
import { useEffect } from 'react'
import { hasSky, topColour } from '../scenery/skies.js'
import { Ledgerly } from './bridge.js'
import { isAndroid } from './phone.js'

// Status bar text follows the app's theme, which can differ from the phone's, and a night sky at the top of the page.
export function useBars(opened) {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    if (!opened) return // light text stays while the green splash is up
    const update = async () => {
      const { theme, scene, page, part } = document.documentElement.dataset
      const dark = Boolean(scene) || theme === 'dark'
      const darkTop = dark || (hasSky(page) && part === 'night')
      if (!isAndroid) return StatusBar.setStyle({ style: darkTop ? Style.Dark : Style.Light })
      // Capacitor's own SystemBars paints the strip behind the bars green each time, which would blink on every page.
      const color = scene ? '#10483d' : getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim()
      await Ledgerly.setBars({ dark, darkTop, color, topColor: scene ? color : topColour(page, part, dark) })
    }
    update()
    const observer = new MutationObserver(update)
    observer.observe(document.documentElement, { attributeFilter: ['data-theme', 'data-scene', 'data-page', 'data-part'] })
    return () => observer.disconnect()
  }, [opened])
}
