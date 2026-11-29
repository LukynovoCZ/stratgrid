# Security

Report a security defect privately to a maintainer through the GitHub repository's private vulnerability reporting feature when available. Include affected version, observed impact, and enough context for a defensive reproduction. Omit credentials and private operational data.

## Boundary controls

- The collector accepts reviewed HTTPS endpoints and explicit hosts. Redirects are constrained to those hosts. The runtime reads robots.txt and applies request pacing, timeouts, backoff, and decoded byte limits.
- XML parsing prohibits DTDs, entities, and external resources. Feed HTML is sanitized and only selected metadata enters normalized observations. The browser uses text nodes for external strings, safe HTTPS citation links, and no arbitrary source markup.
- State writes use a local lock and replacement. Schema and relationship validation precede publication. Workflows grant write capabilities only to the Pages deployment job.
- The provider interface defaults to disabled. AI inputs carry structured identifiers and known categories. Free-form feed text, secrets and tools stay outside that boundary. The result schema rejects unknown facts, records and citations. A provider must enforce the supplied cost budget.
- Secrets belong in GitHub Secrets or an approved run environment. Bundled frontend configuration is public.

Run the parser and model tests, production build, dependency audit, and end-to-end smoke suite before shipping an upstream URL or schema change. [Architecture](ARCHITECTURE.md)
