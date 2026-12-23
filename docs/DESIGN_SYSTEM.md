# STRATGRID design system

The interface uses a compact analytical layout. A desktop navigation rail exposes the full platform and a mobile dialog holds the same destinations. The default view anchors the visitor in Czechia, then gives them the source state, four summary metrics, a geographic view, and an event list.

The mode bar uses pressed buttons to switch category sets. Weather and traffic are hidden initially in the personal view. Travel enables both. The radiation mode uses the numeric map. Changes persist independently, and affected sections link back to the personal view. A stale snapshot displays its successful collection time and a source link. The media table keeps topic names as row headings at mobile widths. Read controls use a check, a state label, and a distinct fill.

## Identity

The original symbol uses an S-like route through four data nodes and a coordinate cross. The SVG variants use a dark, light, and monochrome colour scheme. The manifest references padded 192 px and 512 px PNG assets. The mark intentionally has no institutional seal, state emblem, or military insignia. [Brand assets](../frontend/public/brand/)

## Tokens

| Semantic token | Dark | Light |
| --- | --- | --- |
| Background | #0B1420 | #EEF3F7 |
| Surface | #101D2C | #FFFFFF |
| Card | #132132 | #FCFDFF |
| Border | #25394C | #D0DEE8 |
| Accent | #82D0E4 | #14627D |
| Text | #EFF4F9 | #172B3B |
| Secondary | #9BAFC3 | #4C6377 |

Inter Variable supports the interface. IBM Plex Mono provides aligned readings, times and counts. Font licences travel with the production bundle. Panels use 11 px corners and flat borders. Bright accents communicate selected filters, source types, and controls. [Font licences](../frontend/public/licenses/)

Severity uses blue informational, green low, yellow medium, orange high, red critical, and gray unknown. Labels and markers convey the semantic difference independently of colour. An exclamation pin marks an active warning. Event markers and clusters can receive keyboard focus. A list provides an alternative to map navigation and a table provides chart values.

## Accessibility

The target is WCAG 2.2 AA. The app includes a skip link, semantic landmarks, native select and dialog controls, keyboard shortcuts, visible focus, and a reduced-motion preference. Playwright verifies user paths and uses axe against the dashboard in both themes. WCAG assessment still has manual requirements beyond the automated checks. [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/)
