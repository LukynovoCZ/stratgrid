import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import type { Dataset } from '../frontend/src/types/data'

const snapshot: Dataset = JSON.parse(readFileSync('dist/api/v1/dashboard.json', 'utf8'))

test('checks only status until the snapshot changes and retains data through an outage and partial rollout', async ({ page }) => {
  let dashboards = 0
  let probes = 0
  const next = new Date(Date.parse(snapshot.status.generated_at) + 60_000).toISOString()
  const latest = { ...snapshot.status, generated_at: next, last_successful_update: next }
  await page.route('**/api/v1/status.json', route => {
    probes++
    if (probes === 2) return route.fulfill({ status: 503 })
    return route.fulfill({ json: probes === 1 ? snapshot.status : latest })
  })
  await page.route('**/api/v1/dashboard.json', route => {
    dashboards++
    return route.fulfill({ json: dashboards < 3 ? snapshot : { ...snapshot, status: latest } })
  })
  await page.goto('./')
  const refresh = page.getByRole('button', { name: 'Zkontrolovat aktualizace' })
  const failed = page.getByText(/Aktualizace se nezdařila/)
  const stamp = page.locator('.last-updated time').first()
  await expect(page.getByRole('heading', { name: 'Situační přehled' })).toBeVisible()
  await refresh.click()
  await expect(page.getByText('Kontrola dokončena')).toBeAttached()
  expect(probes).toBe(1)
  expect(dashboards).toBe(1)
  await refresh.click()
  await expect(failed).toBeVisible()
  await expect(page.locator('.quick-filters')).toBeVisible()
  await refresh.click()
  await expect.poll(() => dashboards).toBe(2)
  await expect(refresh).toBeEnabled()
  await expect(failed).toBeVisible()
  await expect(stamp).not.toHaveAttribute('datetime', next)
  await refresh.click()
  await expect(stamp).toHaveAttribute('datetime', next)
  await expect(failed).toHaveCount(0)
  expect(dashboards).toBe(3)
})

test('quick filters persist and the map opens with the selected period on a narrow phone', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.clock.setFixedTime(new Date(Date.parse(snapshot.status.generated_at) + 10 * 86_400_000))
  await page.setViewportSize({ width: 320, height: 720 })
  await page.goto('./#/de')
  const quick = page.locator('.quick-filters')
  const weather = quick.getByRole('button', { name: 'Počasí' })
  const categories = quick.locator('[aria-haspopup="dialog"]')
  const total = snapshot.categories.length
  await expect(weather).toHaveAttribute('aria-pressed', 'false')
  await expect(categories).toContainText((total - 2) + '/' + total)
  await weather.click()
  await categories.click()
  const traffic = page.getByRole('dialog').getByRole('checkbox', { name: 'Doprava' })
  await traffic.check()
  await page.keyboard.press('Escape')
  await page.reload()
  await expect(weather).toHaveAttribute('aria-pressed', 'true')
  await expect(categories).toContainText(total + '/' + total)
  await page.getByRole('button', { name: /Zobrazit starší události/ }).click()
  await expect(page.locator('.map-preview-tools select')).toHaveValue('0')
  await expect(page.locator('.leaflet-marker-pane [aria-label*="Berlín"]').first()).toBeVisible()
  await page.locator('.map-preview-tools select').selectOption('30')
  await page.locator('.map-preview-tools a').click()
  await expect(page).toHaveURL(/#\/map\?scope=DE&period=30/i)
  await expect(page.locator('.map-full .leaflet-container')).toBeVisible()
  await page.setViewportSize({ width: 1024, height: 768 })
  await page.goto('./#/sources')
  await page.getByRole('searchbox', { name: 'Vyhledat zdroj' }).fill('cnn')
  await expect(page.locator('.source-list li')).toHaveCount(1)
  await expect(page.locator('.source-list')).toContainText('Bez automatického sběru')
  await page.locator('select').filter({ hasText: 'K prověření' }).selectOption('issues')
  await expect(page.locator('.source-list li')).toHaveCount(0)
  expect(errors).toEqual([])
})
