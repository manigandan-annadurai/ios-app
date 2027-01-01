// Runs the Android app on a simulated phone, with a made-up person on the real server who is deleted at the end.
// Only the GitHub build uses it: node android-check.mjs debug.apk release.apk folder
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'

const [debugApk, releaseApk, out] = process.argv.slice(2)
const APP = 'com.example.semippom'
mkdirSync(out, { recursive: true })
const adb = args => execFileSync('adb', args, { maxBuffer: 1 << 28, timeout: 120_000 })
const shell = command => adb(['shell', command]).toString().trim()
const wait = ms => new Promise(done => setTimeout(done, ms))
const picture = name => writeFileSync(`${out}/${name}.png`, adb(['exec-out', 'screencap', '-p']))
const start = (extras = '') => shell(`am start -W -n ${APP}/.MainActivity ${extras}`)
const stop = () => shell(`am force-stop ${APP}`)
const inFront = () => shell('dumpsys activity activities | grep -E "ResumedActivity"').includes(APP)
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
// What someone can read on the screen, as TalkBack would.
function onScreen() {
  shell('uiautomator dump /sdcard/view.xml')
  return shell('cat /sdcard/view.xml').match(/<node [^>]*>/g).map(n => ({ text: `${/ text="([^"]*)"/.exec(n)?.[1]} ${/content-desc="([^"]*)"/.exec(n)?.[1]}`.trim(), at: /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(n).slice(1).map(Number) }))
}
const see = (pattern, seconds = 60) => until(`${pattern} on the screen`, () => onScreen().find(n => pattern.test(n.text)), seconds)
async function tap(pattern) { const { at } = await see(pattern); shell(`input tap ${(at[0] + at[2]) >> 1} ${(at[1] + at[3]) >> 1}`) }
const back = () => shell('input keyevent KEYCODE_BACK')
async function part(name) {
  stop(); adb(['logcat', '-c']); start(`--es check ${name}`)
  const said = await until(`the answer of "${name}"`, () => /semippom:check[^:]*: (.*)/.exec(log())?.[1], 90)
  if (!said.startsWith('ok')) throw new Error(said)
  return said
}
// Encrypted bytes look random: about 37% of them happen to be ordinary characters. In readable text nearly all are.
function readable(value) {
  const bytes = Buffer.from(value, 'base64'), plain = bytes.filter(b => b >= 32 && b < 127).length / bytes.length
  if (/access_token|refresh_token|example\.com/.test(value + bytes.toString('latin1'))) return 'it holds known words'
  return bytes.length < 28 || plain > 0.6 ? `${Math.round(plain * 100)}% of it is ordinary text` : ''
}
const vault = () => shell(`run-as ${APP} cat shared_prefs/vault.xml`)

