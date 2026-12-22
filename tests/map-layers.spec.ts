import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

test('Czech view loads compact borders and retries only a failed optional layer', async ({ page }) => {
  const requests: string[] = []
  page.on('request', request => {
    if (request.url().includes('/maps/')) requests.push(request.url().split('/').pop()!)
  })
  await page.route('**/maps/rivers.geojson', route => route.abort(), { times: 1 })
  await page.goto('./#/map')
  const map = page.locator('.map-panel')
  await expect(map.locator('.leaflet-overlay-pane path:not([d="M0 0"])').first()).toBeVisible()
  await expect(map.getByRole('status')).toContainText('Některé mapové vrstvy')
  expect(requests).toContain('central-europe.geojson')
  expect(requests).not.toContain('countries.geojson')
  await map.getByRole('button', { name: 'Načíst znovu' }).click()
  await expect(map.getByText(/Některé mapové vrstvy/)).toHaveCount(0)
  expect(requests.filter(path => path === 'rivers.geojson')).toHaveLength(2)
  expect(requests.filter(path => path === 'czech-districts.geojson')).toHaveLength(1)
  await page.getByLabel('Výchozí oblast mapy').selectOption('WORLD')
  await expect.poll(() => requests.includes('countries.geojson')).toBe(true)
})

test('destination lookup recovers without retyping and supports aliases with country filters', async ({ page }) => {
  const snapshot = JSON.parse(readFileSync('dist/api/v1/dashboard.json', 'utf8'))
  const stamp = snapshot.status.generated_at
  await page.clock.setFixedTime(new Date(Date.parse(stamp) + 2_000))
  const event = { ...snapshot.events[0], country: 'CZ', category: 'internal-security', official_warning: true,
    geometry: null, published_at: stamp, title: 'Testovaná výstraha' }
  const alert = { ...snapshot.alerts[0], event_id: event.event_id, country: 'CZ', warning: {
    ...snapshot.alerts[0].warning, state: 'issued', valid_from: stamp, valid_until: null,
    region_ids: ['CZ051', 'CZ080'], district_ids: [],
  } }
  await page.route('**/api/v1/dashboard.json', route => route.fulfill({ json: { ...snapshot, events: [event], alerts: [alert] } }))
  await page.route('**/maps/destinations.json', route => route.abort(), { times: 1 })
  await page.goto('./#/map')
  await expect(page.locator('.map-pin-warning')).toHaveCount(2)
  await page.getByRole('searchbox', { name: 'Cílové město' }).fill('Zhorelec, DE')
  const tools = page.locator('.map-radius-tools')
  await tools.getByRole('button', { name: 'Načíst znovu' }).click()
  await tools.getByRole('button', { name: 'Görlitz Německo' }).click()
  await expect(page.locator('.map-pin-warning')).toHaveCount(1)
  for (const country of ['Česko', 'Německo', 'Polsko']) {
    await expect(page.locator('.map-radius-coverage').getByText(country, { exact: true })).toBeVisible()
  }
})

test('mobile basemap labels stay apart and inside the frame', async ({ page }) => {
  await page.goto('./#/cz')
  const border = page.locator('.leaflet-overlay-pane path[stroke="#6393AA" i]').first()
  await expect(border).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  const relativeWidth = () => border.evaluate(node =>
    node.getBoundingClientRect().width / node.closest('.map-frame')!.getBoundingClientRect().width)
  await expect.poll(relativeWidth).toBeLessThan(1)
  const labels = page.locator('.carto-city, .carto-country')
  await expect(page.locator('.carto-capital').filter({ hasText: 'Praha' })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await expect.poll(() => labels.evaluateAll(elements => {
    const map = document.querySelector('.map-frame')!.getBoundingClientRect()
    const boxes = elements.filter(el => getComputedStyle(el).visibility !== 'hidden')
      .map(el => el.getBoundingClientRect())
    return boxes.length > 1 && boxes.every((box, i) =>
      box.left >= map.left && box.top >= map.top && box.right <= map.right && box.bottom <= map.bottom &&
      !boxes.slice(i + 1).some(other => box.left < other.right && box.right > other.left &&
        box.top < other.bottom && box.bottom > other.top))
  })).toBe(true)
  await page.getByRole('button', { name: 'Přiblížit mapu' }).click()
  await expect.poll(relativeWidth).toBeGreaterThan(1)
  await page.setViewportSize({ width: 375, height: 844 })
  await expect.poll(relativeWidth).toBeGreaterThan(1)
  await page.getByRole('button', { name: 'Vrátit do výchozí oblasti' }).click()
  await expect.poll(relativeWidth).toBeLessThan(1)
})
