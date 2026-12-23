import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import type { Dataset, MediaMention } from '../frontend/src/types/data'

const snapshot: Dataset = JSON.parse(readFileSync('dist/api/v1/dashboard.json', 'utf8'))
const now = '2026-12-23T12:00:00Z'

function article(source_id: string, countries: string[], id: string, category: string, topic: string): MediaMention {
  const source = snapshot.sources.find(s => s.id === source_id)!
  return {
    id, source_id, url: new URL('/example/' + id, source.homepage).href, countries,
    published_at: now, topics: [{ id: topic, category, name: { cs: topic, en: topic } }], verification_status: 'UNVERIFIED',
  }
}

test.beforeEach(async ({ page }) => {
  const media = [
    article('kurzy-news', ['PL'], 'n1', 'nuclear-safety', 'nuclear'),
    article('radio-leipzig', ['PL', 'DE'], 'u1', 'internal-security', 'unrest'),
    article('kurzy-news', ['CZ'], 'c1', 'violent-crime', 'knife-attack'),
    ...Array.from({ length: 22 }, (_, i) => article('berlin-police', ['DE'], 'c' + (i + 2), 'violent-crime', 'firearm-attack')),
  ]
  await page.addInitScript(() => {
    localStorage.setItem('stratgrid.preferences.v1', JSON.stringify({
      sources: ['kurzy-news', 'blesk'], categoryDefaultsVersion: 1, hiddenCategories: ['nuclear-safety'],
    }))
  })
  await page.clock.setFixedTime(new Date(now))
  await page.route('**/api/v1/dashboard.json', route => route.fulfill({ json: {
    ...snapshot, media, status: { ...snapshot.status, generated_at: now, last_successful_update: now },
  } }))
})

test('filters share a hash and temporarily reveal only the explicitly requested category', async ({ page }) => {
  await page.goto('./#/sources')
  await page.goto('./#/media?scope=EU&country=PL')
  const rows = page.locator('.media-story')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('unrest')
  await page.getByRole('button', { name: 'Jádro a radiace' }).click()
  await expect(page.locator('.media-temporary')).toBeVisible()
  await expect(rows.first()).toContainText('nuclear')
  await page.getByLabel('Zdroj zprávy').selectOption('favorites')
  await expect(page.locator('.media-links a')).toHaveCount(1)
  await expect(page.locator('.media-links a')).toContainText('Blesk')
  await expect(page).toHaveURL(/scope=EU.*topic=nuclear.*origin=favorites.*country=PL/)
  await page.reload()
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('nuclear')
  await page.getByRole('button', { name: 'Zrušit filtry' }).click()
  await expect(page.locator('.media-temporary')).toHaveCount(0)
  await expect(rows.first()).toContainText('unrest')
  await page.goBack()
  await expect(page).toHaveURL(/#\/sources$/)
})

test('unread mode marks only visible results and the mobile shortcut leaves the hash intact', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 })
  await page.goto('./#/media?scope=EU&country=bad&topic=invalid&publisher=missing&period=-1')
  await expect(page.getByLabel('Období', { exact: true })).toHaveValue('7')
  await page.getByLabel('Země zmíněná v titulku').selectOption('DE')
  await page.getByRole('button', { name: 'Násilí', exact: true }).click()
  await page.getByLabel('Jen nepřečtené').check()
  await expect(page).toHaveURL(/scope=EU&category=violent-crime&period=7&country=DE&reviewed=0$/)
  const rows = page.locator('.media-story')
  await expect(rows).toHaveCount(20)
  await page.locator('.media-mark-visible').click()
  await expect(rows).toHaveCount(2)
  await page.reload()
  await expect(rows).toHaveCount(2)
  const hash = page.url()
  await page.getByRole('button', { name: /Přímé odkazy/ }).click()
  await expect(page.locator('.media-manual')).toBeFocused()
  await page.getByRole('button', { name: 'K filtrům' }).click()
  await expect(page.locator('.media-controls')).toBeFocused()
  await expect(page).toHaveURL(hash)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
