# Privacy

STRATGRID is publicly readable without an account. Theme, language, area, category, source, and display preferences are stored locally by the browser. The app has no analytics, location requests, user profiles, or preference synchronization. The service worker caches public app assets and validated snapshots for offline access. Browser site settings can clear preferences and offline files.

The browser stores category choices per view under `stratgrid.preferences.v1`. Marking a media item as read stores its identifier and publication time locally under `stratgrid.mediaReview.v1`, capped at 750 marks. Opening an article alone leaves the mark unchanged. A new publication time reopens it for review. With blocked storage, marks last only in the current tab. The media URL fragment contains the selected filters and can be shared. Read history stays local.

Saving a place is opt-in. The name, coordinates rounded to three decimal places and radius are stored under `stratgrid.savedPins.v1` for up to eight places. No city query or unsaved pin is written to this list. Anyone using the same browser profile could see it. Remove a place from either map or clear all places in Settings. Read marks have a separate deletion control. Restoring default display preferences preserves both lists.

The default vector map uses bundled files. Switching on online tiles makes requests to the configured map provider. Following external citations makes requests to their respective publishers. The host and tile provider may handle technical request metadata under their own policies. [OpenStreetMap tile policy](https://operations.osmfoundation.org/policies/tiles/)

Records contain public source identifiers, original short summaries, and coarse administrative geography for Czech security events. Source documents can contain personal information. Reviewed summaries omit it. SZS content covers the public system and accreditation links. Member, readiness, location, and capability records stay outside the data model. [Methodology](METHODOLOGY.md)
