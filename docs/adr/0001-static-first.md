# ADR 0001 · Static-first operation

**Status** Accepted for the first release

A public, Czech-first information tool needs trustworthy links, predictable maintenance, and zero baseline infrastructure cost. GitHub Pages receives one built artifact containing the app, normalized data, citations, documentation links, and offline vector maps. A Python Actions job handles network requests and validation. The frontend loads data from relative paths and uses hash routes to support a project subpath.

Atomic Pages release boundaries and a single dashboard object reduce inconsistent reads. Short-term state artifacts preserve observations and conditional HTTP validators between runs. Limits on scheduled execution, storage, archive size, and freshness are documented in the deployment procedure.

A future PostgreSQL and PostGIS adapter can keep the same identity and verification model. Dynamic APIs, push delivery, account preferences, and larger historical ranges can justify a server when usage requires it.
