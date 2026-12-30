import assert from 'node:assert/strict'
import test from 'node:test'
import { afford } from '../../client/src/lib/afford.js'
import { dailyAllowance } from '../../server/src/domain/ledger.js'

const R = n => n * 100
const at = (availablePaise, daysLeft, setAside = R(17500)) => ({ availablePaise, liquidPaise: availablePaise + setAside, daily: { daysLeft } })

test('a price that fits leaves the rest, shared over the days after today', () => {
  assert.deepEqual(afford(at(R(32500), 10), R(8000)), { fits: true, leftPaise: R(24500), tomorrowPaise: R(2722) })
  assert.deepEqual(afford(at(R(500), 1), R(500)), { fits: true, leftPaise: 0, tomorrowPaise: null })
})
test('one paisa too much does not fit', () => {
  assert.equal(afford(at(R(500), 5), R(500) + 1).shortPaise, 1)
})
test('it says why a price does not fit', () => {
  assert.deepEqual(afford(at(R(32500), 10), R(40000)), { fits: false, shortPaise: R(7500), reason: 'reserved' })
  assert.equal(afford(at(R(32500), 10), R(50001)).reason, 'cash')
  assert.deepEqual(afford(at(-R(100), 10), R(50)), { fits: false, shortPaise: R(150), reason: 'already' })
})
test('the answer is what the daily amount becomes once the expense is added', () => {
  for (const [free, days, price] of [[32500, 10, 8000], [16430, 11, 1703], [999, 2, 998], [70, 31, 1]]) {
    const later = dailyAllowance({ availablePaise: R(free - price), daysLeft: days, transactions: [{ id: 'a', type: 'expense', amountPaise: R(price), accountId: 'bank' }], isCash: () => true })
    assert.equal(afford(at(R(free), days), R(price)).tomorrowPaise, later.tomorrowPaise)
  }
})
