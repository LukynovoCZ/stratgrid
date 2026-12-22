import { useCallback, useEffect, useRef, useState } from 'react'
import { asset, fetchConfiguration, fetchDataset, millis } from '../services/data'
import type { Dataset, PublicConfiguration } from '../types/data'

const pollInterval = 300_000

export function useDataset() {
  const [data, setData] = useState<Dataset>()
  const [configuration, setConfiguration] = useState<PublicConfiguration>()
  const [failed, setFailed] = useState(false)
  const [checking, setChecking] = useState(false)
  const [lastCheck, setLastCheck] = useState<number>()
  const request = useRef<AbortController | null>(null)
  const current = useRef<string | undefined>(undefined)
  const attempted = useRef(0)

  const load = useCallback(async (manual = false) => {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    attempted.current = Date.now()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(25_000)])
    if (manual) setChecking(true)
    try {
      // The status file is under 2 KB. Avoid downloading and parsing the full archive on every poll.
      let expected = current.current
      if (current.current) {
        const response = await fetch(asset('api/v1/status.json'), { signal, cache: 'no-cache' })
        if (!response.ok || response.headers.has('X-Stratgrid-Offline')) throw new Error('Status unavailable')
        expected = (await response.json()).generated_at
        if (!expected || !(millis(expected) >= millis(current.current))) throw new Error('Status out of date')
      }
      if (!current.current || current.current !== expected) {
        const result = await fetchDataset(signal)
        if (controller.signal.aborted) return
        if (expected && millis(result.data.status.generated_at) < millis(expected)) throw new Error('Pending deployment')
        current.current = result.data.status.generated_at
        setData(result.data)
        if (result.offline) throw new Error('Showing offline snapshot')
      }
      if (!controller.signal.aborted) {
        setFailed(!navigator.onLine)
        if (manual) setLastCheck(Date.now())
      }
    } catch {
      if (!controller.signal.aborted) setFailed(true)
    } finally {
      if (request.current === controller) {
        request.current = null
        setChecking(false)
      }
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void load()
    void fetchConfiguration(controller.signal).then(setConfiguration).catch(() => undefined)
    const poll = () => {
      if (!document.hidden && Date.now() - attempted.current >= pollInterval - 1000) void load()
    }
    const online = () => { void load() }
    const offline = () => setFailed(true)
    const interval = window.setInterval(poll, pollInterval)
    document.addEventListener('visibilitychange', poll)
    window.addEventListener('online', online)
    window.addEventListener('offline', offline)
    return () => {
      controller.abort()
      request.current?.abort()
      request.current = null
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', poll)
      window.removeEventListener('online', online)
      window.removeEventListener('offline', offline)
    }
  }, [load])

  return { data, configuration, failed, checking, lastCheck, refresh: () => void load(true) }
}
