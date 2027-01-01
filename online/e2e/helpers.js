import { expect } from '@playwright/test'

export const EMAIL = 'priya@example.com', PASSWORD = 'mango trees in may'
export const START = 'When do you get paid?' // the first page of someone new
export const heading = (page, name) => expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
export const field = (page, name) => page.getByRole('textbox', { name, exact: true })
export const button = (page, name) => page.getByRole('button', { name, exact: true })
export const fits = async page => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'nothing is wider than the screen').toBeLessThanOrEqual(0)
export function watch(page) {
  const problems = []
  page.on('pageerror', e => problems.push(e.message))
  // Ionic keeps earlier pages alive but hidden, where a chart has no size and says so.
  page.on('console', m => ['error', 'warning'].includes(m.type()) && !/Failed to load resource|^The width\(0\) and height\(0\) of chart/.test(m.text()) && problems.push(m.text()))
  page.on('request', r => { if (!/^(http:\/\/localhost:519[68]|http:\/\/supabase\.test|data:|blob:)/.test(r.url())) problems.push(`outside request ${r.url()}`) })
  return problems
}
export async function nothingKept(page) {
  const kept = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]))
  expect(kept, 'no sign-in and no figures are kept in browser storage').not.toMatch(/token|priya|mango|paise|₹/i)
}
export async function signIn(page, password = PASSWORD, email = EMAIL) {
  await field(page, 'Email').fill(email)
  await field(page, 'Password').fill(password)
  await button(page, 'Sign in').click()
}
export const shown = page => page.locator('ion-router-outlet > .ion-page:not(.ion-page-hidden):not(.ion-page-invisible)')
export async function arrived(page, title) {
  await expect(shown(page)).toHaveCount(1)
  await expect(shown(page).locator('h1').first()).toHaveText(title)
  return shown(page)
}
export const tab = async (page, name, title = name) => { await page.locator('ion-tab-button', { hasText: name }).click(); return arrived(page, title) }
export async function more(page, name) {
  await page.locator('ion-tab-button', { hasText: 'More' }).click()
  await expect(shown(page)).toHaveCount(1)
  if (await shown(page).locator('h1').first().textContent() !== 'More') await page.locator('ion-tab-button', { hasText: 'More' }).click()
  await (await arrived(page, 'More')).getByRole('link', { name }).click()
  return arrived(page, name)
}
export const dialog = async (page, title) => { const d = page.locator('ion-modal.show-modal').last(); await expect(d.locator('ion-title')).toHaveText(title); await page.waitForTimeout(450); return d }
export const closed = page => expect(page.locator('ion-modal')).toHaveCount(0)
