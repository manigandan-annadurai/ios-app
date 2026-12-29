import { expect, test } from '@playwright/test'
import { signInDemo, watchErrors } from './helpers.js'

const PAGES = ['/', '/transactions', '/accounts', '/budgets', '/bills', '/goals', '/owed', '/reports', '/summary', '/settings']
for (const [width, height, scheme] of [[390, 844, 'light'], [768, 1024, 'light'], [1440, 900, 'light'], [1440, 900, 'dark'], [390, 844, 'dark']]) {
  test(`no clipping or overflow at ${width}px, ${scheme}`, async ({ page }) => {
    const errors = watchErrors(page)
    await page.emulateMedia({ colorScheme: scheme })
    await page.setViewportSize({ width, height })
    await signInDemo(page)
    const card = await page.evaluate(async () => (await (await fetch('/api/v1/accounts')).json()).find(a => a.type === 'credit').id)
    for (const path of [...PAGES, `/accounts/${card}`]) {
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page.getByRole('status', { name: 'Loading' })).toHaveCount(0)
      await page.waitForLoadState('networkidle')
      const problems = await page.evaluate(() => {
        const found = document.documentElement.scrollWidth > innerWidth ? [`page is ${document.documentElement.scrollWidth}px wide`] : []
        for (const el of document.querySelectorAll('main *')) {
          const r = el.getBoundingClientRect()
          if (r.width && r.right > innerWidth + 1 && !el.closest('.sr-only, svg')) found.push(`${el.tagName} ${el.textContent.slice(0, 30)}`)
        }
        return found.slice(0, 5)
      })
      expect(problems, path).toEqual([])
      const name = path === '/' ? 'overview' : path.startsWith('/accounts/') ? 'card' : path.slice(1)
      await page.screenshot({ path: `test-results/shots/${name}-${width}-${scheme}.png`, fullPage: true })
    }
    expect(errors).toEqual([])
  })
}
