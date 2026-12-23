import { Activity, Database, Menu, Moon, RefreshCw, Search, Sun } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { navigation, routes, type Route } from '../config/navigation'
import { profiles, switchProfile } from '../config/profiles'
import { routeLink } from '../hooks/useRoute'
import { sourcesToCheck } from '../services/sourceHealth'
import { asset, statusFresh, time } from '../services/data'
import type { Dataset } from '../types/data'
import { useUi } from './context'
import { Modal } from './Dialog'

const clockZone = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Prague', timeZoneName: 'short' })

function Clock({ compact = false }: { compact?: boolean }) {
  const { locale } = useUi()
  const [stamp, setStamp] = useState(Date.now)
  useEffect(() => {
    const interval = window.setInterval(() => setStamp(Date.now()), 1000)
    return () => window.clearInterval(interval)
  }, [])
  const current = new Date(stamp)
  const day = time(current, locale, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })
  const clock = time(current, locale, { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
  const zone = clockZone.formatToParts(current).find(part => part.type === 'timeZoneName')?.value
    ?.replace('GMT+1', 'CET').replace('GMT+2', 'CEST')
  return compact ? <time dateTime={current.toISOString()} title={day}>{clock.slice(0, 5)} {zone}</time>
    : <div className="clock"><span>{day}</span><time dateTime={current.toISOString()}>{clock} <small>{zone}</small></time></div>
}

export function Shell({ children, route, data, failed, checking, lastCheck, onRefresh, onSearch }: {
  checking: boolean; lastCheck?: number; onRefresh: () => void;
  children: ReactNode; route: Route; data?: Dataset; failed: boolean; onSearch: () => void;
}) {
  const { preferences, update, locale, text, t, now } = useUi()
  const [mobileMenu, setMobileMenu] = useState(false)
  const descriptor = routes.find(item => item.id === route)
  const { status: snapshot } = data ?? {}
  const last = snapshot?.last_successful_update ?? null
  const age = last ? Math.max(0, Math.floor((now - Date.parse(last)) / 60_000)) : 0
  const ageLabel = age < 60 ? text('před ' + age + ' min', age + ' min ago')
    : age < 1440 ? text('před ' + Math.floor(age / 60) + ' h', Math.floor(age / 60) + ' h ago')
    : time(last, locale, { day: 'numeric', month: 'short' })
  const checked = lastCheck && now - lastCheck < 30_000 && !failed
  const refreshLabel = text('Zkontrolovat aktualizace', 'Check for updates')
  const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K'
  const fresh = statusFresh(data?.status, now) && !failed
  const issues = data && sourcesToCheck(data, now).length
  const full = fresh && !issues
  const status = !data && !failed ? t('loading') : !last ? t('dataUnavailable') : !fresh ? t('dataStale') : full ? t('dataOnline') : t('dataPartial')
  const toggleTheme = () => update({ theme: preferences.theme === 'dark' ? 'light' : 'dark' })

  useEffect(() => {
    document.title = 'STRATGRID – ' + (descriptor ? t(descriptor.label) : t('subtitle'))
  }, [route, locale, descriptor, t])

  const renderNav = () => <nav className="side-nav" aria-label={t('siteNav')}>{navigation.map(group =>
    <div className="side-group" key={group.label}>
      <p>{t(group.label)}</p>
      {group.pages.map(({ id, label, icon: Icon }) => <a key={id} href={routeLink(id)}
        aria-current={id === route ? 'page' : undefined} onClick={() => setMobileMenu(false)}>
        <Icon size={17} aria-hidden="true" /><span>{t(label)}</span>
      </a>)}
    </div>)}</nav>
  const brand = <a href={routeLink('overview')} className="brand">
    <img width="42" height="42" src={asset(preferences.theme === 'dark' ? 'brand/logo.svg' : 'brand/logo-light.svg')} alt="" />
    <div><strong>STRATGRID</strong><span>{text('Situační zpravodajství', 'Situational intelligence')}</span></div>
  </a>
  const statusPill = <a href={routeLink('sources', issues ? { filter: 'issues' } : undefined)} className={'live-status ' + (full ? 'live-good' : 'live-neutral')} title={status}>
    <span aria-hidden="true" />{status}
  </a>

  const updated = <span className="last-updated" title={t('lastUpdate') + ' · ' + time(last, locale)}>
    <Database size={13} aria-hidden="true" />
    {t('updated')} <time dateTime={last ?? undefined}>
      {last && !fresh ? ageLabel : time(last, locale, { hour: '2-digit', minute: '2-digit' })}
    </time>
  </span>

  return <div className="app-shell">
    <a className="skip-link" href="#main" onClick={event => { event.preventDefault(); document.getElementById('main')?.focus() }}>{t('skip')}</a>
    <aside className="sidebar">
      {brand}
      {renderNav()}
      <div className="side-footer"><Activity size={16} aria-hidden="true" /><span>{t('independent')}</span></div>
    </aside>
    <div className="app-main">
      <header className="topbar">
        <button type="button" className="icon-button mobile-menu" aria-label={t('menu')} onClick={() => setMobileMenu(true)}><Menu size={22} /></button>
        <div className="brand-mobile">{brand}</div>
        <div className="topbar-status">
          {statusPill}
          <span className="topbar-separator" aria-hidden="true" />
          {updated}
        </div>
        <div className="topbar-actions">
          <Clock />
          <button type="button" className="icon-button refresh-button" aria-label={refreshLabel} title={refreshLabel}
            disabled={checking || !data} onClick={onRefresh} aria-busy={checking}><RefreshCw size={16} aria-hidden="true" /></button>
          <div className="search-control">
            <button type="button" className="search-button" onClick={onSearch} aria-label={t('searchEvents')} aria-keyshortcuts="Control+K Meta+K">
              <Search size={17} aria-hidden="true" /><span>{t('search')}</span>
            </button>
            <kbd aria-hidden="true">{shortcut}</kbd>
          </div>
          <button type="button" className="icon-button theme-button" onClick={toggleTheme}
            aria-label={preferences.theme === 'dark' ? text('Přepnout na světlý režim', 'Switch to light mode') : text('Přepnout na tmavý režim', 'Switch to dark mode')}>
            {preferences.theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
          </button>
        </div>
      </header>
      <div className="mobile-status">
        {statusPill}
        {updated}
        <Clock compact />
      </div>
      <main id="main" className="main-content" tabIndex={-1}>
        {data && preferences.profile !== 'personal' && ['media', 'news', 'map', 'archive', 'alerts', 'radiation'].includes(route) &&
          <div className="active-profile">
            <span>{text('Kategorie podle režimu', 'Categories from mode')} · {profiles[preferences.profile][locale]}</span>
            <button type="button" className="text-link" onClick={() => update(switchProfile(preferences, 'personal', data.categories))}>
              {text('Zpět na můj výběr', 'Return to my view')}
            </button>
          </div>}
        {failed && data && <div role="status" className="notice source-notice">
          <span>{text('Aktualizace se nezdařila. Zobrazuji poslední uložená data z ',
            'Refresh failed. Showing the saved snapshot from ')}{time(data.status.generated_at, locale)}.</span>
          <a className="text-link" href={routeLink('sources', { filter: 'enabled' })}>
            {text('Otevřít odkazy na zdroje', 'View source links')}
          </a>
        </div>}
        <div className="refresh-result" role="status">
          {checking ? t('loading') : checked ? text('Kontrola dokončena', 'Check complete') : ''}
        </div>
        {children}
        <footer className="main-footer">
          <span>STRATGRID <span aria-hidden="true">·</span> {t('slogan')}</span><a href={routeLink('methods')}>{t('about')}</a>
        </footer>
      </main>
    </div>
    {mobileMenu && <Modal title={t('menu')} onClose={() => setMobileMenu(false)}>{renderNav()}</Modal>}
  </div>
}
