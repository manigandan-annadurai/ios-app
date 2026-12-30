import './aliases.js'
import assert from 'node:assert/strict'
import { test } from 'node:test'
const { backupDue, DEFAULTS, mealPreset, mealsOf, planReminders, readPreferences, widgetFigures } = await import('../src/device/plan.js')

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
test('unreadable settings fall back to the defaults', () => assert.deepEqual(readPreferences('oops'), DEFAULTS))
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
const added = (hour, minute = 0, more = {}) => ({ note: '', merchant: 'Cafe', createdAt: new Date(2037, 2, 10, hour, minute).toISOString(), ...more })
const meals = (dining = [], more = {}, hour = 8) => plan({ meals: true, ...more }, [], { dining, now: new Date(2037, 2, 10, hour) })
test('each meal is asked about at its time, for a week, unless it was added', () => {
  assert.equal(meals().length, 21)
  assert.deepEqual(meals().slice(0, 3).map(r => [r.meal, r.at.getHours(), r.at.getMinutes(), r.date]), [['breakfast', 9, 30, today], ['lunch', 14, 0, today], ['dinner', 21, 0, today]])
  assert.deepEqual(meals([added(8), added(13, 40)]).filter(r => r.date === today).map(r => r.meal), ['dinner'])
  assert.equal(meals([added(8)]).filter(r => r.meal === 'breakfast').length, 6) // tomorrow is asked again
  assert.deepEqual(meals([], {}, 15).filter(r => r.date === today).map(r => r.meal), ['dinner'])
  assert.deepEqual(plan({}, [], { dining: [added(8)] }), [])
})
test('meals can be switched off one by one and moved to another time', () => {
  const list = meals([], { mealsOff: ['breakfast'], lunch: '13:15' })
  assert.deepEqual([...new Set(list.map(r => r.meal))], ['lunch', 'dinner'])
  assert.deepEqual([list[0].at.getHours(), list[0].at.getMinutes()], [13, 15])
})
test('a dining expense counts for the meal it names, or the nearest one', () => {
  const of = (...a) => mealsOf(added(...a), DEFAULTS)
  assert.deepEqual([of(8), of(11, 40), of(12, 0), of(17, 0), of(18, 0), of(23, 50), of(1)], [['breakfast'], ['breakfast'], ['lunch'], ['lunch'], ['dinner'], ['dinner'], []])
  assert.deepEqual(of(20, 0, { note: 'Lunch with Asha' }), ['lunch'])
  assert.deepEqual(of(22, 0, { note: 'lunch and dinner' }), ['lunch', 'dinner'])
})
test('meal reminders never push out bills, have their own numbers and fit what iOS keeps', () => {
  const list = plan({ bills: true, meals: true }, Array.from({ length: 80 }, () => bill('2037-03-12')), { now: new Date(2037, 2, 10, 8) })
  assert.deepEqual([list.length, list.filter(r => r.meal).length, new Set(list.map(r => r.id)).size], [60, 21, 60])
})
test('a meal reminder starts an expense in the dining category on its own day', () => {
  const categories = [{ id: 'x', kind: 'expense', icon: 'bus' }, { id: 'old', kind: 'expense', icon: 'utensils', archived: true }, { id: 'food', kind: 'expense', icon: 'utensils', name: 'Eating out' }]
  assert.deepEqual(mealPreset({ meal: 'lunch', date: today }, categories), { type: 'expense', categoryId: 'food', note: 'Lunch', date: today })
  assert.equal(mealPreset({ meal: 'lunch', date: today }, []).categoryId, '')
})
