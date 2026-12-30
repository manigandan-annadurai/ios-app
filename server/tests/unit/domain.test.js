import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { csvCell } from '../../src/domain/csv.js'
import { addMonths, dateInMonth, isDate, localDate, nextPayday, toInstant } from '../../src/domain/dates.js'
import { goalPlan } from '../../src/domain/goals.js'
import { buildInsights } from '../../src/domain/insights.js'
import { availability, balanceOf, dailyAllowance, effectsFor, netSpending, outstandingOf, statementRemaining } from '../../src/domain/ledger.js'
import { formatInr, sum, toDecimal } from '../../src/domain/money.js'
import { schedule } from '../../src/domain/recurrence.js'

const R = rupees => rupees * 100
const post = t => ({ ...t, effects: effectsFor(t) })
const savings = { id: 'sav', type: 'savings', openingPaise: R(50000) }
const second = { id: 'sav2', type: 'savings', openingPaise: 0 }
const card = { id: 'card', type: 'credit', openingPaise: 0 }
const payday = '2026-07-31'
const rent = { kind: 'commitment', dueDate: '2026-07-05', remainingPaise: R(12000) }
const bill = { kind: 'statement', dueDate: '2026-07-20', remainingPaise: R(3000) }
const base = { liquidPaise: R(50000), reservedPaise: R(5000), obligations: [rent, bill], payday }

describe('available until payday', () => {
  test('50,000 - 5,000 - 12,000 - 3,000 = 30,000', () => assert.equal(availability(base).availablePaise, R(30000)))
  test('paying rent keeps it at 30,000', () => {
    const paid = post({ type: 'expense', amountPaise: R(12000), accountId: 'sav' })
    const result = availability({ ...base, liquidPaise: balanceOf(savings, [paid]), obligations: [{ ...rent, remainingPaise: 0 }, bill] })
    assert.equal(result.availablePaise, R(30000))
  })
  test('part-paying rent keeps it at 30,000', () => {
    assert.equal(availability({ ...base, liquidPaise: R(45000), obligations: [{ ...rent, remainingPaise: R(7000) }, bill] }).availablePaise, R(30000))
  })
  test('a bill charged to a card is counted only through the statement', () => {
    const viaCard = { kind: 'commitment', dueDate: '2026-07-10', remainingPaise: R(499), viaCard: true }
    assert.equal(availability({ ...base, obligations: [rent, bill, viaCard] }).availablePaise, R(30000))
  })
  test('arrears count, and anything due on payday does not', () => {
    const late = { ...rent, dueDate: '2026-05-05', remainingPaise: R(1000) }
    const onPayday = { ...rent, dueDate: payday }
    assert.equal(availability({ ...base, obligations: [rent, bill, late, onPayday] }).availablePaise, R(29000))
  })
  test('shortfalls are negative', () => assert.equal(availability({ ...base, liquidPaise: R(10000) }).availablePaise, -R(10000)))
  test('no payday gives cash only', () => {
    const r = availability({ ...base, payday: null })
    assert.deepEqual([r.status, r.availablePaise, r.liquidPaise], ['needs_payday', null, R(50000)])
  })
})

describe('safe to spend today', () => {
  const daily = (availablePaise, daysLeft, transactions = []) => dailyAllowance({ availablePaise, daysLeft, transactions, isCash: id => id === 'sav' })
  const spent = (amount, more) => ({ id: 'a', type: 'expense', amountPaise: R(amount), accountId: 'sav', ...more })
  test('16,430 over 11 days is 1,493, and spending today leaves the daily amount as it was', () => {
    assert.deepEqual(daily(R(16430), 11), { daysLeft: 11, startPaise: R(16430), spentPaise: 0, dayPaise: R(1493), leftPaise: R(1493), tomorrowPaise: R(1643) })
    const d = daily(R(16000), 11, [spent(430)])
    assert.deepEqual([d.dayPaise, d.spentPaise, d.leftPaise], [R(1493), R(430), R(1063)])
  })
  test('going over lowers the days after it', () => {
    const d = daily(R(14727), 11, [spent(1703)])
    assert.deepEqual([d.leftPaise, d.tomorrowPaise], [-R(210), R(1472)])
  })
  test('a card purchase counts today but is not added back to the cash', () => {
    const d = daily(R(11000), 11, [spent(400, { accountId: 'card' })])
    assert.deepEqual([d.startPaise, d.dayPaise, d.leftPaise], [R(11000), R(1000), R(600)])
  })
  test('only your share counts, and only refunds of something bought today', () => {
    const d = daily(R(9500), 10, [spent(600, { sharedPaise: R(200) }), { id: 'b', type: 'refund', amountPaise: R(100), accountId: 'sav', refundOfId: 'a' }, { id: 'c', type: 'refund', amountPaise: R(900), accountId: 'sav', refundOfId: 'old' }])
    assert.deepEqual([d.spentPaise, d.startPaise], [R(300), R(9800)])
  })
  test('the last day has no tomorrow, and a shortfall allows nothing', () => {
    assert.deepEqual([daily(R(500), 1).dayPaise, daily(R(500), 1).tomorrowPaise], [R(500), null])
    assert.equal(daily(-R(2000), 5).dayPaise, 0)
  })
})

