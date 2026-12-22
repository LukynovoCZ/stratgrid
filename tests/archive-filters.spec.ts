import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import type { Dataset, EventRecord } from '../frontend/src/types/data'

const snapshot: Dataset = JSON.parse(readFileSync('dist/api/v1/dashboard.json', 'utf8'))
const asOf = '2026-03-30T12:00:00Z'

function report(id: string, date: string): EventRecord {
  return {
    ...snapshot.events[0], event_id: id, title: id, country: 'CZ', category: 'internal-security',
    published_at: date, severity: 'LOW', revision_history: [],
  }
}

async function setup(page: Page, events: EventRecord[]) {
  await page.clock.setFixedTime(new Date(asOf))
  await page.route('**/api/v1/dashboard.json*', route => route.fulfill({ json: {
    ...snapshot, events, alerts: [], statistics: { ...snapshot.statistics, as_of: asOf },
    status: { ...snapshot.status, generated_at: asOf },
  } }))
}

test('Prague archive dates include both ends of a DST day and reset pagination', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const events = [
    report('Před půlnocí', '2026-03-28T22:59:59Z'),
    report('Na začátku dne', '2026-03-28T23:00:00Z'),
    report('Na konci dne', '2026-03-29T21:59:59Z'),
    ...Array.from({ length: 60 }, (_, i) => report('Další den ' + i, '2026-03-29T22:00:00Z')),
  ]
  await setup(page, events)
  await page.goto('./#/archive')
  await page.getByRole('button', { name: 'Zobrazit další' }).click()
  await expect(page.locator('.event-row')).toHaveCount(40)
  await page.getByLabel('Od', { exact: true }).fill('2026-03-29')
  await expect(page.locator('.event-row')).toHaveCount(20)
  await page.getByLabel('Do', { exact: true }).fill('2026-03-29')
  await page.getByRole('button', { name: 'Časová osa' }).click()
  await expect(page.locator('.timeline .event-title')).toHaveText(['Na konci dne', 'Na začátku dne'])
  await expect(page.locator('.timeline h3')).toHaveCount(1)
  await page.getByRole('button', { name: 'Zrušit filtry' }).click()
  await expect(page.getByRole('heading', { name: 'Počet záznamů · 63' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('news honors favorites and allows older reports to be found by publisher name', async ({ page }) => {
  const events = [
    report('Zpráva z dneška', '2026-03-30T10:00:00Z'),
    { ...report('Jiná kategorie', '2026-03-30T10:00:00Z'), category: 'violent-crime' },
    report('Budoucí datum', '2026-03-30T13:00:00Z'),
    { ...report('Skrytá doprava', '2026-03-30T10:00:00Z'), category: 'transport',
      sources: [{ ...snapshot.events[0].sources[0], source_id: 'srti' }] },
    { ...report('Starší informace', '2026-02-02T11:00:00Z'), sources: [{ ...snapshot.events[0].sources[0], source_id: 'srti' }] },
  ]
  await setup(page, events)
  await page.addInitScript(() => localStorage.setItem('stratgrid.preferences.v1',
    JSON.stringify({ categories: ['internal-security'] })))
  await page.goto('./#/news?period=1&favorites=1')
  await expect(page.locator('.event-title')).toHaveText(['Zpráva z dneška'])
  await page.getByLabel('Jen oblíbené').uncheck()
  await expect(page.locator('.event-title')).toHaveCount(2)
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('ŘSD')
  await expect(dialog.getByText('Starší informace', { exact: true })).toBeVisible()
  await expect(dialog.getByText('Skrytá doprava', { exact: true })).toHaveCount(0)
  await dialog.getByRole('link', { name: 'Všechny zprávy' }).click()
  await expect(page.getByLabel('Období', { exact: true })).toHaveValue('0')
  await expect(page.getByText('Starší informace', { exact: true })).toBeVisible()
})

test('trend totals and chart use identical rolling windows across a clock change', async ({ page }) => {
  const events = [
    report('Před obdobím', '2026-03-29T11:59:59Z'),
    report('Začátek', '2026-03-29T12:00:00Z'),
    report('Další den', '2026-03-30T10:00:00Z'),
    report('Mimo období', asOf),
  ]
  await setup(page, events)
  await page.goto('./#/trends')
  await page.getByLabel('Období', { exact: true }).selectOption('1')
  await expect(page.locator('.detail-grid dd').nth(0)).toHaveText('2')
  await expect(page.locator('.detail-grid dd').nth(1)).toHaveText('1')
  await expect(page.locator('.chart-table tbody td:last-child')).toHaveText(['1', '1'])
})
