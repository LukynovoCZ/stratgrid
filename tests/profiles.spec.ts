import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import type { Dataset, MediaMention } from '../frontend/src/types/data'

const snapshot: Dataset = JSON.parse(readFileSync('dist/api/v1/dashboard.json', 'utf8'))
const now = '2026-12-23T12:00:00Z'

test('the default view and each focus mode keep separate category choices across reloads', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 })
  await page.addInitScript(() => {
    const key = 'stratgrid.preferences.v1'
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      categoryDefaultsVersion: 1, hiddenCategories: ['weather-warnings', 'transport', 'hybrid-threats'],
      region: 'CZ010', district: '', scope: 'CZ', theme: 'light', sources: ['nukib'],
    }))
  })
  await page.goto('./')
  const modes = page.locator('.focus-modes')
  const weather = page.locator('.quick-filters').getByRole('button', { name: 'Počasí' })
  const traffic = page.locator('.quick-filters').getByRole('button', { name: 'Doprava' })
  await expect(weather).toHaveAttribute('aria-pressed', 'false')
  await modes.getByText('Na cestě').click()
  await expect(weather).toHaveAttribute('aria-pressed', 'true')
  await expect(traffic).toHaveAttribute('aria-pressed', 'true')
  await traffic.click()
  await modes.getByText('Nepokoje').click()
  await expect(weather).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('.media-coverage')).not.toContainText('Jádro a radiace')
  await page.reload()
  await expect(modes.getByText('Nepokoje')).toHaveAttribute('aria-pressed', 'true')
  await modes.getByText('Na cestě').click()
  await expect(traffic).toHaveAttribute('aria-pressed', 'false')
  await expect(weather).toHaveAttribute('aria-pressed', 'true')
  await page.locator('.profile-actions a[href^="#/map"]').click()
  await page.getByText('Zpět na můj výběr').click()
  await expect(page.locator('.active-profile')).toHaveCount(0)
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('stratgrid.preferences.v1')!))
  expect(stored.hiddenCategories).toEqual(['weather-warnings', 'transport', 'hybrid-threats'])
  expect(stored.sources).toEqual(['nukib'])
  expect(stored.region).toBe('CZ010')
  expect(stored.theme).toBe('light')
})

test('dashboard counts open the same set of review links and keep read marks for the current edition only', async ({ page }) => {
  const article: MediaMention = {
    id: 'm1', source_id: 'kurzy-news', countries: ['DE'], published_at: '2026-12-23T11:00:00Z',
    topics: [{ id: 'knife-attack', category: 'violent-crime', name: { cs: 'Nůž', en: 'Knife' } }],
    url: 'https://zpravy.kurzy.cz/sample', context: [{ cs: 'Berlín', en: 'Berlin' }], verification_status: 'UNVERIFIED',
  }
  await page.clock.setFixedTime(new Date(now))
  await page.route('**/api/v1/dashboard.json', route => route.fulfill({ json: {
    ...snapshot, media: [article], events: [], alerts: [], status: { ...snapshot.status, generated_at: now },
  } }))
  await page.goto('./#/overview')
  const unread = page.locator('a.metric[href*="reviewed=0"]')
  await expect(unread.locator('.metric-value')).toHaveText('1')
  await expect(page.locator('.latest-panel .media-context')).toHaveText(/Berlín/)
  const counts = page.locator('.media-coverage a[href*="topic=knife-attack"]')
  await expect(counts).toHaveText(['1', '1', '1'])
  await page.locator('.latest-panel .review-button').click()
  await expect(unread.locator('.metric-value')).toHaveText('0')
  await page.reload()
  await expect(unread.locator('.metric-value')).toHaveText('0')
  await counts.nth(1).click()
  await expect(page).toHaveURL(/scope=DE&period=1&category=violent-crime&topic=knife-attack/)
  await expect(page.locator('.media-story')).toHaveCount(1)
  await expect(page.locator('.review-button')).toHaveAttribute('aria-pressed', 'true')
  article.published_at = now
  await page.reload()
  await expect(page.locator('.review-button')).toHaveAttribute('aria-pressed', 'false')
  await page.locator('.review-button').click()
  await page.goto('./#/settings')
  await page.getByRole('button', { name: 'Smazat označení přečtených zpráv' }).click()
  await page.getByRole('button', { name: 'Smazat', exact: true }).click()
  await expect(page.getByText('Označeno jako přečtené · 0')).toBeVisible()
})

test('radiation mode loads measured data only on demand and opens the trend for the selected station', async ({ page }) => {
  let requests = 0
  await page.setViewportSize({ width: 390, height: 840 })
  await page.clock.setFixedTime(new Date(now))
  await page.route('**/api/v1/radiation.json', route => {
    requests++
    return route.fulfill({ json: [{
      id: 'test-de', name: 'Test Berlin', source_id: 'bfs-odl', country: 'DE',
      geometry: { type: 'Point', coordinates: [13.41, 52.52] }, measured_at: now,
      dose_usv_h: 0.091, baseline_usv_h: null, review: false, source_url: 'https://example.org/station',
    }] })
  })
  await page.goto('./#/de')
  await expect(page.locator('.map-frame')).toBeVisible()
  expect(requests).toBe(0)
  await page.locator('.focus-modes').getByText('Radiace').click()
  const map = page.locator('.radiation-map')
  await expect(map.getByRole('button', { name: 'Německo', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(map.getByRole('group', { name: 'Německo', exact: true })).toContainText('91 nSv/h')
  await map.locator('.rad-map-marker[aria-label*="Test Berlin"]').first().click()
  await map.getByRole('button', { name: 'Zobrazit průběh za 24 h' }).click()
  await expect(page).toHaveURL(/#\/radiation\?station=test-de/)
  await expect(page.locator('.radiation-trend')).toContainText('Test Berlin')
  expect(requests).toBe(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
