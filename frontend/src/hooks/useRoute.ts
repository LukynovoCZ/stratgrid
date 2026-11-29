import { useEffect, useState } from 'react'
import { routes, type Route } from '../config/navigation'

export function routeLink(route: Route, query?: Record<string, string>) {
  const params = query ? '?' + new URLSearchParams(query).toString() : ''
  return '#/' + route + params
}

function readRoute() {
  const [path, query] = window.location.hash.replace(/^#\/?/, '').split('?')
  const current = routes.find(route => route.id === path)
  return { route: current?.id ?? ('overview' as Route), params: new URLSearchParams(query) }
}

export function useRoute() {
  const [route, setRoute] = useState(readRoute)
  useEffect(() => {
    const changed = () => setRoute(readRoute())
    window.addEventListener('hashchange', changed)
    return () => window.removeEventListener('hashchange', changed)
  }, [])
  return route
}
