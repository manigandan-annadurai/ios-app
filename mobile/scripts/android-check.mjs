// Runs the Android app on a simulated phone with made-up records. Only the GitHub build uses it: node android-check.mjs debug.apk release.apk folder
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { MIGRATIONS } from '../src/local/schema.js'

const [debugApk, releaseApk, out] = process.argv.slice(2)
const APP = 'com.example.ledgerly'
const DB = 'databases/ledgerSQLite.db'
mkdirSync(out, { recursive: true })
const adb = (args, options = {}) => execFileSync('adb', args, { maxBuffer: 1 << 28, timeout: 120_000, ...options })
const shell = command => adb(['shell', command]).toString().trim()
const wait = ms => new Promise(done => setTimeout(done, ms))
const picture = name => writeFileSync(`${out}/${name}.png`, adb(['exec-out', 'screencap', '-p']))
const start = (extras = '') => shell(`am start -W -n ${APP}/.MainActivity ${extras}`)
const stop = () => shell(`am force-stop ${APP}`)
const inFront = () => shell('dumpsys activity activities | grep -E "ResumedActivity"')
const log = () => adb(['logcat', '-d', '-v', 'brief']).toString()
async function until(what, test, seconds = 60) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await wait(1000)) { try { const found = await test(); if (found) return found } catch { /* not yet */ } }
  throw new Error(`Waited too long for: ${what}`)
}
const problems = []
async function step(name, work) {
  try { console.log(`ok    ${name}`, await work() ?? '') } catch (err) {
    problems.push(name)
    console.log(`FAIL  ${name}: ${err.message}`)
    try { picture(`failed-${problems.length}`) } catch { /* no picture */ }
  }
}
// Reads the phone's database with the sqlite3 of this computer.
function query(sql) {
  for (const end of ['', '-wal', '-shm']) {
    let data = ''
    try { data = adb(['exec-out', 'run-as', APP, 'cat', DB + end], { stdio: ['ignore', 'pipe', 'ignore'] }) } catch { /* not there */ }
    writeFileSync(`${out}/copy.db${end}`, data.includes('No such file') ? '' : data)
  }
  return execFileSync('sqlite3', [`${out}/copy.db`, sql]).toString().trim()
}
const kept = name => shell(`run-as ${APP} cat ${name}`)
// Finds something on the screen by its text or description, as TalkBack would, and taps it.
async function tap(pattern) {
  const at = await until(`${pattern} on the screen`, () => {
    shell('uiautomator dump /sdcard/view.xml')
    const node = shell('cat /sdcard/view.xml').match(/<node [^>]*>/g).find(n => pattern.test(/ text="([^"]*)"/.exec(n)?.[1]) || pattern.test(/content-desc="([^"]*)"/.exec(n)?.[1]))
    return node && /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(node).slice(1).map(Number)
  }, 40)
  shell(`input tap ${(at[0] + at[2]) >> 1} ${(at[1] + at[3]) >> 1}`)
}
const back = () => shell('input keyevent KEYCODE_BACK')
// Talks to the page inside the running app. Every call opens a new connection, so nothing waits for an app that was stopped.
async function inPage(work, ...args) {
  const pid = await until('the app', () => shell(`pidof ${APP}`), 30)
  adb(['forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`])
  const pages = await until('the page', async () => { const all = await (await fetch('http://127.0.0.1:9222/json', { signal: AbortSignal.timeout(5000) })).json(); const found = all.filter(p => p.type === 'page'); return found.length && found }, 30)
  const socket = new WebSocket(pages[0].webSocketDebuggerUrl)
  try {
    return await new Promise((done, fail) => {
      setTimeout(() => fail(new Error('The page did not answer')), 20_000).unref()
      socket.onerror = () => fail(new Error('The page could not be reached'))
      socket.onopen = () => socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: `(${work})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true } }))
      socket.onmessage = e => { const { id, result, error } = JSON.parse(e.data); if (id === 1) result?.exceptionDetails || error ? fail(new Error(result?.exceptionDetails?.exception?.description ?? error.message)) : done(result.result.value) }
    })
  } finally { socket.close() }
}
const press = (selector, name) => until(`${name} to press`, () => inPage((selector, name) => {
  const shown = [...document.querySelectorAll(selector)].filter(e => e.checkVisibility({ visibilityProperty: true }) && !e.closest('[inert], .ion-page-hidden'))
  const found = shown.find(e => (e.getAttribute('aria-label') ?? e.textContent).trim().startsWith(name))
  found?.click()
  return Boolean(found)
}, selector, name), 30)
const count = selector => inPage(s => document.querySelectorAll(s).length, selector)
const path = () => inPage(() => location.pathname)

adb(['install', '-r', '-t', debugApk])
console.log('Web view:', shell('dumpsys webviewupdate | grep -m1 "Current WebView"'))
await step('first start creates the default categories', async () => {
  start()
  const found = await until('categories', () => Number(query('SELECT COUNT(*) FROM categories')))
  await until('the welcome screens', () => inPage(() => document.querySelector('.w-scene[data-on=true]') !== null))
  await wait(4000); picture('first-start')
  await press('button', 'Continue'); await wait(3500); picture('welcome-2')
  await press('button', 'Continue'); await wait(3500); picture('welcome-3'); back(); await wait(1500)
  if (!inFront().includes(APP)) throw new Error('Back left the app instead of showing the page before')
  return found
})
await step('records from the first database version are updated', async () => {
  stop()
  const file = `${out}/old.db`
  execFileSync('sqlite3', [file], { input: `${MIGRATIONS[0]};
    PRAGMA user_version = 1;
    INSERT INTO profile (id, name, timezone, currency, onboardedAt, paydayDay) VALUES (1, 'Me', 'Asia/Kolkata', 'INR', '2026-01-01', 1);
    INSERT INTO accounts (id, name, type, openingPaise, createdAt) VALUES ('aaaaaaaaaaaaaaaaaaaaaaaa', 'Test bank', 'savings', 5000000, '2026-01-01');
    INSERT INTO categories (id, kind, name, nameKey, icon) VALUES ('bbbbbbbbbbbbbbbbbbbbbbbb', 'expense', 'Dining', 'dining', 'utensils');
    INSERT INTO transactions (id, type, amountPaise, occurredAt, localDate, accountId, categoryId, merchant, method, createdAt) VALUES ('cccccccccccccccccccccccc', 'expense', 12000, '2026-12-01T06:30:00.000Z', '2026-12-01', 'aaaaaaaaaaaaaaaaaaaaaaaa', 'bbbbbbbbbbbbbbbbbbbbbbbb', 'Old lunch', 'upi', '2026-12-01');` })
  adb(['push', file, '/data/local/tmp/old.db'])
  shell('chmod 644 /data/local/tmp/old.db')
  shell(`run-as ${APP} rm -f ${DB}-wal ${DB}-shm; run-as ${APP} cp /data/local/tmp/old.db ${DB}`)
  shell(`pm grant ${APP} android.permission.POST_NOTIFICATIONS`)
  start()
  const row = await until('the update', () => { const r = query("SELECT (SELECT user_version FROM pragma_user_version) || ' ' || merchant || ' ' || amountPaise || ' ' || shares FROM transactions"); return r === `${MIGRATIONS.length} Old lunch 12000 []` && r })
  await wait(6000); picture('overview')
  return row
})
await step('a reminder waits without asking for exact alarms', async () => {
  const found = await until('an alarm', () => shell('dumpsys alarm').includes('TimedNotificationPublisher') && 'planned')
  if (!inFront().includes(APP)) throw new Error('Another screen opened over the app')
  return found
})
await step('a meal reminder can be skipped without opening the app, and added', async () => {
  await inPage(() => window.Capacitor.Plugins.Ledgerly.setPreferences({ value: '{"meals":true}' }))
  stop(); start(); await wait(8000)
  await until('the planned meals', () => inPage(async () => (await window.Capacitor.Plugins.LocalNotifications.getPending()).notifications.filter(n => n.extra?.meal).length > 17))
  const remind = () => inPage(() => window.Capacitor.Plugins.LocalNotifications.schedule({ notifications: [{ id: 7, title: 'Add your lunch payment?', body: 'Test', channelId: 'reminders', isExactNotification: false, actionTypeId: 'meal', extra: { path: '/overview', meal: 'lunch', date: '2026-12-01' } }] }))
  const shown = () => shell('dumpsys notification --noredact').includes('Add your lunch payment?')
  const answer = async button => { shell('cmd statusbar expand-notifications'); await wait(2500); if (button.test('Skip')) picture('meal'); await tap(button); await wait(3500); shell('cmd statusbar collapse'); await wait(1000) }
  await remind(); shell('input keyevent KEYCODE_HOME'); await wait(1500)
  await answer(/^skip$/i)
  if (inFront().includes(APP)) throw new Error('Skip opened the app')
  // Closed, as after a restart of the phone. It closes without loading.
  const loads = () => log().split('Starting BridgeActivity').length
  stop(); const before = loads(); shell(`am start -n ${APP}/.MainActivity --es LocalNotificationUserAction skip --ei LocalNotificationId 7`); await wait(4000)
  await until('the closed app to close again after Skip', () => !inFront().includes(APP), 10)
  if (loads() !== before) throw new Error('Skip loaded the closed app')
  start(); await wait(8000); await remind()
  await answer(/^skip$/i)
  if (!inFront().includes(APP)) throw new Error('Skip closed the app while it was in use')
  if (await count('ion-modal')) throw new Error('Skip opened the form')
  if (shown()) throw new Error('Skip left the reminder')
  await remind(); shell('input keyevent KEYCODE_HOME'); await wait(1500)
  await answer(/^add$/i)
  await until('the form', async () => await inPage(() => document.querySelector('ion-modal [name=note]')?.value) === 'Lunch', 30)
  picture('meal-add')
  await inPage(() => window.Capacitor.Plugins.Ledgerly.setPreferences({ value: '{}' }))
  stop(); start(); await wait(6000)
})
await step('the widget has its figures and can be drawn', async () => {
  const figures = await until('figures', () => /name="widget">([^<]+)/.exec(kept('shared_prefs/ledgerly.xml'))?.[1])
  stop(); start('--ez showWidget true'); await wait(5000); picture('widget')
  if (!log().includes('ledgerly:widget')) throw new Error('It was not drawn')
  return figures.replaceAll('&quot;', '"')
})
await step('back closes a sheet, returns to Overview, then leaves', async () => {
  stop(); start()
  await press('button', 'Add transaction')
  await until('the sheet', () => count('ion-modal.show-modal'))
  await wait(1200); picture('add')
  back()
  await until('the sheet to close', async () => await count('ion-modal') === 0, 15)
  await press('ion-tab-button', 'Bills')
  await until('Bills', async () => await path() === '/bills', 15)
  await wait(1000); back()
  await until('Overview', async () => await path() === '/overview', 15)
  await wait(1000); back()
  await until('the app to leave', () => !inFront().includes(APP), 10)
})
await step('the strip behind the clock has the colour of the page, and never blinks', async () => {
  start()
  // The raw picture starts with its width, height and format, then four bytes for each point.
  const strip = () => { const p = adb(['exec-out', 'screencap']); const at = p.length - p.readUInt32LE(0) * p.readUInt32LE(4) * 4 + (p.readUInt32LE(0) * 4 + p.readUInt32LE(0) / 2) * 4; return [...p.subarray(at, at + 3)].join() }
  await until('Overview', async () => await path() === '/overview' && strip() !== '16,72,61', 20)
  const seen = {}
  let before = strip()
  for (const name of ['Transactions', 'Bills', 'More', 'Overview']) {
    await press('ion-tab-button', name)
    // Watches for 1.5 seconds, and longer while a slow computer has not drawn the page yet.
    const colours = []; for (const from = Date.now(); Date.now() < from + 1500 || (colours.at(-1) === before && Date.now() < from + 10_000);) colours.push(strip())
    before = colours.at(-1)
    seen[name] = colours.at(-1)
    if (colours.includes('16,72,61')) throw new Error(`${name} turned green: ${colours.join(' ')}`)
  }
  if (new Set(Object.values(seen)).size !== 4) throw new Error(`Pages share a colour: ${JSON.stringify(seen)}`)
  shell('cmd uimode night yes'); await wait(2500); const dark = strip(); picture('dark')
  shell('cmd uimode night no'); await wait(2500); const light = strip()
  if (light !== seen.Overview || dark === '16,72,61') throw new Error(`After the phone changed its theme: ${dark}, then ${light}`)
  return JSON.stringify({ ...seen, dark })
})
await step('a backup is saved to a chosen place', async () => {
  start()
  await press('ion-tab-button', 'More')
  await press('a', 'Settings')
  await wait(1500); picture('settings')
  await press('button', 'Save a backup')
  // The app has a Save button of its own, so the phone's screen for choosing a place has to be in front first.
  await until('the screen for choosing a place', () => /documentsui/.test(inFront()), 30)
  await wait(2500); picture('save-place')
  await tap(/^save$/i)
  await wait(3000); picture('saved')
  console.log('After saving:', inFront(), '|', shell('ls -la /sdcard/Download /sdcard/Documents 2>&1; true').replaceAll('\n', ' / '), '|', await inPage(() => [...document.querySelectorAll('[role=alert], [role=status]')].map(e => e.textContent).join(' ')))
  const file = await until('the file', () => shell('find /sdcard/ -name "*.json" -not -path "*/Android/*" 2>/dev/null; true').split('\n').find(f => f.endsWith('.json')), 20)
  await until('the date of the last backup', () => inPage(() => document.body.textContent.includes('Last backup:')), 15)
  const text = shell(`cat "${file}"`)
  if (!text.includes('Old lunch')) throw new Error('The saved file is not the backup')
  JSON.parse(text)
  return file
})
await step('without Google Pay nothing is kept waiting', async () => {
  start()
  const said = await inPage(() => window.Capacitor.Plugins.Ledgerly.pay({ query: 'pa=shop@bank&am=1.00&cu=INR', payment: '{"key":"x"}' }).then(() => 'opened', e => e.message))
  if (!said.startsWith('Google Pay did not open')) throw new Error(said)
  const inside = await inPage(() => window.Capacitor.Plugins.Ledgerly.pay({ copy: 'shop@bank', payment: '{"key":"x"}' }).then(() => 'opened', e => e.message))
  if (!inside.startsWith('Google Pay did not open')) throw new Error(inside)
  if (kept('shared_prefs/ledgerly.xml').includes('name="payment"')) throw new Error('The payment was kept')
})
await step('backup and restore through the phone database', async () => {
  stop(); start('--ez checkBackup true')
  const said = await until('the answer', () => kept('cache/backup-check.txt'), 90)
  if (!said.startsWith('ok')) throw new Error(said)
  stop()
  const left = query("SELECT merchant || ' ' || amountPaise || ' ' || (SELECT COUNT(*) FROM goals) || ' ' || (SELECT COUNT(*) FROM receipts) FROM transactions")
  if (left !== 'Old lunch 12000 0 0') throw new Error(`It left: ${left}`)
  return said
})
await step('an add link opens the form, with the app open and closed', async () => {
  for (const state of ['closed', 'open']) {
    stop()
    if (state === 'open') { start(); await wait(6000) }
    shell(`am start -W -a android.intent.action.VIEW -d 'ledgerly://add?amount=349&note=Lunch'`)
    await until(`the form with the app ${state}`, async () => await inPage(() => document.querySelector('ion-modal [name=amountPaise]')?.value) === '349', 30)
    if (state === 'closed') { await wait(1500); picture('link') }
  }
})
await step('the scanner opens', async () => {
  shell(`pm grant ${APP} android.permission.CAMERA`)
  stop(); start('--ez showScanner true'); await wait(9000); picture('scanner')
  return 'see the picture'
})
await step('the lock asks at the start and on return, and the opening plays after it', async () => {
  stop(); shell('locksettings set-pin 1234')
  writeFileSync(`${out}/log-start.txt`, log())
  adb(['logcat', '-c'])
  const said = text => log().split(text).length - 1
  const unlock = async (name, times) => {
    await until('the question', () => said(': asking') >= times, 30)
    await wait(2500); picture(name)
    shell('input text 1234'); shell('input keyevent 66')
    await until('the answer', () => said('answered true') >= times, 20)
  }
  const film = spawn('adb', ['shell', 'screenrecord', '--time-limit', '25', '--size', '540x1200', '/sdcard/start-locked.mp4'])
  await wait(1500)
  start('--ez appLock true')
  await unlock('lock-start', 1)
  await wait(5000); picture('lock-opened')
  shell('pkill -2 screenrecord; true'); await wait(2500); film.kill()
  adb(['pull', '/sdcard/start-locked.mp4', `${out}/start-locked.mp4`])
  shell('input keyevent KEYCODE_HOME'); await wait(2500)
  start(); await unlock('lock-return', 2)
  await wait(2000)
  shell('locksettings clear --old 1234')
})
await step('the released app installs, starts and keeps running', async () => {
  writeFileSync(`${out}/log-debug.txt`, log())
  adb(['uninstall', APP]); adb(['logcat', '-c']); adb(['install', releaseApk])
  start('--ez showWidget true'); await wait(8000)
  await tap(/^skip$/i); await wait(2500); picture('release')
  await tap(/^continue$/i); await wait(1500); picture('release-answer') // it asks for the name, so the page works
  if (!shell(`pidof ${APP}`)) throw new Error('It stopped')
  if (log().includes('ledgerly:widget')) throw new Error('A released app must ignore the test switches')
  return shell(`dumpsys package ${APP} | grep -E "versionName|versionCode"`).replace(/\s+/g, ' ')
})
writeFileSync(`${out}/log.txt`, log())
console.log(problems.length ? `\nFailed: ${problems.join('; ')}` : '\nEverything passed')
process.exit(problems.length ? 1 : 0)