describe('ledger', () => {
  test('an own transfer changes neither spending nor total cash', () => {
    const t = [post({ type: 'transfer', amountPaise: R(2000), accountId: 'sav', toAccountId: 'sav2' })]
    assert.equal(netSpending(t), 0)
    assert.equal(balanceOf(savings, t) + balanceOf(second, t), R(50000))
    assert.equal(sum(t[0].effects.map(e => e.deltaPaise)), 0)
  })
  test('card purchase, repayment and linked refund', () => {
    const buy = post({ type: 'expense', amountPaise: R(600), accountId: 'card' })
    assert.equal(netSpending([buy]), R(600))
    assert.equal(outstandingOf(balanceOf(card, [buy])), R(600))
    const repay = post({ type: 'repayment', amountPaise: R(600), accountId: 'sav', toAccountId: 'card' })
    assert.equal(netSpending([buy, repay]), R(600))
    assert.equal(outstandingOf(balanceOf(card, [buy, repay])), 0)
    assert.equal(balanceOf(savings, [buy, repay]), R(49400))
    const refund = post({ type: 'refund', amountPaise: R(100), accountId: 'card' })
    assert.equal(netSpending([buy, refund]), R(500))
    assert.equal(outstandingOf(balanceOf(card, [buy, refund])), R(500))
  })
  test('statement remaining never drops below zero', () => {
    assert.equal(statementRemaining({ balancePaise: R(3000) }, R(1000)), R(2000))
    assert.equal(statementRemaining({ balancePaise: R(3000) }, R(4000)), 0)
  })
})

describe('dates', () => {
  test('payday clamps and is always in the future', () => {
    assert.equal(nextPayday('2026-02-10', 31), '2026-02-28')
    assert.equal(nextPayday('2026-02-28', 31), '2026-03-31')
    assert.equal(nextPayday('2026-12-31', 31), '2027-01-31')
    assert.equal(nextPayday('2026-07-01', 1), '2026-08-01')
  })
  test('month arithmetic and leap years', () => {
    assert.equal(addMonths('2026-01', -1), '2025-12')
    assert.equal(addMonths('2026-12', 1), '2027-01')
    assert.equal(dateInMonth('2028-02', 30), '2028-02-29')
    assert.equal(isDate('2026-02-30'), false)
  })
  test('calendar dates follow Asia/Kolkata', () => {
    assert.equal(localDate(new Date('2026-06-30T18:29:59Z'), 'Asia/Kolkata'), '2026-06-30')
    assert.equal(localDate(new Date('2026-06-30T18:30:00Z'), 'Asia/Kolkata'), '2026-07-01')
    assert.equal(toInstant('2026-07-01', '00:00', 'Asia/Kolkata').toISOString(), '2026-06-30T18:30:00.000Z')
  })
})

describe('recurrence', () => {
  test('the 31st clamps without shifting later months', () => {
    assert.deepEqual(schedule({ firstMonth: '2026-01', dayOfMonth: 31 }, '2026-05-31').map(o => o.dueDate),
      ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31'])
  })
  test('instalments, intervals and end month stop the schedule', () => {
    assert.equal(schedule({ firstMonth: '2026-01', dayOfMonth: 5, instalments: 3 }, '2027-01-01').length, 3)
    assert.deepEqual(schedule({ firstMonth: '2026-01', dayOfMonth: 5, intervalMonths: 3 }, '2026-12-31').map(o => o.period), ['2026-01', '2026-04', '2026-07', '2026-10'])
    assert.equal(schedule({ firstMonth: '2026-01', dayOfMonth: 5, endMonth: '2026-02' }, '2026-12-31').length, 2)
  })
  test('periods are unique, so repeat runs yield the same keys', () => {
    const rule = { firstMonth: '2026-01', dayOfMonth: 30 }
    const keys = [...schedule(rule, '2026-06-30'), ...schedule(rule, '2026-06-30')].map(o => o.period)
    assert.equal(new Set(keys).size, 6)
  })
})

describe('money, goals, insights and CSV', () => {
  test('INR grouping and exact decimals', () => {
    assert.equal(formatInr(R(125000)), '₹1,25,000')
    assert.equal(toDecimal(-5), '-0.05')
    assert.throws(() => sum([Number.MAX_SAFE_INTEGER, 1]), RangeError)
  })
  test('goal plan rounds up and is honest about missing or past dates', () => {
    const g = { targetPaise: 10000, savedPaise: 0, today: '2026-01-15' }
    assert.equal(goalPlan({ ...g, targetDate: '2026-04-01' }).monthlyPaise, 3334)
    assert.equal(goalPlan({ ...g, targetDate: '2026-01-31' }).monthlyPaise, 10000)
    assert.equal(goalPlan(g).status, 'no_date')
    assert.equal(goalPlan({ ...g, targetDate: '2025-12-31' }).status, 'past_due')
  })
  test('insights compare like for like and never divide by zero', () => {
    const period = { previousLabel: 'the first 12 days of last month', hasPrevious: true }
    const [, a, b] = buildInsights({ period, totals: { currentPaise: R(1350), previousPaise: R(300) }, categories: [
      { name: 'Dining', currentPaise: R(1150), previousPaise: R(300) }, { name: 'Gifts', currentPaise: R(200), previousPaise: 0 }] })
    assert.equal(a.text, 'Dining is up ₹850 compared with the first 12 days of last month.')
    assert.match(b.text, /no net spending/)
    assert.equal(buildInsights({ period: { ...period, hasPrevious: false }, totals: { currentPaise: 1, previousPaise: 0 }, categories: [] }).length, 1)
  })
  test('CSV neutralises formulas and quotes', () => {
    assert.equal(csvCell('=SUM(A1)'), "'=SUM(A1)")
    assert.equal(csvCell(' @cmd'), "' @cmd")
    assert.equal(csvCell('+1,"x"'), `"'+1,""x"""`)
    assert.equal(csvCell('Tea'), 'Tea')
  })
})
