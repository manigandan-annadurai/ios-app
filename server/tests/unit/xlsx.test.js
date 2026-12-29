import assert from 'node:assert/strict'
import { crc32 } from 'node:zlib'
import { test } from 'node:test'
import { transactionBook } from '../../src/domain/book.js'
import { columnName, workbook, zip } from '../../src/domain/xlsx.js'

test('the zip holds each file with its size and checksum', () => {
  const bytes = Buffer.from(zip([['a.txt', 'héllo'], ['b/c.txt', '']]))
  assert.equal(bytes.readUInt32LE(0), 0x04034b50)
  assert.deepEqual([bytes.readUInt32LE(14), bytes.readUInt32LE(18), bytes.readUInt16LE(26)], [crc32('héllo'), 6, 5])
  const end = bytes.length - 22
  assert.deepEqual([bytes.readUInt32LE(end), bytes.readUInt16LE(end + 10), bytes.readUInt32LE(bytes.readUInt32LE(end + 16))], [0x06054b50, 2, 0x02014b50])
})
test('column names go past Z', () => assert.deepEqual([0, 25, 26, 51, 52].map(columnName), ['A', 'Z', 'AA', 'AZ', 'BA']))
test('dates, exact amounts and odd text are stored safely', () => {
  const text = Buffer.from(workbook([{ name: 'A & B', columns: [{ title: 'Day', width: 9, type: 'date' }, { title: 'Sum', width: 9, type: 'money', total: '0.10' }, { title: 'Note', width: 9, type: 'text' }], rows: [['1900-03-01', '0.10', '=1+1 <x> \u0000"']] }])).toString()
  for (const part of ['name="A &amp; B"', '<v>61</v>', '<v>0.10</v>', '=1+1 &lt;x&gt; &quot;']) assert.ok(text.includes(part), part)
})
test('money goes to one column by direction, and an empty list still opens', () => {
  const t = { localDate: '2037-03-01', occurredAt: '2037-03-01T06:30:00Z', accountId: 'a', categoryId: 'c', method: 'upi' }
  const rows = [{ ...t, type: 'expense', amountPaise: 30000, sharedPaise: 10000, shares: [{ name: 'Asha', amountPaise: 10000 }] }, { ...t, type: 'refund', amountPaise: 5000 }, { ...t, type: 'transfer', amountPaise: 700, categoryId: null }]
  const text = Buffer.from(transactionBook({ rows, nameOf: id => id ?? '', timezone: 'Asia/Kolkata' })).toString()
  for (const [column, total] of [['I', '50.00'], ['J', '300.00'], ['K', '7.00'], ['L', '200.00']]) assert.ok(text.includes(`SUBTOTAL(109,${column}2:${column}4)</f><v>${total}</v>`), column)
  assert.ok(text.includes('SUBTOTAL(109,C2:C2)</f><v>150.00</v>')) // by category: your share less the refund
  assert.ok(transactionBook({ rows: [], nameOf: () => '', timezone: 'Asia/Kolkata' }).length > 1000)
})
