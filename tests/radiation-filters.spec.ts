import { expect, test } from '@playwright/test'
import type { RadiationStation } from '../frontend/src/types/data'

const observed = '2026-12-05T13:00:00Z'
function sample(id: string, country: string, source_id: string, coordinates: [number, number]): RadiationStation {
  return {
    id, name: id, country, source_id, geometry: { type: 'Point', coordinates }, measured_at: observed,
    dose_usv_h: 0.095, baseline_usv_h: null, validated: null, review: false, source_url: 'https://example.org/station',
  }
}

test('radiation retries invalid data and shares age and radius filters across the map, summaries and station list', async ({ page }) => {
  const fixtures = [
    sample('Drážďany', 'DE', 'bfs-odl', [13.73832, 51.05089]),
    sample('Vratislav', 'PL', 'paa-radiation', [17.03006, 51.10286]),
    sample('Berlín', 'DE', 'bfs-odl', [13.41053, 52.52437]),
    { ...sample('Starší', 'CZ', 'sujb-monras', [15.2, 50.2]), measured_at: '2026-12-05T09:00:00Z' },
  ]
  let requests = 0
  await page.clock.setFixedTime(new Date(observed))
  await page.route('**/api/v1/radiation.json', route => route.fulfill({ json: ++requests === 1 ? [{}] : fixtures }))
  await page.goto('./#/radiation')
  const map = page.getByRole('region', { name: 'Radiační mapa Evropy a Ruska' })
  await map.getByRole('button', { name: 'Načíst znovu' }).click()
  const readings = page.locator('.radiation-readings')
  await expect(readings.locator('li')).toHaveCount(4)
  const search = page.getByRole('searchbox', { name: 'Vyhledat stanici' })
  await search.fill('drazdany')
  await expect(readings.locator('li')).toHaveCount(1)
  await expect(readings).toContainText('Drážďany')
  await search.clear()
  const country = page.getByRole('region', { name: 'Radiační měření', exact: true }).getByRole('combobox')
  await country.selectOption('DE')
  await expect(readings.locator('li')).toHaveCount(2)
  await country.selectOption('')
  await map.getByLabel('Zobrazit starší měření').uncheck()
  await expect(readings.locator('li')).toHaveCount(3)
  await expect(map.getByRole('group', { name: 'Česko', exact: true })).not.toContainText('95 nSv/h')
  await map.getByText('Najít lokalitu', { exact: true }).click()
  await map.getByRole('searchbox', { name: 'Cílové město' }).fill('Zgorzelec')
  await map.getByRole('button', { name: 'Zgorzelec Polsko' }).click()
  await expect(readings.locator('li')).toHaveCount(2)
  await expect(readings).not.toContainText('Berlín')
  await expect(page.getByRole('region', { name: 'Měření v okolí špendlíku' }).locator('li')).toHaveCount(2)
  await map.getByLabel('Poloměr').selectOption('200')
  await expect(readings).toContainText('Berlín')
  await map.getByRole('button', { name: 'Odebrat špendlík' }).click()
  await map.getByLabel('Zobrazit starší měření').check()
  await expect(readings.locator('li')).toHaveCount(4)
  expect(requests).toBe(2)
})
