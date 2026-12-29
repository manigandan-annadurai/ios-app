import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { demoFile } from './demo.js'

const SHOWN = 'ion-router-outlet > .ion-page:not(.ion-page-hidden):not(.ion-page-invisible)'
const shown = page => page.locator(SHOWN)
// Waits until one page is left on screen and it has the expected title.
async function arrived(page, title) {
  await expect(shown(page)).toHaveCount(1)
  await expect(shown(page).locator('ion-title').first()).toHaveText(title)
  return shown(page)
}
const tab = async (page, name, title = name) => { await page.locator('ion-tab-button', { hasText: name }).click(); return arrived(page, title) }
const more = async (page, name) => {
  await page.locator('ion-tab-button', { hasText: 'More' }).click()
  await expect(shown(page)).toHaveCount(1)
  if (await shown(page).locator('ion-title').first().textContent() !== 'More') await page.locator('ion-tab-button', { hasText: 'More' }).click()
  await (await arrived(page, 'More')).getByRole('link', { name }).click()
  return arrived(page, name)
}
const dialog = async (page, title) => { const d = page.locator('ion-modal.show-modal').last(); await expect(d.locator('ion-title')).toHaveText(title); await page.waitForTimeout(450); return d }
const closed = page => expect(page.locator('ion-modal')).toHaveCount(0)
// Ionic keeps earlier pages alive but hidden, where a chart has no size and says so. It redraws when shown.
function watch(page) {
  const problems = []
  page.on('pageerror', e => problems.push(e.message))
  page.on('console', m => ['error', 'warning'].includes(m.type()) && !m.text().startsWith('The width(0) and height(0) of chart') && problems.push(m.text()))
  page.on('request', r => { if (!/^(http:\/\/localhost:5190|data:|blob:)/.test(r.url())) problems.push(`outside request ${r.url()}`) })
  return problems
}
async function setUp(page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'When do you get paid?' })).toBeVisible()
  await page.screenshot({ path: '../test-results/shots-ios/onboarding.png' })
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByLabel('Balance today').fill('50000')
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Finish without commitments' }).click()
  return arrived(page, 'Overview')
}
const loadDemo = async (page, demo) => {
  await page.route('**/blank', r => r.fulfill({ contentType: 'text/html', body: '' }))
  await page.goto('/blank')
  await page.evaluate(bytes => new Promise((resolve, reject) => {
    const open = indexedDB.open('ledgerly-preview', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('files')
    open.onsuccess = () => { const tx = open.result.transaction('files', 'readwrite'); tx.objectStore('files').put(new Uint8Array(bytes), 'main'); tx.oncomplete = () => { open.result.close(); resolve() } }
    open.onerror = () => reject(open.error)
  }), demo.bytes)
}

test('set up, add with the keypad, relaunch, edit, export, delete and erase', async ({ page }) => {
  const problems = watch(page)
  let view = await setUp(page)
  await expect(view.getByTestId('available')).toHaveText('₹50,000')
  await page.locator('ion-tab-bar').getByRole('button', { name: 'Add transaction' }).click()
  let d = await dialog(page, 'Add transaction')
  for (const key of ['1', '2', '0']) await d.getByRole('button', { name: key, exact: true }).click()
  await d.locator('label', { hasText: 'Dining' }).click()
  await d.getByLabel('Merchant').fill('Lunch stall')
  await page.screenshot({ path: '../test-results/shots-ios/entry.png' })
  await d.getByRole('button', { name: 'Save expense' }).click()
  await closed(page)
  await expect(view.getByTestId('available')).toHaveText('₹49,880')
  await page.reload()
  await expect((await arrived(page, 'Overview')).getByTestId('available')).toHaveText('₹49,880')

  view = await tab(page, 'Transactions')
  await view.getByRole('button', { name: /Lunch stall/ }).click()
  d = await dialog(page, 'Edit transaction')
  await d.locator('#entry-amount').fill('150.50')
  await d.getByRole('button', { name: 'Save changes' }).click()
  await closed(page)
  await expect(view.getByText('−₹150.50').filter({ visible: true }).first()).toBeVisible()
  const [download] = await Promise.all([page.waitForEvent('download'), view.getByRole('button', { name: 'Export CSV' }).click()])
  expect(await readFile(await download.path(), 'utf8')).toContain('150.50')
  await view.getByRole('button', { name: /Lunch stall/ }).click()
  await (await dialog(page, 'Edit transaction')).getByRole('button', { name: 'Delete', exact: true }).click()
  await (await dialog(page, 'Delete this transaction?')).getByRole('button', { name: 'Delete' }).click()
  await closed(page)
  await expect((await tab(page, 'Overview')).getByTestId('available')).toHaveText('₹50,000')

  view = await more(page, 'Settings')
  await view.getByRole('button', { name: 'Erase all data' }).click()
  await (await dialog(page, 'Erase all data?')).getByRole('button', { name: 'Erase' }).click()
  await expect(page.getByRole('heading', { name: 'When do you get paid?' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'When do you get paid?' })).toBeVisible()
  expect(problems).toEqual([])
})

test('card, statement, bill, goal and budget move the payday figure', async ({ page }) => {
  const problems = watch(page)
  await setUp(page)
  const available = async text => expect((await tab(page, 'Overview')).getByTestId('available')).toHaveText(text)
  let view = await more(page, 'Accounts')
  await view.getByRole('button', { name: 'Add account' }).click()
  let d = await dialog(page, 'Add account')
  await d.getByLabel('Account name').fill('Card')
  await d.getByText('Credit card', { exact: true }).click()
  await d.getByLabel('Amount owed at the start').fill('3000')
  await d.getByLabel('Credit limit').fill('1,00,000')
  await d.getByRole('button', { name: 'Add account' }).click()
  await closed(page)
  await view.getByRole('link', { name: 'Card', exact: true }).click()
  view = await arrived(page, 'Card')
  await view.getByRole('button', { name: 'Add statement' }).click()
  d = page.locator('ion-modal.show-modal').last()
  await d.getByLabel('Statement balance').fill('3000')
  await d.getByLabel('Minimum due').fill('150')
  await d.getByLabel('Payment due date').fill(await d.getByLabel('Statement date').inputValue())
  await d.getByRole('button', { name: 'Save statement' }).click()
  await closed(page)
  await view.locator('ion-back-button').click()
  await arrived(page, 'Accounts')
  await available('₹47,000')

  view = await tab(page, 'Bills', 'Bills & debt')
  await view.getByRole('button', { name: 'Add commitment' }).first().click()
  d = await dialog(page, 'Add commitment')
  await d.getByLabel('Name', { exact: true }).fill('Rent')
  await d.getByRole('textbox', { name: 'Amount' }).fill('12000')
  await d.getByLabel('Due on').selectOption(String(Number(new Intl.DateTimeFormat('en-IN', { day: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date()))))
  await d.getByRole('button', { name: 'Add commitment' }).click()
  await closed(page)
  await view.getByRole('button', { name: /Mark paid: Rent/ }).first().click()
  d = page.locator('ion-modal.show-modal').last()
  await d.getByRole('textbox', { name: 'Amount' }).fill('5000')
  await d.getByRole('button', { name: 'Save payment' }).click()
  await closed(page)
  await expect(view.getByText('₹5,000 paid of ₹12,000')).toBeVisible()
  await available('₹35,000')

  view = await more(page, 'Goals')
  await view.getByRole('button', { name: 'Add goal' }).first().click()
  d = await dialog(page, 'Add goal')
  await d.getByLabel('Goal name').fill('Emergency')
  await d.getByLabel('Target amount').fill('60000')
  await d.getByRole('button', { name: 'Add goal' }).click()
  await closed(page)
  await view.getByRole('button', { name: 'Reserve money for Emergency' }).click()
  d = page.locator('ion-modal.show-modal').last()
  await d.getByRole('textbox', { name: 'Amount' }).fill('5000')
  await d.getByRole('button', { name: 'Reserve money', exact: true }).click()
  await closed(page)
  await available('₹30,000')
  expect(problems).toEqual([])
})

const PAGES = [['/overview', 'Overview'], ['/transactions', 'Transactions'], ['/bills', 'Bills & debt'], ['/more', 'More'], ['/accounts', 'Accounts'], ['card', 'Regalia Card'], ['/budgets', 'Budgets'], ['/goals', 'Goals'], ['/reports', 'Reports'], ['/settings', 'Settings']]
for (const [width, height, scheme] of [[375, 667, 'light'], [390, 844, 'light'], [390, 844, 'dark'], [820, 1180, 'light']]) {
  test(`every page fits at ${width}px, ${scheme}`, async ({ page }) => {
    const problems = watch(page)
    const demo = await demoFile()
    await page.emulateMedia({ colorScheme: scheme })
    await page.setViewportSize({ width, height })
    await loadDemo(page, demo)
    // Chrome has no notch, so the insets an iPhone reports are set by hand.
    const notch = width === 390 ? { top: 47, bottom: 34 } : { top: 20, bottom: 0 }
    await page.addInitScript(n => addEventListener('DOMContentLoaded', () => { for (const [side, px] of Object.entries(n)) document.documentElement.style.setProperty(`--safe-area-inset-${side}`, `${px}px`) }), notch)
    for (const [path, title] of PAGES) {
      await page.goto(path === 'card' ? `/accounts/${demo.cardId}` : path)
      await expect(shown(page)).toHaveCount(1)
      if (title) await arrived(page, title)
      await expect(page.getByRole('status', { name: 'Loading' })).toHaveCount(0)
      await page.waitForTimeout(400)
      const box = async selector => (await page.locator(selector).filter({ visible: true }).first().boundingBox())
      expect((await box(`${SHOWN} > ion-header ion-buttons`)).y, 'bar is below the notch').toBeGreaterThanOrEqual(notch.top)
      const plus = await box('ion-tab-bar button[aria-label="Add transaction"]')
      expect(plus.y + plus.height, 'bar is above the home indicator').toBeLessThanOrEqual(height - notch.bottom)
      const large = page.locator(`${SHOWN} ion-title.title-large`)
      expect(await large.evaluate(t => t.getBoundingClientRect().left + parseFloat(getComputedStyle(t).paddingLeft))).toBeCloseTo(16, 0)
      const found = await shown(page).evaluate(el => [...el.querySelectorAll('main *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1 && !e.closest('.sr-only, svg') }).slice(0, 4).map(e => `${e.tagName} ${e.textContent.slice(0, 30)}`))
      expect(found, path).toEqual([])
      const name = `${path.replace('/', '')}-${width}-${scheme}`
      await page.screenshot({ path: `../test-results/shots-ios/${name}.png` })
      if (width === 390 && scheme === 'light') { await shown(page).locator('ion-content').evaluate(async c => (await c.getScrollElement()).scrollTo(0, 620)); await page.waitForTimeout(350); await page.screenshot({ path: `../test-results/shots-ios/${name}-scrolled.png` }) }
    }
    expect(problems).toEqual([])
  })
}
test('a linked category opens its transactions and back returns', async ({ page }) => {
  const problems = watch(page)
  await loadDemo(page, await demoFile())
  await page.goto('/overview')
  let view = await arrived(page, 'Overview')
  await view.getByRole('link', { name: /^Groceries/ }).first().click()
  view = await arrived(page, 'Transactions')
  await expect(view.getByRole('button', { name: 'Remove filter Groceries' })).toBeVisible()
  await page.goBack()
  await arrived(page, 'Overview')

  view = await tab(page, 'Transactions')
  await view.getByRole('searchbox').fill('saravana')
  await expect(page).toHaveURL(/q=saravana/)
  await tab(page, 'Overview')
  view = await tab(page, 'Transactions')
  await expect(view.getByRole('searchbox')).toHaveValue('saravana')
  view = await tab(page, 'Overview')
  await view.getByRole('link', { name: /^Groceries/ }).first().click()
  view = await arrived(page, 'Transactions')
  await expect(view.getByRole('searchbox')).toHaveValue('')
  await expect(view.getByRole('button', { name: 'Remove filter Groceries' })).toBeVisible()
  expect(problems).toEqual([])
})
test('an add link opens a part-filled entry and saves nothing by itself', async ({ page }) => {
  const problems = watch(page)
  await setUp(page)
  await page.goto('/?link=' + encodeURIComponent('ledgerly://add?amount=349&note=Lunch with team'))
  const d = await dialog(page, 'Add transaction')
  await expect(d.locator('#entry-amount')).toHaveValue('349')
  await expect(d.getByLabel('Note')).toHaveValue('Lunch with team')
  await expect(d.getByRole('radio', { name: 'UPI' })).toBeChecked()
  await expect(shown(page).getByTestId('available')).toHaveText('₹50,000')
  await d.locator('label', { hasText: 'Dining' }).click()
  await d.getByRole('button', { name: 'Save expense' }).click()
  await closed(page)
  await expect(shown(page).getByTestId('available')).toHaveText('₹49,651')
  expect(problems).toEqual([])
})
