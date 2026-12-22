import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import type { Dataset, EventRecord, RadiationArea, RadiationStation } from '../frontend/src/types/data'

const snapshot: Dataset = JSON.parse(readFileSync('dist/api/v1/dashboard.json', 'utf8'))

async function open(page: Page, route = '') {
  await page.clock.setFixedTime(new Date(Date.parse(snapshot.status.generated_at) + 2000))
  await page.goto('./' + route)
  await expect(page.locator('h1')).toBeVisible()
}

async function showAllCategories(page: Page) {
  await page.locator('.category-visibility-menu summary').click()
  await page.getByRole('button', { name: 'Zapnout všechny kategorie' }).click()
  await page.locator('.category-visibility-menu summary').click()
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
  const events = snapshot.events.filter(event => event.country === 'CZ' && !['weather-warnings', 'transport'].includes(event.category))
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
  await page.getByRole('navigation').getByRole('link', { name: 'Zdroje', exact: true }).click()
  await page.getByRole('combobox', { name: 'Zdroje', exact: true }).selectOption('link_only')
  const noticeboard = page.getByRole('link', { name: 'MUNIPOLIS – veřejná nástěnka ČR' })
  await expect(noticeboard).toHaveAttribute('href', 'https://vitejte.munipolis.cz/')
  await expect(noticeboard.locator('xpath=ancestor::li')).toContainText('Veřejný odkaz')
  await expect(page.getByRole('link', { name: /V OBRAZE|Statenice|Všeruby|Čížová/ })).toHaveCount(0)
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
  await showAllCategories(page)
  await page.getByLabel('Kategorie', { exact: true }).selectOption('weather-warnings')
  await expect(page.getByRole('heading', { name: /Záznamy ve vybrané oblasti/ })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('a specific country combines with area and category filters', async ({ page }) => {
  const otherCountry = snapshot.events.find(event => event.country && event.country !== 'CZ')?.country
  expect(otherCountry).toBeTruthy()
  const expected = snapshot.events.filter(event => event.country === otherCountry)
  await open(page, '#/archive')
  await showAllCategories(page)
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
    const trafficNotice = page.getByRole('status').filter({ hasText: 'Data ŘSD / NDIC jsou neaktuální' })
    await expect(trafficNotice).toBeVisible()
    await expect(trafficNotice.getByRole('link', { name: 'Dopravní mapa Policie ČR' }))
      .toHaveAttribute('href', 'https://policie.gov.cz/dopravni-informace/')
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

test('SZS lists accreditation links, historical assessed events and civil preparedness guides', async ({ page }) => {
  const checkedAt = new Date(Date.parse(snapshot.status.generated_at) - 13 * 24 * 3_600_000).toISOString()
  await page.route('**/api/v1/dashboard.json', route => route.fulfill({ json: {
    ...snapshot,
    status: { ...snapshot.status, accreditation: {
      url: null, last_attempt_at: checkedAt, last_checked_at: checkedAt, change_detected_at: null, available: true,
    } },
  } }))
  await open(page, '#/szs')
  await expect(page.getByRole('heading', { name: 'Stanovené zálohy státu' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Seznam držitelů akreditací/ }))
    .toHaveAttribute('href', /^https:\/\/mv\.gov\.cz\/documents\/seznamakreditovanychosob/)
  await expect(page.getByRole('link', { name: 'Evakuace', exact: true }))
    .toHaveAttribute('href', 'https://www.72h.gov.cz/cs/evakuace')
  await expect(page.getByRole('heading', { name: 'Stav seznamu akreditací' })).toBeVisible()
  await expect(page.getByText('Automatická kontrola oficiálního dokumentu Ministerstva vnitra jednou za 14 dní.')).toBeVisible()
  await expect(page.getByText('Aktuálnost seznamu ověř přímo u ministerstva.')).toHaveCount(0)
  const holders = page.getByRole('region', { name: 'Držitelé akreditací' }).getByRole('link')
  await expect(holders.first()).toHaveText('Česká zbrojovka a.s.')
  const ids = ['46345965', '07902328', '87544237', '08108269', '09899103', '07530757',
    '06489206', '16053591', '88672247', '08526532', '06271146']
  expect(await holders.evaluateAll(links => links.map(link => link.getAttribute('href'))))
    .toEqual(ids.map(ico => `https://ares.gov.cz/ekonomicke-subjekty?ico=${ico}`))
  const archive = page.getByRole('region', { name: 'Hodnocené střelby – archiv' })
  const confirmedDate = archive.locator('time[datetime="2024-03-23"]')
  await expect(confirmedDate.locator('..')).toContainText('Proběhlo')
  await expect(archive.locator('time[datetime="2026-11-15"]').locator('..')).toContainText('Vyhlášeno, konání nedoloženo')
  await expect(archive.locator('time[datetime="2025-11-02"]').locator('..')).toContainText('Proběhlo')
  await expect(archive.locator('.assessed-shooting-note')).toContainText('Nemám informace o pořádaných hodnocených střelbách')
  await expect(archive.locator('.assessed-shooting-note')).toContainText('DEFATAS, z.s.')
  await expect(archive.getByRole('heading', { name: 'DEFATAS, z.s.' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'LIGA LIBE · informace o spolku' })).toBeVisible()
})

test('Germany navigation and crime monitoring show country and source filters', async ({ page }) => {
  const events = snapshot.events.map(event => event.country === 'DE' ? { ...event, published_at: snapshot.status.generated_at } : event)
  await page.route('**/api/v1/dashboard.json', route => route.fulfill({ json: { ...snapshot, events } }))
  await open(page)
  const navigation = page.getByRole('navigation')
  const destinations = await navigation.getByRole('link').allTextContents()
  expect(destinations[destinations.indexOf('Česká republika') + 1]).toBe('Německo')
  await navigation.getByRole('link', { name: 'Německo', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Německo', exact: true })).toBeVisible()
  const germanMap = page.getByRole('region', { name: 'Situační mapa' })
  await expect(germanMap.getByRole('button', { name: 'Bavorsko · vyšetřování útoku nožem' })).toBeVisible()
  await germanMap.getByRole('button', { name: 'Berlín · policie vyšetřuje střelbu' }).click()
  await expect(page.getByRole('dialog')).toContainText('Berlín · policie vyšetřuje střelbu')
  await page.keyboard.press('Escape')
  await navigation.getByRole('link', { name: 'Násilná kriminalita', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Násilná kriminalita', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Německo', exact: true }).click()
  await page.getByLabel('Typ zdroje').selectOption('secondary')
  await page.getByLabel('Typ incidentu').selectOption('firearm-attack')
  await page.getByLabel('Období', { exact: true }).selectOption('0')
  const germanReport = page.getByRole('button', { name: 'Berlín · policie vyšetřuje střelbu' })
  await expect(germanReport).toBeVisible()
  await germanReport.click()
  const dialog = page.getByRole('dialog', { name: 'Detail události' })
  await expect(dialog.locator('.citation-list a')).toHaveCount(2)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Evropa', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Krakov · střelba se smrtelnými následky' })).toBeVisible()
})

test('dashboard highlights independent reporting growth and ignores syndicated volume', async ({ page }) => {
  const now = Date.parse(snapshot.status.generated_at)
  const base = snapshot.events[0]
  const article = base.sources[0]
  const cited = (id: string, origin: string | null, hoursAgo: number) => ({
    ...article, article_id: id, source_id: id, origin_group: origin,
    published_at: new Date(now - hoursAgo * 3_600_000).toISOString(),
  })
  const increase = { ...base, event_id: 'coverage-growth', country: 'DE', title: 'Testovací událost s nárůstem pokrytí', sources: [
    cited('editorial-a', 'origin-a', 1), cited('editorial-b', 'origin-b', 2), cited('editorial-c', 'origin-c', 3), cited('editorial-d', 'origin-d', 26),
  ] }
  const syndicated = { ...base, event_id: 'coverage-copies', country: 'DE', title: 'Testovací přebíraná zpráva', sources: [
    cited('copy-a', 'same-agency', 1), cited('copy-b', 'same-agency', 2), cited('copy-c', 'same-agency', 3), cited('copy-d', null, 4),
  ] }
  await page.route('**/api/v1/dashboard.json', route => route.fulfill({ json: { ...snapshot, events: [increase, syndicated] } }))
  await open(page, '#/de')
  const panel = page.locator('.coverage-surge-panel')
  await expect(panel.getByRole('heading', { name: 'Výrazný nárůst pokrytí' })).toBeVisible()
  await expect(panel.getByRole('button', { name: increase.title })).toBeVisible()
  await expect(panel).toContainText('3 (předtím 1)')
  await expect(panel.getByRole('button', { name: syndicated.title })).toHaveCount(0)
})

test('destination search and manual pins include both sides of the Polish–German border', async ({ page }) => {
  const pointEvent = (id: string, title: string, country: string, coordinates: [number, number] | null): EventRecord => ({
    ...snapshot.events[0], event_id: id, title, country, region: null, district: null,
    kind: 'news', official_warning: false, geographic_precision: coordinates ? 'municipality' : 'country',
    geometry: coordinates ? { type: 'Point', coordinates } : null, published_at: snapshot.status.generated_at,
    category: 'transport', severity: 'MEDIUM',
  })
  const events = [
    pointEvent('near-de', 'Dresden test record', 'DE', [13.73832, 51.05089]),
    pointEvent('near-pl', 'Wrocław test record', 'PL', [17.03006, 51.10286]),
    pointEvent('edge-de', 'Berlin test record', 'DE', [13.41053, 52.52437]),
    pointEvent('far-pl', 'Warsaw test record', 'PL', [21.01178, 52.22977]),
    pointEvent('unknown-pl', 'Poland test record without a location', 'PL', null),
  ]
  await page.route('**/api/v1/dashboard.json', route => route.fulfill({ json: { ...snapshot, events } }))
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, '#/map?country=PL')
  await showAllCategories(page)
  await expect(page.getByLabel('Země', { exact: true })).toHaveValue('PL')
  const city = page.getByRole('searchbox', { name: 'Cílové město' })
  await city.fill('Zgorzelec')
  await expect(page.getByRole('button', { name: 'Zgorzelec Polsko' })).toBeVisible()
  await city.press('Enter')
  await expect(page.getByRole('heading', { name: 'Záznamy v okolí špendlíku · 2' })).toBeVisible()
  const countries = page.locator('.map-radius-coverage')
  await expect(countries.getByText('Polsko', { exact: true })).toBeVisible()
  await expect(countries.getByText('Německo', { exact: true })).toBeVisible()
  await expect(countries.getByText('Česko', { exact: true })).toBeVisible()
  const rows = page.locator('.event-list')
  await expect(rows.getByText('Dresden test record')).toBeVisible()
  await expect(rows.getByText('Wrocław test record')).toBeVisible()
  await expect(rows.getByText('Berlin test record')).toHaveCount(0)
  await expect(page.locator('.map-radius-circle')).toBeVisible()
  await expect(page.locator('.map-destination-icon')).toBeVisible()
  await page.getByLabel('Poloměr').selectOption('200')
  await expect(rows.getByText('Berlin test record')).toBeVisible()
  await expect(rows.getByText('Warsaw test record')).toHaveCount(0)
  await expect(rows.getByText('Poland test record without a location')).toHaveCount(0)
  await page.getByLabel('Kategorie', { exact: true }).selectOption('weather-warnings')
  await expect(page.getByRole('heading', { name: 'Záznamy v okolí špendlíku · 0' })).toBeVisible()
  await page.getByLabel('Kategorie', { exact: true }).selectOption('')
  await page.getByRole('button', { name: 'Zapíchnout špendlík' }).click()
  const map = page.getByRole('region', { name: 'Situační mapa' })
  const bounds = await map.boundingBox()
  expect(bounds).not.toBeNull()
  await map.click({ position: { x: bounds!.width / 2, y: bounds!.height / 2 } })
  await expect(page.getByText(/Bod z mapy · 200 km/)).toBeVisible()
  await expect(countries.getByText('Německo', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.getByRole('button', { name: 'Odebrat špendlík' }).click()
  await expect(page.getByLabel('Země', { exact: true })).toHaveValue('PL')
  await expect(page.locator('.map-radius-circle')).toHaveCount(0)
  await city.fill('Zhorelec')
  await expect(page.getByRole('button', { name: 'Görlitz Německo' })).toBeVisible()
})

test('radiation is linked below alerts and shows stations by pin radius across the border', async ({ page }) => {
  const station = (id: string, name: string, country: string, coordinates: [number, number]): RadiationStation => ({
    id, name, country, source_id: 'bfs-odl', geometry: { type: 'Point', coordinates }, measured_at: snapshot.status.generated_at,
    dose_usv_h: 0.12, baseline_usv_h: 0.09, validated: true, review: false, source_url: 'https://example.org/station',
  })
  await page.route('**/api/v1/radiation.json', route => route.fulfill({ json: [
    station('near-de', 'Německá zkušební stanice', 'DE', [13.73832, 51.05089]),
    station('near-pl', 'Polská zkušební stanice', 'PL', [17.03006, 51.10286]),
    station('edge-de', 'Berlínská zkušební stanice', 'DE', [13.41053, 52.52437]),
  ] }))
  await open(page, '#/radiation')
  const nav = await page.getByRole('navigation').getByRole('link').allTextContents()
  expect(nav[nav.indexOf('Výstrahy') + 1]).toBe('Radiační měření')
  await expect(page.getByRole('heading', { name: 'Radiační měření', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Německá zkušební stanice' })).toBeVisible()
  await page.getByRole('link', { name: 'Otevřít mapu', exact: true }).click()
  const city = page.getByRole('searchbox', { name: 'Cílové město' })
  await city.fill('Zgorzelec')
  await expect(page.getByRole('button', { name: 'Zgorzelec Polsko' })).toBeVisible()
  await city.press('Enter')
  const readings = page.getByRole('region', { name: 'Radiační měření', exact: true })
  await expect(readings.getByRole('link', { name: 'Polská zkušební stanice' })).toBeVisible()
  await expect(readings.getByRole('link', { name: 'Německá zkušební stanice' })).toBeVisible()
  await expect(readings.getByRole('link', { name: 'Berlínská zkušební stanice' })).toHaveCount(0)
  await expect(page.locator('.map-radiation-station')).toHaveCount(2)
  await page.getByLabel('Poloměr').selectOption('200')
  await expect(readings.getByRole('link', { name: 'Berlínská zkušební stanice' })).toBeVisible()
  await page.getByRole('button', { name: 'Mapové vrstvy' }).click()
  await page.getByRole('checkbox', { name: 'Radiační měření' }).uncheck()
  await expect(readings).toHaveCount(0)
})

test('default weather and transport filters migrate old preferences and keep later changes', async ({ page }) => {
  const stamp = snapshot.status.generated_at
  const common = { ...snapshot.events[0], country: 'CZ', region: null, district: null, published_at: stamp }
  const events = [
    { ...common, event_id: 'weather-test', title: 'Počasí pro zkoušku filtru', category: 'weather-warnings' },
    { ...common, event_id: 'traffic-test', title: 'Doprava pro zkoušku filtru', category: 'transport' },
    { ...common, event_id: 'news-test', title: 'Bezpečnostní zpráva pro zkoušku filtru', category: 'internal-security' },
  ]
  await page.addInitScript(() => {
    const key = 'stratgrid.preferences.v1'
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ hiddenCategories: ['hybrid-threats'] }))
  })
  await page.route('**/api/v1/dashboard.json', route => route.fulfill({ json: { ...snapshot, events, alerts: [] } }))
  await open(page)
  await expect(page.getByRole('checkbox', { name: 'Meteorologické výstrahy' })).not.toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Doprava' })).not.toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Hybridní hrozby' })).not.toBeChecked()
  await page.getByRole('navigation').getByRole('link', { name: 'Zprávy', exact: true }).click()
  await expect(page.getByRole('button', { name: events[2].title })).toBeVisible()
  await expect(page.getByRole('button', { name: events[0].title })).toHaveCount(0)
  await expect(page.getByRole('button', { name: events[1].title })).toHaveCount(0)
  await page.reload()
  await page.locator('.category-visibility-menu summary').click()
  await expect(page.getByRole('checkbox', { name: 'Meteorologické výstrahy' })).not.toBeChecked()
  await page.getByRole('button', { name: 'Zapnout všechny kategorie' }).click()
  await expect(page.getByRole('button', { name: events[0].title })).toBeVisible()
  await expect(page.getByRole('button', { name: events[1].title })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: events[0].title })).toBeVisible()
})

