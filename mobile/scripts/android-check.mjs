// Runs the Android app on a simulated phone with made-up records. Only the GitHub build uses it: node android-check.mjs debug.apk release.apk folder
import { _android } from '@playwright/test'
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
const [device] = await _android.devices()
const openPage = async () => (await device.webView({ pkg: APP }, { timeout: 60_000 })).page()

adb(['install', '-r', '-t', debugApk])
console.log('Web view:', shell('dumpsys webviewupdate | grep -m1 "Current WebView"'))
await step('first start creates the default categories', async () => {
  start()
  const count = await until('categories', () => Number(query('SELECT COUNT(*) FROM categories')))
  await wait(6000); picture('first-start')
  return count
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
await step('the widget has its figures and can be drawn', async () => {
  const figures = await until('figures', () => /name="widget">([^<]+)/.exec(kept('shared_prefs/ledgerly.xml'))?.[1])
  stop(); start('--ez showWidget true'); await wait(5000); picture('widget')
  if (!log().includes('ledgerly:widget')) throw new Error('It was not drawn')
  return figures.replaceAll('&quot;', '"')
})
await step('back closes a sheet, returns to Overview, then leaves', async () => {
  stop(); start()
  const page = await openPage()
  await page.getByRole('button', { name: 'Add transaction' }).last().click({ timeout: 30_000 })
  await until('the sheet', () => page.locator('ion-modal.show-modal').count())
  await wait(1200); picture('add')
  back()
  await until('the sheet to close', async () => await page.locator('ion-modal').count() === 0, 10)
  await page.locator('ion-tab-button', { hasText: 'Bills' }).click()
  await until('Bills', () => page.url().endsWith('/bills'), 10)
  await wait(1000); back()
  await until('Overview', () => page.url().endsWith('/overview'), 10)
  await wait(1000); back()
  await until('the app to leave', () => !inFront().includes(APP), 10)
})
await step('a backup is saved to a chosen place', async () => {
  start()
  const page = await openPage()
  await page.locator('ion-tab-button', { hasText: 'More' }).click()
  await page.getByRole('link', { name: 'Settings' }).click()
  await wait(1500); picture('settings')
  await page.getByRole('button', { name: 'Save a backup' }).click()
  await tap(/^save$/i)
  const file = await until('the file', () => shell('find /sdcard -name "*.json" -not -path "*/Android/*" 2>/dev/null; true').split('\n').find(f => f.endsWith('.json')), 20)
  await until('the date of the last backup', () => page.getByText(/Last backup:/).count(), 10)
  const text = shell(`cat "${file}"`)
  if (!text.includes('Old lunch')) throw new Error('The saved file is not the backup')
  JSON.parse(text)
  return file
})
await step('without Google Pay nothing is kept waiting', async () => {
  start()
  const page = await openPage()
  const said = await page.evaluate(() => window.Capacitor.Plugins.Ledgerly.pay({ query: 'pa=shop@bank&am=1.00&cu=INR', payment: '{"key":"x"}' }).then(() => 'opened', e => e.message))
  if (!said.startsWith('Google Pay did not open')) throw new Error(said)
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
    const page = await openPage()
    await until(`the form with the app ${state}`, async () => await page.locator('ion-modal [name=amountPaise]').inputValue({ timeout: 2000 }) === '349', 30)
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
  adb(['logcat', '-c'])
  const count = text => log().split(text).length - 1
  const unlock = async (name, times) => {
    await until('the question', () => count(': asking') >= times, 30)
    await wait(2500); picture(name)
    shell('input text 1234'); shell('input keyevent 66')
    await until('the answer', () => count('answered true') >= times, 20)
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
  adb(['uninstall', APP]); adb(['logcat', '-c']); adb(['install', releaseApk])
  start('--ez showWidget true'); await wait(12_000); picture('release')
  if (!shell(`pidof ${APP}`)) throw new Error('It stopped')
  if (log().includes('ledgerly:widget')) throw new Error('A released app must ignore the test switches')
  return shell(`dumpsys package ${APP} | grep -E "versionName|versionCode"`).replace(/\s+/g, ' ')
})
writeFileSync(`${out}/log.txt`, log())
await device.close()
console.log(problems.length ? `\nFailed: ${problems.join('; ')}` : '\nEverything passed')
process.exit(problems.length ? 1 : 0)
