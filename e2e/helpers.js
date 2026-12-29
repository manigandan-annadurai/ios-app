import { expect } from '@playwright/test'

export async function signUp(page, { balance = '50000' } = {}) {
  await page.goto('/register')
  await page.getByLabel('Name', { exact: true }).fill('Ravi Kumar')
  await page.getByLabel('Email').fill(`${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password', { exact: true }).fill('a quiet river stone')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { name: 'When do you get paid?' })).toBeVisible()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByLabel('Balance today').fill(balance)
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Finish without commitments' }).click()
  await expect(page.getByRole('heading', { name: 'Overview', level: 1 })).toBeVisible()
}
export async function signInDemo(page) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(process.env.DEMO_EMAIL || 'demo@ledgerly.example')
  await page.getByLabel('Password', { exact: true }).fill(process.env.DEMO_PASSWORD || 'demo-ledger-local')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByTestId('available')).toBeVisible()
}
export function watchErrors(page) {
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => m.type() === 'error' && errors.push(m.text()))
  return errors
}
