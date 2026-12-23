import { expect, test } from '@playwright/test'

const key = 'stratgrid.savedPins.v1'

test('a saved border city and its radius can be recalled, edited and removed on both maps', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 820 })
  await page.goto('./#/map')
  await page.getByRole('searchbox', { name: 'Cílové město' }).fill('Zgorzelec')
  await page.getByRole('button', { name: 'Zgorzelec Polsko' }).click()
  await page.getByLabel('Poloměr').selectOption('200')
  await page.getByRole('button', { name: 'Uložit místo' }).click()
  const name = page.getByLabel('Název místa')
  await expect(name).toHaveValue('Zgorzelec, Polsko')
  await name.fill('  Hranice  ')
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBeNull()
  await page.getByRole('button', { name: 'Uložit · 200 km' }).click()
  const pins = page.getByRole('list', { name: 'Moje místa' })
  await expect(pins.locator('li')).toHaveCount(1)
  await page.goto('./#/radiation')
  await page.locator('.radiation-location summary').click()
  await expect(page.getByLabel('Poloměr')).toHaveValue('150')
  await pins.getByRole('button', { name: /Hranice.*200 km/ }).click()
  await expect(page.getByLabel('Poloměr')).toHaveValue('200')
  await expect(page.locator('.map-radius-circle')).toBeVisible()
  await page.getByLabel('Poloměr').selectOption('150')
  await page.getByRole('button', { name: 'Upravit místo' }).click()
  await name.fill('Pohraničí')
  await page.getByRole('button', { name: 'Uložit · 150 km' }).click()
  await expect(pins.locator('li')).toHaveCount(1)
  await page.goto('./#/map')
  await pins.getByRole('button', { name: /Pohraničí.*150 km/ }).click()
  for (const country of ['Česko', 'Polsko', 'Německo']) {
    await expect(page.locator('.map-radius-coverage').getByText(country, { exact: true })).toBeVisible()
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Odebrat špendlík' }).click()
  await pins.getByRole('button', { name: 'Smazat místo · Pohraničí' }).click()
  await expect(pins).toHaveCount(0)
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBeNull()
})

test('malformed or blocked storage cannot break pin placement or claim a successful save', async ({ page }) => {
  await page.addInitScript(key => {
    localStorage.setItem(key, JSON.stringify([
      null, { name: 'Bogus', coordinates: ['invalid', null], radiusKm: 150 },
      { name: 'Out of bounds', coordinates: [180, 90], radiusKm: 200 },
      { name: 'Invalid radius', coordinates: [50, 15], radiusKm: 10 },
    ]))
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (id, value) {
      if (id === key) throw new DOMException('Storage blocked', 'QuotaExceededError')
      write.call(this, id, value)
    }
  }, key)
  await page.goto('./#/map')
  const map = page.locator('.leaflet-container')
  await expect(map).toBeVisible()
  await page.getByRole('button', { name: 'Zapíchnout špendlík' }).click()
  await map.press('Enter')
  await page.getByRole('button', { name: 'Uložit místo' }).click()
  await page.getByLabel('Název místa').fill('Výlet')
  await page.getByRole('button', { name: 'Uložit · 150 km' }).click()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('nepodařilo uložit')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('list', { name: 'Moje místa' })).toHaveCount(0)
  await expect(page.locator('.map-radius-circle')).toBeVisible()
})