// A slow computer makes parts of Android itself too slow, and their messages would cover the app.
shell('settings put global hide_error_dialogs 1; am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS')
adb(['install', '-r', '-t', debugApk])
await step('it starts at the sign-in page, and Back works there', async () => {
  start(); await see(/Welcome back/); await wait(2500); picture('sign-in')
  await tap(/Create an account/); await see(/Create your account/); await wait(1000); picture('register')
  back(); await see(/Welcome back/)
  if (!inFront()) throw new Error('Back left the app instead of showing the page before')
  back(); await until('the app to leave', () => !inFront(), 15)
})
await step('a made-up person registers and sets up on the real server', () => part('first'))
await step('after a restart the person is still signed in', async () => {
  const said = await part('second')
  if (said !== 'ok second 5000000') throw new Error(said)
  await see(/50,000/); await wait(2500); picture('overview')
  return said
})
await step('the kept sign-in is encrypted', () => {
  const text = vault(), kept = [...text.matchAll(/<string name="([^"]+)">([^<]+)</g)]
  if (!kept.some(([, name]) => name === 'sign-in')) throw new Error('No sign-in was kept')
  for (const [, name, value] of kept) { const fault = readable(value); if (fault) throw new Error(`"${name}" can be read: ${fault}`) }
  return `${kept.length} kept`
})
await step('Scan & Pay asks for the camera, shows it, and closes with Back', async () => {
  await tap(/Scan (&amp;|&) Pay/)
  await until('the question about the camera', () => shell('dumpsys activity activities | grep -E "ResumedActivity"').includes('permissioncontroller'), 30)
  await tap(/^(While using the app|Only this time)/i)
  await see(/Point the camera at a UPI QR code/); await wait(5000); picture('scanner')
  back(); await see(/50,000/)
  if (!inFront()) throw new Error('Back left the app instead of closing the scanner')
})
await step('without internet it says so, and goes on when internet is back', async () => {
  stop(); shell('cmd connectivity airplane-mode enable'); await wait(3000)
  try { start(); await see(/You are offline/); await wait(1000); picture('offline') } finally { shell('cmd connectivity airplane-mode disable') }
  await see(/50,000/, 90)
})
// Android also lists alarms that were removed, in a history. The ones still waiting are written as "#3: Alarm{...}".
const alarms = () => shell('dumpsys alarm').split('\n').filter(l => /#\d+: Alarm\{/.test(l) && l.includes(APP))
const kept = name => shell(`run-as ${APP} cat shared_prefs/${name}.xml`)
await step('a reminder waits without asking for exact alarms', async () => {
  shell(`pm grant ${APP} android.permission.POST_NOTIFICATIONS`)
  stop(); start(); await see(/50,000/)
  await until('a planned alarm', () => alarms().length)
  if (!inFront()) throw new Error('Another screen opened over the app')
})
await step('the widget has its figures and can be drawn', async () => {
  const figures = await until('figures', () => /name="widget">([^<]+)/.exec(kept('phone'))?.[1])
  stop(); start('--ez showWidget true'); await wait(8000); picture('widget')
  if (!log().includes('semippom:widget')) throw new Error('It was not drawn')
  return figures.replaceAll('&quot;', '"')
})
await step('the widget button opens the form', async () => {
  stop()
  shell(`am start -W -a android.intent.action.VIEW -d 'semippom://add?note=Lunch' ${APP}`)
  await see(/Add transaction/); await see(/Save expense/); await wait(1500); picture('add')
  back(); await see(/50,000/)
})
await step('the lock asks at the start and on return', async () => {
  stop(); shell('locksettings set-pin 1234'); adb(['logcat', '-c'])
  const said = text => log().split(text).length - 1
  const unlock = async (name, times) => {
    await until('the question', () => said(': asking') >= times, 30)
    await wait(2500); picture(name)
    if (onScreen().some(n => /50,000/.test(n.text))) throw new Error('The amounts can be read while it is locked')
    shell('input text 1234'); shell('input keyevent 66')
    await until('the answer', () => said('answered true') >= times, 20)
    await see(/50,000/)
  }
  try {
    start('--ez appLock true'); await unlock('lock-start', 1)
    shell('input keyevent KEYCODE_HOME'); await wait(2500)
    start(); await unlock('lock-return', 2)
  } finally { shell('locksettings clear --old 1234') }
})
await step('dark mode', async () => {
  shell('cmd uimode night yes'); await wait(3000); picture('dark'); shell('cmd uimode night no'); await wait(1000)
})
await step('the person is deleted, and nothing stays on the phone', async () => {
  await until('internet', () => shell('ping -c 1 -W 2 supabase.com; true').includes('1 received') || shell('dumpsys connectivity | grep -c VALIDATED') > 0, 60)
  const said = await part('last')
  await see(/Welcome back/)
  if (/name="/.test(vault())) throw new Error('The vault is not empty')
  await until('the widget and the settings to be empty', () => !/name="(widget|preferences)"/.test(kept('phone')), 20)
  if (/name="appLock" value="true"/.test(kept('phone'))) throw new Error('The lock stayed on')
  await until('no planned reminders', () => !alarms().length, 20).catch(err => { throw new Error(`${err.message}. Left: ${alarms().join(' ')}`) })
  return said
})
await step('the released app installs, starts and ignores the checks', async () => {
  adb(['uninstall', APP]); adb(['logcat', '-c']); adb(['install', releaseApk])
  start('--es check first'); await see(/Welcome back/); await wait(6000); picture('release')
  if (!shell(`pidof ${APP}`)) throw new Error('It stopped')
  if (log().includes('semippom:check')) throw new Error('A released app must ignore the test switches')
  return shell(`dumpsys package ${APP} | grep -E "versionName|versionCode"`).replace(/\s+/g, ' ')
})
writeFileSync(`${out}/problems.txt`, log().split('\n').filter(l => /^[EF]\//.test(l) && /semippom|Capacitor|AndroidRuntime|chromium/i.test(l)).join('\n'))
console.log(problems.length ? `\nFailed: ${problems.join('; ')}` : '\nEverything passed')
process.exit(problems.length ? 1 : 0)
