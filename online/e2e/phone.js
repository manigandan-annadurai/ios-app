// Stands in for the phone around the built pages, so they run as they do inside the app. "kept" is the phone's safe storage, which outlives a restart.
export const newPhone = () => ({ kept: {}, calls: [], device: { lockOn: false, preferences: '{}' } })
export async function asPhone(page, phone, name = 'android') {
  await page.exposeFunction('phoneCall', (plugin, method, options) => {
    phone.calls.push({ plugin, method, options })
    if (method === 'getSecret') return { value: phone.kept[options.key] }
    if (method === 'setSecret') phone.kept[options.key] = options.value
    if (method === 'removeSecret') delete phone.kept[options.key]
    if (method === 'getState') return { lockMethod: 'Face ID', ...phone.device }
    if (method === 'setPreferences') phone.device.preferences = options.value
    if (method === 'setLock') { phone.device.lockOn = options.on; return { lockOn: options.on } }
    if (method === 'reset') phone.device = { lockOn: false, preferences: '{}' }
    if (/Permissions$/.test(method)) return { display: phone.silent ? 'denied' : 'granted' }
    if (method === 'checkAsked') return { part: phone.part ?? '' }
    if (method === 'scan') return phone.code ? { text: phone.code } : { cancelled: true }
    if (method === 'pay' && phone.noGooglePay) throw new Error('Google Pay did not open. Check that it is installed, then try again.')
    if (method === 'saveFile') return { saved: true }
    if (method === 'getUri') return { uri: `file:///cache/${options.path}` }
    return {}
  })
  await page.addInitScript(name => {
    if (name === 'android') window.androidBridge = {}
    else window.webkit = { messageHandlers: { bridge: {} } }
    const plugin = (name, methods) => ({ name, methods: methods.map(name => ({ name, rtype: name === 'addListener' ? 'callback' : 'promise' })) })
    window.Capacitor = {
      PluginHeaders: [
        plugin('Ledgerly', ['getSecret', 'setSecret', 'removeSecret', 'getState', 'setPreferences', 'setLock', 'unlocked', 'updateWidget', 'reset', 'scan', 'pay', 'saveFile', 'ready', 'setBars', 'checkAsked', 'checkAnswer']),
        plugin('App', ['minimizeApp', 'addListener', 'removeListener', 'toggleBackButtonHandler']), plugin('StatusBar', ['setStyle']),
        plugin('Filesystem', ['writeFile', 'appendFile', 'getUri', 'deleteFile']), plugin('Share', ['share', 'canShare']),
        plugin('LocalNotifications', ['cancelAll', 'removeAllDeliveredNotifications', 'removeDeliveredNotificationsById', 'checkPermissions', 'requestPermissions', 'createChannel', 'registerActionTypes', 'schedule', 'addListener', 'removeListener'])
      ],
      nativePromise: (plugin, method, options) => window.phoneCall(plugin, method, options ?? {}),
      nativeCallback: (plugin, method, options, answer) => { (window.phoneTells ??= {})[options?.eventName] = answer; return `listener-${options?.eventName}` }
    }
  }, name)
}
