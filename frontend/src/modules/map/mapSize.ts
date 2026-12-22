import type { Map as LeafletMap } from 'leaflet'

// Keep the selected area in frame on rotation until the user pans or zooms.
export function observeMapSize(map: LeafletMap, automatic: { current: boolean }, fit: () => void) {
  fit()
  const manual = () => { automatic.current = false }
  map.on('movestart', manual)
  const resize = new ResizeObserver(() => {
    const refit = automatic.current
    map.invalidateSize({ animate: false })
    if (refit) fit()
  })
  resize.observe(map.getContainer())
  return () => {
    resize.disconnect()
    map.off('movestart', manual)
  }
}