test('European radiation starts in Czechia, retains older readings and offers a station trend', async ({ page }) => {
  const stamp = snapshot.status.generated_at
  const sample = (id: string, latitude: number, dose: number): RadiationStation => ({
    id, name: id, country: 'PL', source_id: 'paa-radiation', geometry: { type: 'Point', coordinates: [19, latitude] },
    measured_at: stamp, dose_usv_h: dose, baseline_usv_h: 0.06, validated: null, review: false,
    source_url: 'https://monitoring.paa.gov.pl/maps-portal/',
  })
  const areas: RadiationArea[] = [{
    id: 'ru-test', source_id: 'roshydromet-radiation', country: 'RU', bounds: [36, 54, 39, 56], measured_on: '2026-12-03',
    station_count: 7, median_usv_h: 0.10, min_usv_h: 0.06, max_usv_h: 0.15, source_url: 'https://www.rpatyphoon.ru/ecomonitoring/',
  }]
  await page.route('**/api/v1/radiation.json', route => route.fulfill({ json: [
    sample('Northern station', 54.3, 0.082), sample('Southern station', 50.2, 0.064),
    { ...sample('Old northern station', 54.2, 0.50), measured_at: '2026-11-28T15:00:00Z' },
    { ...sample('Česká zkušební stanice', 50.2, 0.12), country: 'CZ', source_id: 'sujb-monras', statistic: 'hourly-max',
      geometry: { type: 'Point', coordinates: [15.2, 50.2] } },
    { ...sample('Starší německá stanice', 51.05, 0.104), country: 'DE', source_id: 'bfs-odl',
      measured_at: new Date(Date.parse(stamp) - 4 * 3_600_000).toISOString(), geometry: { type: 'Point', coordinates: [13.74, 51.05] } },
    { ...sample('Finská zkušební stanice', 62, 0.11), country: 'FI', source_id: 'stuk-radiation', statistic: 'ten-minute-mean',
      geometry: { type: 'Point', coordinates: [25, 62] } },
  ] }))
  await page.route('**/api/v1/radiation_daily.json', route => route.fulfill({ json: areas }))
  await page.route('**/api/v1/radiation_history.json', route => route.fulfill({ json: {
    'Česká zkušební stanice': [[new Date(Date.parse(stamp) - 3_600_000).toISOString(), 0.115], [stamp, 0.12]],
  } }))
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page, '#/radiation')
  const overview = page.getByRole('region', { name: 'Radiační mapa Evropy a Ruska' })
  await expect(overview.getByRole('button', { name: 'Česko', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(overview.getByRole('group', { name: 'Polsko · sever' })).toContainText('82 nSv/h')
  await expect(overview.getByRole('group', { name: 'Polsko · jih' })).toContainText('64 nSv/h')
  await expect(overview.getByRole('group', { name: 'Česko' })).toContainText('120 nSv/h')
  await expect(overview.getByRole('group', { name: 'Česko' })).toContainText('hodinových maxim')
  const coverage = page.getByRole('region', { name: 'Měření podle zemí' })
  await expect(coverage.getByText('Finsko')).toBeVisible()
  await expect(coverage.getByText('Starší měření')).toBeVisible()
  await overview.getByRole('button', { name: 'Evropa a Rusko', exact: true }).click()
  await expect(overview.getByRole('group', { name: 'Evropské Rusko' })).toContainText('Denní souhrn oblastí · 1')
  await expect(overview.locator('.rad-map-region')).toBeVisible()
  await expect(overview.locator('.rad-map-stale').first()).toBeVisible()
  await overview.getByRole('checkbox', { name: 'Zobrazit starší měření' }).uncheck()
  await expect(overview.locator('.rad-map-stale')).toHaveCount(0)
  await overview.getByRole('button', { name: 'Odchylka od pozadí' }).click()
  await expect(overview.locator('.rad-map-region')).toHaveCount(0)
  await expect(overview.getByText('Odchylka · nSv/h')).toBeVisible()
  await overview.getByRole('button', { name: 'Česko a Polsko' }).click()
  await overview.getByText('Najít lokalitu', { exact: true }).click()
  const city = overview.getByRole('searchbox', { name: 'Cílové město' })
  await city.fill('Zgorzelec')
  await overview.getByRole('button', { name: 'Zgorzelec Polsko' }).click()
  await expect(overview.locator('.map-radius-circle')).toBeVisible()
  await overview.getByRole('button', { name: 'Odebrat špendlík' }).click()
  await expect(overview.getByRole('button', { name: 'Česko', exact: true })).toHaveAttribute('aria-pressed', 'true')
  const station = page.getByRole('listitem').filter({ has: page.getByRole('link', { name: 'Česká zkušební stanice' }) })
  await station.getByRole('button', { name: 'Průběh za 24 h' }).click()
  const trend = page.getByRole('region', { name: 'Průběh za 24 h · Česká zkušební stanice' })
  await trend.getByText('Tabulka hodnot grafu').click()
  await expect(trend.getByRole('cell', { name: '115' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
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
    // A successful HTTP response with a broken body must not evict the installed release.
    const endpoint = '**/api/v1/dashboard.json'
    await context.route(endpoint, route => route.fulfill({ contentType: 'application/json', body: '{' }))
    const broken = await page.evaluate(async () => (await fetch('./api/v1/dashboard.json')).text())
    expect(broken).toBe('{')
    await context.unroute(endpoint)
    // Also block the worker's own network requests when browser emulation leaves them online.
    await context.route('**/*', route => route.abort('internetdisconnected'))
    await context.setOffline(true)
    const notice = page.getByText(/Zobrazuji poslední uložená data/)
    await expect(notice).toBeVisible()
    const fallback = page.waitForResponse(response => response.url().endsWith('/api/v1/dashboard.json'))
    await page.reload()
    expect((await fallback).headers()['x-stratgrid-offline']).toBe('1')
    await expect(page.getByRole('heading', { name: 'Situační přehled' })).toBeVisible()
    await expect(page.locator('.leaflet-overlay-pane path:not([d="M0 0"])').first()).toBeVisible()
    await expect(notice).toBeVisible()
    await page.goto('./#/map')
    await page.getByRole('searchbox', { name: 'Cílové město' }).fill('Zgorzelec')
    await page.getByRole('button', { name: 'Zgorzelec Polsko' }).click()
    await expect(page.locator('.map-radius-coverage').getByText('Německo', { exact: true })).toBeVisible()
    await context.unroute('**/*')
    await context.setOffline(false)
    await expect(notice).toHaveCount(0)
  })
})
