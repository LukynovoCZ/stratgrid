import { useEffect, useState } from 'react'
import { fetchConfiguration, fetchDataset } from '../services/data'
import type { Dataset, PublicConfiguration } from '../types/data'

export function useDataset() {
  const [data, setData] = useState<Dataset>()
  const [configuration, setConfiguration] = useState<PublicConfiguration>()
  const [failed, setFailed] = useState(false)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const load = () => fetchDataset(controller.signal).then(result => {
      setData(result)
      setFailed(false)
    }).catch(() => { if (!controller.signal.aborted) setFailed(true) })
    void load()
    void fetchConfiguration(controller.signal).then(setConfiguration).catch(() => undefined)
    const interval = window.setInterval(load, 300_000)
    return () => {
      controller.abort()
      window.clearInterval(interval)
    }
  }, [reload])

  return { data, configuration, failed, refresh: () => setReload(value => value + 1) }
}
