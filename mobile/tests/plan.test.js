import './aliases.js'
import assert from 'node:assert/strict'
import { test } from 'node:test'
const { backupDue, planReminders, readPreferences, widgetFigures } = await import('../src/device/plan.js')

const today = '2037-03-10' // a Tuesday
const bill = (dueDate, more = {}) => ({ kind: 'commitment', name: 'Rent', remainingPaise: 1200000, dueDate, ...more })
const plan = (preferences, obligations = [], more = {}) => planReminders({ preferences: readPreferences(JSON.stringify(preferences)), obligations, today, now: new Date(2037, 2, 10, 12), hideAmounts: false, ...more })

test('a bill is announced the day before and on the day, at 9 am', () => {
  const list = plan({ bills: true, daysBefore: 1 }, [bill('2037-03-12')])
  assert.deepEqual(list.map(r => [r.at.getDate(), r.at.getHours(), r.title]), [[11, 9, 'Rent is due tomorrow'], [12, 9, 'Rent is due today']])
  assert.match(list[0].body, /^₹12,000 is due tomorrow, Thu.* 12 Mar\.$/)
  assert.deepEqual(list.map(r => r.id), [1, 2])
})
test('past times, switched-off reminders and overdue bills stay silent', () => {
  assert.deepEqual(plan({ bills: true, daysBefore: 1 }, [bill('2037-03-10'), bill('2037-03-01')]), [])
  assert.deepEqual(plan({}, [bill('2037-03-12')]), [])
})
test('hidden amounts stay out of notifications, and cards are worded correctly', () => {
  const list = plan({ bills: true, daysBefore: 3 }, [bill('2037-03-20', { kind: 'statement', name: 'Regalia' }), bill('2037-03-21', { name: 'Music', viaCard: true })], { hideAmounts: true })
  assert.equal(list[0].title, 'Regalia payment is due in 3 days')
  assert.ok(list.every(r => !/\d,\d{3}|₹/.test(r.body)))
  assert.match(list.find(r => r.title.startsWith('Music')).body, /charged to your card/)
})
test('weekly summaries fall on Mondays, and iOS is never given too many', () => {
  const weekly = plan({ weekly: true })
  assert.deepEqual([weekly.length, weekly[0].at.getDate(), ...new Set(weekly.map(r => r.at.getDay()))], [6, 16, 1])
  assert.equal(plan({ bills: true, weekly: true }, Array.from({ length: 80 }, () => bill('2037-03-25'))).length, 60)
})
test('unreadable settings fall back to the defaults', () => assert.deepEqual(readPreferences('oops'), { bills: false, daysBefore: 1, weekly: false, monthly: false, backup: true }))
test('a backup is asked for 30 days after the last one, or after setup', () => {
  const due = (preferences, since = '2037-01-01') => backupDue({ preferences: readPreferences(JSON.stringify(preferences)), since })
  assert.equal(due({}), '2037-01-31')
  assert.equal(due({ lastBackup: '2037-03-01' }), '2037-03-31')
  assert.equal(due({ backupLater: '2037-03-17' }), '2037-03-17')
  assert.equal(due({ lastBackup: '2037-03-12', backupLater: '2037-03-17' }), '2037-04-11')
  assert.deepEqual([due({ backup: false }), due({}, null)], [null, null])
  const list = more => plan({ ...more }, [], { since: '2037-01-01' }).map(r => [r.at.getMonth() + 1, r.at.getDate(), r.path])
  assert.deepEqual(list({ lastBackup: '2037-03-01' }), [[3, 31, '/settings']])
  assert.deepEqual(list({}), [[3, 11, '/settings']]) // already late, so tomorrow
  assert.deepEqual(list({ backup: false }), [])
})
test('the month summary is announced on the 1st for the month before', () => {
  assert.deepEqual(plan({ monthly: true }).map(r => [r.at.getMonth() + 1, r.at.getDate(), r.title]), [[4, 1, 'Your March summary is ready'], [5, 1, 'Your April summary is ready']])
})
test('the widget shows what is free, and hides it when asked', () => {
  const position = { status: 'ready', availablePaise: 3000000, today: '2037-03-30', payday: '2037-03-31' }
  const shown = widgetFigures({ position, hideAmounts: false })
  assert.deepEqual([shown.amount, shown.expires], ['₹30,000', '2037-03-31'])
  assert.match(shown.note, /tomorrow$/)
  assert.equal(widgetFigures({ position, hideAmounts: true }).amount, '₹••••')
  assert.equal(widgetFigures({ position: { status: 'needs_payday', liquidPaise: 100 }, hideAmounts: false }).amount, '₹1')
})
