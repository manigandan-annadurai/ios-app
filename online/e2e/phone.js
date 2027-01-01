// Stands in for the phone around the built pages, so they run as they do inside the app. "kept" is the phone's safe storage, which outlives a restart.
export const newPhone = () => ({ kept: {}, calls: [] })
export async function asPhone(page, phone, name = 'android') {
  await page.exposeFunction('phoneCall', (plugin, method, options) => {
    phone.calls.push({ plugin, method, options })
    if (method === 'getSecret') return { value: phone.kept[options.key] }
    if (method === 'setSecret') phone.kept[options.key] = options.value
    if (method === 'removeSecret') delete phone.kept[options.key]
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
        plugin('Ledgerly', ['getSecret', 'setSecret', 'removeSecret', 'scan', 'pay', 'saveFile', 'ready', 'setBars', 'checkAsked', 'checkAnswer']),
        plugin('App', ['minimizeApp', 'addListener', 'removeListener', 'toggleBackButtonHandler']), plugin('StatusBar', ['setStyle']),
        plugin('Filesystem', ['writeFile', 'appendFile', 'getUri', 'deleteFile']), plugin('Share', ['share', 'canShare'])
      ],
      nativePromise: (plugin, method, options) => window.phoneCall(plugin, method, options ?? {}),
      nativeCallback: () => 'listener'
    }
  }, name)
}
