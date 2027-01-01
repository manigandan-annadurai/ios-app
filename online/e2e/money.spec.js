import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { arrived, button, closed, dialog, EMAIL, field, fits, heading, more, nothingKept, PASSWORD, signIn, START, tab, watch } from './helpers.js'
import { fakeSupabase } from './supabase.js'

const known = (supabase, email = EMAIL, name = 'Priya') => supabase.people.set(email, { id: crypto.randomUUID(), email, password: PASSWORD, name, confirmed: true })
const setup = { paydayDay: 28, accounts: [{ name: 'Bank', type: 'savings', openingPaise: 5000000 }, { name: 'Cash', type: 'cash', openingPaise: 90000 }], commitments: [] }
const total = view => expect(view.getByTestId('available'))

test('register, set up, spend, change, export and sign out', async ({ page }) => {
  const problems = watch(page)
  const supabase = await fakeSupabase(page)
  supabase.confirm = false
  await page.goto('/register')
  await field(page, 'Name').fill('Priya')
  await field(page, 'Email').fill(EMAIL)
  await field(page, 'Password').fill(PASSWORD)
  await button(page, 'Create account').click()
  await heading(page, START)
  await expect(page.getByText(`Signed in as ${EMAIL}.`)).toBeVisible()
  await button(page, 'Continue').click()
  await page.getByLabel('Balance today').fill('50000')
  await button(page, 'Continue').click()
  await button(page, 'Finish without commitments').click()
  let view = await arrived(page, 'Overview')
  await total(view).toHaveText('₹50,000')
  await expect(view.getByText(/Priya/).first()).toBeVisible()
  await expect(view.getByText('Scan & Pay')).toHaveCount(0)

  await page.locator('ion-tab-bar').getByRole('button', { name: 'Add transaction' }).click()
  let d = await dialog(page, 'Add transaction')
  for (const key of ['1', '2', '0']) await d.getByRole('button', { name: key, exact: true }).click()
  await d.locator('label', { hasText: 'Dining' }).click()
  await d.getByRole('button', { name: /More details/ }).click()
  await d.getByLabel('Merchant').fill('Lunch stall')
  await expect(d.getByRole('button', { name: 'Add a photo' })).toBeVisible()
  await d.getByRole('button', { name: 'Save expense' }).click()
  await closed(page)
  await total(view).toHaveText('₹49,880')

  view = await tab(page, 'Transactions')
  await view.getByRole('button', { name: /Lunch stall/ }).click()
  d = await dialog(page, 'Edit transaction')
  await d.locator('#entry-amount').fill('150.50')
  await d.getByRole('button', { name: 'Save changes' }).click()
  await closed(page)
  await expect(view.getByText('−₹150.50').filter({ visible: true }).first()).toBeVisible()
  await view.getByRole('button', { name: 'Export' }).click()
  const [file] = await Promise.all([page.waitForEvent('download'), (await dialog(page, 'Export transactions')).getByRole('button', { name: /CSV file/ }).click()])
  await closed(page)
  expect(file.suggestedFilename()).toMatch(/^transactions-\d{4}-\d\d-\d\d\.csv$/)
  expect(await readFile(await file.path(), 'utf8')).toContain('150.50')
  await view.getByRole('button', { name: /Lunch stall/ }).click()
  await (await dialog(page, 'Edit transaction')).getByRole('button', { name: 'Delete', exact: true }).click()
  await (await dialog(page, 'Delete this transaction?')).getByRole('button', { name: 'Delete' }).click()
  await closed(page)
  await total(await tab(page, 'Overview')).toHaveText('₹50,000')

  view = await more(page, 'Settings')
  await nothingKept(page)
  await view.getByRole('button', { name: 'Sign out', exact: true }).click()
  await heading(page, 'Welcome back')
  expect(problems).toEqual([])
})
test('two devices show the same figures, and another person shows none of them', async ({ page, browser }) => {
  const problems = watch(page)
  const supabase = await fakeSupabase(page)
  known(supabase)
  known(supabase, 'arun@example.com', 'Arun')
  await supabase.ledger(EMAIL, 'POST', '/onboarding', setup)
  await supabase.ledger('arun@example.com', 'POST', '/onboarding', { ...setup, accounts: [{ name: 'Own', type: 'savings', openingPaise: 700 }] })
  const other = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage()
  problems.push(...watch(other))
  await fakeSupabase(other, supabase)
  await other.clock.install()
  for (const p of [page, other]) { await p.goto('/'); await signIn(p); await total(await arrived(p, 'Overview')).toHaveText('₹50,900') }

  await page.locator('ion-tab-bar').getByRole('button', { name: 'Add transaction' }).click()
  const d = await dialog(page, 'Add transaction')
  await d.getByRole('button', { name: '9', exact: true }).click()
  await d.locator('label', { hasText: 'Dining' }).click()
  await d.getByRole('button', { name: 'Save expense' }).click()
  await closed(page)
  await total(await arrived(page, 'Overview')).toHaveText('₹50,891')
  await other.clock.fastForward(21_000) // figures count as fresh for 20 seconds
  await other.evaluate(() => document.dispatchEvent(new Event('visibilitychange', { bubbles: true })))
  await total(await arrived(other, 'Overview')).toHaveText('₹50,891')

  // On the same page, without reloading it.
  await (await more(page, 'Settings')).getByRole('button', { name: 'Sign out', exact: true }).click()
  await heading(page, 'Welcome back')
  await signIn(page, PASSWORD, 'arun@example.com')
  const view = await arrived(page, 'Overview')
  await total(view).toHaveText('₹7')
  await expect(page.getByText(/50,8|Bank|Dining/)).toHaveCount(0)
  await other.context().close()
  expect(problems).toEqual([])
})
test('trouble with the connection or the sign-in is told clearly', async ({ page }) => {
  const problems = watch(page)
  const supabase = await fakeSupabase(page)
  known(supabase)
  await supabase.ledger(EMAIL, 'POST', '/onboarding', setup)
  await page.goto('/')
  supabase.ledgerDown = true
  await signIn(page)
  await expect(page.getByText('The server is not reachable. Try again.')).toBeVisible({ timeout: 10_000 })
  await expect(button(page, 'Sign out')).toBeVisible()
  supabase.ledgerDown = false
  await page.getByRole('button', { name: /try again/i }).click()
  await total(await arrived(page, 'Overview')).toHaveText('₹50,900')

  // What was typed stays when saving fails, and the second try saves once.
  await page.locator('ion-tab-bar').getByRole('button', { name: 'Add transaction' }).click()
  const d = await dialog(page, 'Add transaction')
  await d.getByRole('button', { name: '9', exact: true }).click()
  await d.locator('label', { hasText: 'Dining' }).click()
  supabase.loseAnswer = true
  await d.getByRole('button', { name: 'Save expense' }).click()
  await expect(d.getByRole('alert')).toContainText('The server is not reachable. Try again.')
  await d.getByRole('button', { name: 'Save expense' }).click()
  await closed(page)
  await total(await arrived(page, 'Overview')).toHaveText('₹50,891')

  supabase.signedOut = true // from another device
  await page.locator('ion-tab-button', { hasText: 'More' }).click()
  await page.getByRole('link', { name: 'Goals' }).click()
  await heading(page, 'Welcome back')
  expect(problems).toEqual([])
})
for (const [name, options] of [['phone', {}], ['dark', { colorScheme: 'dark' }], ['computer', { viewport: { width: 1280, height: 800 } }]]) {
  test.describe(name, () => {
    test.use(options)
    test('every page opens and fits', async ({ page }) => {
      const problems = watch(page)
      const supabase = await fakeSupabase(page)
      known(supabase)
      const ask = (...args) => supabase.ledger(EMAIL, ...args)
      await ask('POST', '/onboarding', { ...setup, commitments: [{ name: 'Apartment rent', kind: 'rent', amountPaise: 1200000, dayOfMonth: 5, accountIndex: 0 }] })
      const [accounts, categories] = [await ask('GET', '/accounts'), await ask('GET', '/categories')]
      const cat = n => categories.find(c => c.name === n).id
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
      for (const [merchant, amountPaise, category] of [['Saravana Stores', 84000, 'Groceries'], ['Metro card', 30000, 'Transport'], ['Lunch', 18000, 'Dining']]) await ask('POST', '/transactions', { type: 'expense', merchant, amountPaise, categoryId: cat(category), accountId: accounts[0].id, date: today, method: 'upi' })
      await ask('PUT', '/budgets', { month: today.slice(0, 7), categoryId: cat('Dining'), limitPaise: 100000 })
      const goal = await ask('POST', '/goals', { name: 'Goa trip', targetPaise: 2000000 })
      await ask('POST', `/goals/${goal.id}/entries`, { kind: 'contribution', amountPaise: 500000, accountId: accounts[0].id, date: today })
      await page.goto('/')
      await signIn(page)
      const shot = async n => { await page.waitForTimeout(900); await fits(page); await page.screenshot({ path: `../test-results/shots-online/money-${name}-${n}.png` }) }
      await arrived(page, 'Overview')
      await shot('overview')
      for (const [t, title] of [['Transactions'], ['Bills', 'Bills & debt']]) { await tab(page, t, title); await shot(t.toLowerCase()) }
      for (const p of ['Accounts', 'Budgets', 'Goals', 'Owed to you', 'Reports', 'Monthly summary', 'Settings']) {
        const view = await more(page, p)
        await expect(view.getByText(/Something went wrong|not reachable/)).toHaveCount(0)
        if (p === 'Settings') await view.getByRole('button', { name: 'Delete my account' }).scrollIntoViewIfNeeded()
        await shot(p.toLowerCase().replaceAll(' ', '-'))
      }
      expect(problems).toEqual([])
    })
  })
}
