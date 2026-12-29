import './aliases.js'
import assert from 'node:assert/strict'
import { test } from 'node:test'
const { readEntryLink } = await import('../src/entryLink.js')

test('an add link fills only what it carries', () => {
  const blank = { type: 'expense', method: 'upi', amountPaise: '', merchant: '', note: '' }
  assert.deepEqual(readEntryLink('ledgerly://add'), blank)
  assert.deepEqual(readEntryLink('ledgerly://add?amount=1,250.50&note=Team%20lunch&merchant=Cafe'), { ...blank, amountPaise: '1250.50', note: 'Team lunch', merchant: 'Cafe' })
  const sms = 'A/c XX1234 debited by Rs.349.00 on 29-12-26. Ref 635412345678. Avl bal Rs.12,000.00'
  assert.equal(readEntryLink('ledgerly://add?amount=' + encodeURIComponent(sms)).amountPaise, '349')
  for (const amount of ['-5', '0', 'hello', 'Ref 635412345678']) assert.equal(readEntryLink('ledgerly://add?amount=' + encodeURIComponent(amount)).amountPaise, '')
  assert.equal(readEntryLink('ledgerly://add?note=' + 'a'.repeat(900)).note.length, 500)
  for (const link of ['ledgerly://erase', 'https://add', 'nonsense']) assert.equal(readEntryLink(link), null)
})
