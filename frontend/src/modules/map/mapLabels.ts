// Lay out decorative names only. Incident and measurement positions always stay fixed.
export function arrangeLabels(container: HTMLElement | null) {
  const frame = container?.parentElement
  if (!frame) return
  const arrange = () => {
    const bounds = frame.getBoundingClientRect()
    const taken = Array.from(frame.querySelectorAll(
      '.map-toolbar, .map-zoom, .map-credits, .map-pin-wrapper, .rad-map-value',
    ), node => node.getBoundingClientRect())
    function fits(box: DOMRect) {
      return box.left >= bounds.left + 3 && box.right <= bounds.right - 3 &&
        box.top >= bounds.top + 2 && box.bottom <= bounds.bottom - 2 &&
        !taken.some(rect => box.left < rect.right + 5 && box.right > rect.left - 5 &&
          box.top < rect.bottom + 2 && box.bottom > rect.top - 2)
    }

    // Batch all geometry reads before changing visibility or label alignment.
    const labels = ['.carto-capital', '.carto-country, .rad-country-label span', '.carto-city:not(.carto-capital)']
      .flatMap(selector => Array.from(frame.querySelectorAll<HTMLElement>(selector), label => {
        const rect = label.getBoundingClientRect()
        const city = label.classList.contains('carto-city')
        const x = city ? label.parentElement!.getBoundingClientRect().left : rect.left
        return { label, rect, city, x }
      }).sort((a, b) => b.x - a.x))
    for (const { label, rect, city, x } of labels) {
      const right = city ? new DOMRect(x - 2, rect.top, rect.width + 6, rect.height) : rect
      const left = city ? new DOMRect(x - rect.width - 4, rect.top, rect.width + 6, rect.height) : null
      const box = fits(right) ? right : left && fits(left) ? left : null
      if (box) taken.push(box)
      label.style.visibility = box ? '' : 'hidden'
      if (city) label.classList.toggle('carto-left', !!left && box === left)
    }
  }
  const id = requestAnimationFrame(arrange)
  return () => cancelAnimationFrame(id)
}
