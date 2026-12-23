import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import type { Dataset } from '../frontend/src/types/data'

const snapshot: Dataset = JSON.parse(readFileSync('dist/api/v1/dashboard.json', 'utf8'))
const now = '2026-12-22T13:00:00Z'

test('a stale record remains visible for review after a successful feed check', async ({ page }) => {
  const sources = snapshot.sources.map(source => source.connector === 'enabled' ? {
    ...source, availability: 'healthy', last_success_at: now, data_date: now.slice(0, 10),
    data_updated_at: source.id === 'srti' ? '2026-09-13T04:05:25Z' : now,
  } : source)
  await page.clock.setFixedTime(new Date(now))
  await page.route('**/api/v1/dashboard.json', route => route.fulfill({ json: {
    ...snapshot, sources, status: { ...snapshot.status, generated_at: now, last_successful_update: now },
  } }))
  await page.goto('./')
  const pill = page.locator('.topbar .live-status')
  await expect(pill).toHaveAttribute('href', '#/sources?filter=issues')
  await page.locator('.quick-filters').getByRole('button', { name: 'Doprava' }).click()
  await expect(page.locator('.coverage-links a[href="https://zelenavlna.rozhlas.cz/"]')).toBeVisible()
  await pill.click()
  await expect(page.locator('.source-list > li')).toHaveCount(1)
  await expect(page.locator('.source-issue')).toContainText('ŘSD')
  await expect(page.locator('.source-issue')).toContainText('Nejnovější údaj')
  await expect(page.locator('.source-issue a[href="https://mapy.com/cs/dopravni"]')).toBeVisible()
  await page.getByRole('button', { name: 'Všechny zdroje' }).click()
  await expect(page).toHaveURL(/#\/sources$/)
  await expect(page.locator('.source-list > li')).toHaveCount(sources.length)
  await page.goto('./#/sources?filter=media&q=CNN')
  await expect(page.getByRole('combobox', { name: 'Zdroje' })).toHaveValue('media')
  await expect(page.locator('.source-list > li')).toHaveCount(1)
  await expect(page.locator('.source-list')).toContainText('CNN')
})

test('links to official warnings, measurements and the accreditation register survive missing data', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.clock.setFixedTime(new Date(now))
  await page.route('**/api/v1/dashboard.json', route => route.fulfill({ json: {
    ...snapshot, sources: snapshot.sources.map(source => source.id === 'chmi-cap' ? { ...source, availability: 'error' } : source),
    status: { ...snapshot.status, accreditation: { last_attempt_at: now, available: false, url: null } },
  } }))
  await page.goto('./#/alerts?scope=CZ')
  await expect(page.getByRole('link', { name: 'Výstrahy ČHMÚ' })).toHaveAttribute('href', 'https://vystrahy-cr.chmi.cz/')
  await page.goto('./#/alerts?scope=DE')
  await expect(page.getByRole('link', { name: /Výstrahy v Německu/ })).toHaveAttribute('href', 'https://warnung.bund.de/meldungen')
  await expect(page.getByRole('link', { name: /MeteoAlarm/ })).toBeVisible()
  await page.goto('./#/szs')
  await expect(page.getByRole('link', { name: 'Poslední známý odkaz na PDF' })).toHaveAttribute('href', /^https:\/\/mv\.gov\.cz\/documents\//)
  await page.route('**/api/v1/radiation.json', route => route.fulfill({ status: 503 }))
  await page.goto('./#/radiation')
  await expect(page.locator('[role=status] a[href^="https://sujb.gov.cz/aplikace/monras/"]').first()).toBeVisible()
  await expect(page.locator('[role=status] a[href="https://rmu.suro.cz/vysledky-mereni"]')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('source links and retry remain available if the initial snapshot fails', async ({ page }) => {
  await page.route('**/api/v1/dashboard.json', route => route.fulfill({ status: 503 }))
  await page.goto('./')
  await expect(page.getByRole('button', { name: 'Načíst znovu' })).toBeVisible()
  const check = page.getByRole('link', { name: 'Výstrahy ČHMÚ' })
  await expect(check).toHaveAttribute('href', 'https://vystrahy-cr.chmi.cz/')
  await expect(check).toHaveAttribute('rel', 'noopener noreferrer')
  await expect(page.getByRole('link', { name: /Zelená vlna/ })).toBeVisible()
  await page.route('**/api/v1/dashboard.json', route => route.fulfill({ json: snapshot }))
  await page.getByRole('button', { name: 'Načíst znovu' }).click()
  await expect(page.locator('.metrics-grid')).toBeVisible()
})
