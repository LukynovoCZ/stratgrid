# Data layout

- current holds the pinned normalized first-collection state used for reproducible initialization.
- archive, statistics, alerts, and briefings are logical storage domains. Validated exports for these domains are published together from the compact normalized state.
- geo contains derived public geographic lookup tables. See [geodata provenance](geo/README.md).
- .work holds mutable collector state and transient local audit output. Git excludes this directory.

The frontend public directory contains a dated, generated starting snapshot. Scheduled runs reuse a short-lived workflow artifact and replace the build snapshot without appending commits. See [retention policy](../ARCHITECTURE.md).
