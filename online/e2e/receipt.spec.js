// A receipt photo in the browser, where it goes to the account and comes back over the internet.
import { expect, test } from '@playwright/test'
import { arrived, button, closed, dialog, EMAIL, more, nothingKept, PASSWORD, shown, signIn, tab, watch } from './helpers.js'
import { fakeSupabase } from './supabase.js'

test('a receipt photo is added, shown, and removed', async ({ page }) => {
  const problems = watch(page)
  const supabase = await fakeSupabase(page)
  supabase.people.set(EMAIL, { id: crypto.randomUUID(), email: EMAIL, password: PASSWORD, name: 'Priya', confirmed: true })
  await supabase.ledger(EMAIL, 'POST', '/onboarding', { paydayDay: 28, accounts: [{ name: 'Bank', type: 'savings', openingPaise: 5000000 }], commitments: [] })
  const [{ id: accountId }] = await supabase.ledger(EMAIL, 'GET', '/accounts')
  const categoryId = (await supabase.ledger(EMAIL, 'GET', '/categories')).find(c => c.name === 'Dining').id
  const date = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
  await supabase.ledger(EMAIL, 'POST', '/transactions', { type: 'expense', amountPaise: 24000, date, time: '00:01', accountId, categoryId, merchant: 'Cafe' })
  await page.goto('/')
  await signIn(page)
  await arrived(page, 'Overview')
  const asked = []
  page.on('request', r => r.url().endsWith('/receipt') && asked.push(r.method()))
  const open = async () => { await (await tab(page, 'Transactions')).getByRole('button', { name: /Cafe/ }).click(); return dialog(page, 'Edit transaction') }
  let d = await open()
  const photo = Buffer.from(await page.evaluate(() => { const c = Object.assign(document.createElement('canvas'), { width: 1500, height: 2000 }); const g = c.getContext('2d'); g.fillStyle = '#f4f1e8'; g.fillRect(0, 0, 1500, 2000); g.fillStyle = '#222'; g.font = '120px sans-serif'; g.fillText('CAFE  240.00', 200, 600); return c.toDataURL('image/png').split(',')[1] }), 'base64')
  await d.getByLabel('Receipt photo').setInputFiles({ name: 'bill.png', mimeType: 'image/png', buffer: photo })
  await expect(d.getByRole('button', { name: 'View receipt' })).toBeVisible()
  expect(asked, 'no request for a photo that is not there').toEqual([])
  await d.getByRole('button', { name: 'Save changes' }).click()
  await closed(page)
  await expect(shown(page).getByRole('button', { name: /Cafe\s*, has a receipt/ })).toBeVisible()
  expect(asked).toEqual(['PUT'])

  await nothingKept(page)
  await page.goto('/') // the browser forgets everything, so the photo has to come from the account
  await signIn(page)
  await arrived(page, 'Overview')
  await page.route('**/receipt', r => r.request().method() === 'GET' ? r.abort() : r.fallback())
  d = await open()
  await expect(d.getByText('The photo did not load.')).toBeVisible({ timeout: 15_000 })
  await page.screenshot({ path: '../test-results/shots-online/receipt-failed.png' })
  await page.unroute('**/receipt')
  await d.getByRole('button', { name: 'Try again' }).click()
  await d.getByRole('button', { name: 'View receipt' }).click()
  const full = await dialog(page, 'Receipt')
  expect(await full.getByAltText('Receipt').evaluate(i => [i.naturalWidth, i.naturalHeight])).toEqual([900, 1200])
  await page.screenshot({ path: '../test-results/shots-online/receipt.png' })
  await full.getByText('Close', { exact: true }).click()
  await expect(page.locator('ion-modal')).toHaveCount(1)
  await d.getByRole('button', { name: 'Remove' }).click()
  await d.getByRole('button', { name: 'Save changes' }).click()
  await closed(page)
  await expect(shown(page).getByRole('button', { name: /has a receipt/ })).toHaveCount(0)
  expect(asked).toContain('DELETE')
  d = await open()
  await expect(d.getByRole('button', { name: 'Add a photo' })).toBeVisible()
  await expect(d.getByRole('button', { name: 'View receipt' })).toHaveCount(0)
  await d.getByText('Cancel', { exact: true }).or(d.getByText('Close', { exact: true })).first().click()
  await closed(page)

  await more(page, 'Settings')
  await expect(button(page, 'Sign out')).toBeVisible()
  await expect(page.getByText(/App lock|Reminders/)).toHaveCount(0) // those are for the phone apps
  expect(problems).toEqual([])
})
