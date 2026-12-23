import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Dataset, MediaMention } from '../frontend/src/types/data'

const snapshot: Dataset = JSON.parse(readFileSync('dist/api/v1/dashboard.json', 'utf8'))
const now = '2026-12-23T12:00:00Z'

function article(source_id: string, countries: string[], id: string, category = 'violent-crime', age = 0): MediaMention {
  const source = snapshot.sources.find(s => s.id === source_id)!
  return {
    id, source_id, url: new URL('/example/' + id, source.homepage).href, countries,
    published_at: new Date(Date.parse(now) - age * 3600000).toISOString(),
    topics: [{ id, category, name: { cs: id, en: id } }], verification_status: 'UNVERIFIED',
  }
}

test.beforeEach(async ({ page }) => {
  const sources = snapshot.sources.map(source => source.method === 'media-rss' ? {
    ...source, last_success_at: now, availability: 'healthy',
    data_updated_at: source.id === 'radio-leipzig' ? '2026-11-30T01:00:00Z' : now,
  } : source)
  const media = [
    article('kurzy-news', ['CZ'], 'fire', 'emergencies'),
    article('kurzy-news', [], 'weather', 'weather-warnings'),
    article('radio-leipzig', [], 'knife-attack'),
    article('berlin-police', ['DE'], 'firearm-attack'),
    article('global-voices-europe', ['CZ', 'DE'], 'cyber', 'cyber-security', 26),
    article('ukrainska-pravda', ['UA'], 'defence', 'defence', 250),
  ]
  await page.clock.setFixedTime(new Date(now))
  await page.route('**/api/v1/dashboard.json', route => route.fulfill({ json: {
    ...snapshot, media, sources, status: { ...snapshot.status, generated_at: now, last_successful_update: now },
  } }))
})

test('dashboard opens the correct country and direct links distinguish media from public institutions', async ({ page }) => {
  await page.goto('./#/de')
  await page.locator('.media-preview a[href^="#/media"]').click()
  await expect(page).toHaveURL(/#\/media\?scope=DE/)
  const reports = page.locator('.media-story')
  await expect(reports).toHaveCount(3)
  await expect(reports.first()).toHaveAttribute('href', 'https://www.radioleipzig.de/example/knife-attack')
  await expect(reports.first()).toHaveAttribute('rel', 'noopener noreferrer')
  await expect(page.locator('.media-warning a')).toHaveText('Radio Leipzig')
  await expect(page.locator('.media-byline .media-stale')).toHaveAttribute('href', '#/sources?q=radio-leipzig')
  await page.getByLabel('Jen se zmínkou').check()
  await expect(reports).toHaveCount(2)
  await page.getByLabel('Zdroj zprávy').selectOption('primary')
  await expect(reports).toHaveCount(1)
  await expect(reports).toContainText('firearm-attack')
  await page.getByLabel('Zdroj zprávy').selectOption('global-voices-europe')
  await page.getByLabel('Období', { exact: true }).selectOption('1')
  await expect(page.getByLabel('Zdroj zprávy')).toHaveValue('global-voices-europe')
  await expect(reports).toHaveCount(0)
  await expect(page.locator('.media-links')).toContainText('MDR')
  await page.getByRole('button', { name: 'Česká republika' }).click()
  await expect(reports).toHaveCount(1)
  await expect(page.locator('.media-links')).toContainText('Blesk.cz')
  await page.getByLabel('Zahrnout skryté').check()
  await expect(reports).toHaveCount(2)
  await page.getByRole('button', { name: 'Evropa' }).click()
  await page.getByLabel('Období', { exact: true }).selectOption('30')
  await expect(reports).toHaveCount(6)
  await expect(page.locator('.media-links')).toContainText('CNN')
})

test('crime links preserve incident and publisher filters on mobile and the page is accessible', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('./#/crime?scope=DE')
  await page.getByLabel('Typ zdroje').selectOption('secondary')
  await page.getByLabel('Typ incidentu').selectOption('knife-attack')
  await expect(page.locator('.media-preview .media-story')).toHaveCount(1)
  await page.locator('.media-preview a[href^="#/media"]').click()
  await expect(page.getByLabel('Typ incidentu')).toHaveValue('knife-attack')
  await expect(page.getByLabel('Zdroj zprávy')).toHaveValue('secondary')
  await expect(page.locator('.media-story')).toHaveCount(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  const audit = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(audit.violations).toEqual([])
})
