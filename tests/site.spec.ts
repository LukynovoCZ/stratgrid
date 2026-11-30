import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { Dataset } from '../frontend/src/types/data'

const snapshot: Dataset = JSON.parse(readFileSync('dist/api/v1/dashboard.json', 'utf8'))

async function open(page: Page, route = '') {
  await page.clock.setFixedTime(new Date(Date.parse(snapshot.status.generated_at) + 2000))
  await page.goto('./' + route)
  await expect(page.locator('h1')).toBeVisible()
}

test('production build serves under a project subpath with data, district geometry and source links', async ({ page, request }) => {
  const failures: string[] = []
  page.on('pageerror', error => failures.push(error.message))
  await open(page)
  await expect(page.getByRole('heading', { name: 'Situační přehled' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Situační mapa' })).toBeVisible()
  await expect(page.locator('.leaflet-overlay-pane path:not([d="M0 0"])').first()).toBeVisible()
  if (process.env.STRATGRID_CAPTURE_DIR) await page.screenshot({
    path: join(process.env.STRATGRID_CAPTURE_DIR, 'stratgrid-desktop.png'), animations: 'disabled',
  })
  await page.getByRole('button', { name: 'Mapové vrstvy' }).click()
  await expect(page.getByRole('checkbox', { name: 'Hranice okresů' })).toBeChecked()
  await page.getByRole('checkbox', { name: 'Hranice okresů' }).uncheck()
  await page.getByRole('button', { name: 'Mapové vrstvy' }).click()
  await page.getByRole('button', { name: 'Přiblížit mapu' }).click()
  await page.getByRole('button', { name: 'Vrátit do výchozí oblasti' }).click()
  const events = snapshot.events.filter(event => event.country === 'CZ')
  if (events.length) {
    await page.locator('.latest-panel .news-row').first().click()
    await expect(page.getByRole('dialog', { name: 'Detail události' })).toBeVisible()
    await expect(page.locator('.modal .citation-list a').first()).toHaveAttribute('href', /^https:\/\//)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  for (const path of ['api/v1/status.json', 'api/v1/regions.json', 'alerts.xml', 'manifest.webmanifest', 'sw.js']) {
    expect((await request.get('./' + path)).ok()).toBeTruthy()
  }
  expect(failures).toEqual([])
})

test('desktop routes, full-text archive, alerts, local settings and English controls', async ({ page }) => {
  await open(page)
  await page.getByRole('navigation').getByRole('link', { name: 'Archiv', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Archiv', exact: true })).toBeVisible()
  await page.getByRole('textbox', { name: 'Vyhledat události' }).fill('unlikelynonexistentquery')
  await expect(page.getByText('Pro zvolené filtry nejsou dostupné žádné záznamy.')).toBeVisible()
  await page.getByRole('button', { name: 'Zrušit filtry' }).click()
  await page.getByRole('button', { name: 'Časová osa' }).click()
  await page.getByRole('navigation').getByRole('link', { name: 'Výstrahy', exact: true }).click()
  await page.getByRole('button', { name: 'Nadcházející' }).click()
  await expect(page.getByRole('link', { name: 'Odebírat RSS' })).toHaveAttribute('href', './alerts.xml')
  await page.getByRole('navigation').getByRole('link', { name: 'Briefing', exact: true }).click()
  await page.getByRole('button', { name: 'Týdenní briefing' }).click()
  await expect(page.getByRole('heading', { name: 'Použité zdroje' })).toBeVisible()
  await page.getByRole('navigation').getByRole('link', { name: 'Nastavení', exact: true }).click()
  await page.getByLabel('Jazyk').selectOption('en')
  await page.getByLabel('Appearance').selectOption('light')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible()
  await page.keyboard.press('Control+k')
  await expect(page.getByRole('dialog', { name: 'Search events' })).toBeVisible()
})

test('mobile navigation and map filters fit a 390 px viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  await expect(page.getByRole('heading', { name: 'Situační přehled' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  if (process.env.STRATGRID_CAPTURE_DIR) {
    await expect(page.locator('.leaflet-overlay-pane path:not([d="M0 0"])').first()).toBeVisible()
    await page.screenshot({ path: join(process.env.STRATGRID_CAPTURE_DIR, 'stratgrid-mobile.png'), animations: 'disabled' })
  }
  await page.getByRole('button', { name: 'Nabídka', exact: true }).click()
  await page.getByRole('dialog').getByRole('link', { name: 'Mapa', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Mapa', exact: true })).toBeVisible()
  await page.getByLabel('Výchozí oblast mapy').selectOption('EU')
  await page.getByLabel('Kategorie', { exact: true }).selectOption('weather-warnings')
  await expect(page.getByRole('heading', { name: /Záznamy ve vybrané oblasti/ })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('a specific country combines with area and category filters', async ({ page }) => {
  const otherCountry = snapshot.events.find(event => event.country && event.country !== 'CZ')?.country
  expect(otherCountry).toBeTruthy()
  const expected = snapshot.events.filter(event => event.country === otherCountry)
  await open(page, '#/archive')
  await page.getByLabel('Země', { exact: true }).selectOption(otherCountry!)
  await page.getByLabel('Období', { exact: true }).selectOption('0')
  await expect(page.getByRole('heading', { name: 'Počet záznamů · ' + expected.length })).toBeVisible()
  await expect(page.getByLabel('Kraj', { exact: true })).toHaveCount(0)
  await page.getByLabel('Země', { exact: true }).selectOption('CZ')
  await page.getByLabel('Kategorie', { exact: true }).selectOption('transport')
  await expect(page.getByLabel('Okres', { exact: true })).toBeVisible()
  await page.getByLabel('Zdroj', { exact: true }).selectOption('srti')
  const traffic = snapshot.events.filter(event => event.country === 'CZ' && event.category === 'transport' &&
    event.sources.some(source => source.source_id === 'srti'))
  expect(traffic.length).toBeGreaterThan(0)
  await expect(page.getByRole('heading', { name: 'Počet záznamů · ' + traffic.length })).toBeVisible()
  const trafficSource = snapshot.sources.find(source => source.id === 'srti')
  if (trafficSource?.availability === 'stale' && trafficSource.data_updated_at) {
    await expect(page.getByRole('status').filter({ hasText: 'Data ŘSD / NDIC jsou neaktuální' })).toBeVisible()
  }
  await page.locator('.event-list button.event-title').first().click()
  await expect(page.getByRole('dialog').locator('.citation-list a').first()).toHaveAttribute('href', /^https:\/\/lod\.tamtamresearch\.com\//)
  await page.keyboard.press('Escape')
  await page.getByRole('navigation').getByRole('link', { name: 'Mapa', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Mapa', exact: true })).toBeVisible()
  await page.getByLabel('Země', { exact: true }).selectOption(otherCountry!)
  await expect(page.getByLabel('Země', { exact: true })).toHaveValue(otherCountry!)
  await page.getByLabel('Období', { exact: true }).selectOption('0')
  await expect(page.getByRole('heading', { name: 'Záznamy ve vybrané oblasti · ' + expected.length })).toBeVisible()
})

test('axe finds no WCAG A or AA violations in the dark and light dashboard', async ({ page }) => {
  await open(page)
  await expect(page.locator('.leaflet-overlay-pane path:not([d="M0 0"])').first()).toBeVisible()
  const builder = () => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
  expect((await builder().analyze()).violations).toEqual([])
  await page.getByRole('button', { name: 'Přepnout na světlý režim' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  expect((await builder().analyze()).violations).toEqual([])
})

test.describe('PWA', () => {
  test.use({ serviceWorkers: 'allow' })

  test('reopens the dashboard and vector basemap offline after installation', async ({ page, context }) => {
    await open(page)
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
    await context.setOffline(true)
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Situační přehled' })).toBeVisible()
    await expect(page.locator('.leaflet-overlay-pane path:not([d="M0 0"])').first()).toBeVisible()
  })
})
