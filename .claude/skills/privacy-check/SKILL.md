---
name: privacy-check
description: Check a Gipfelfenster change for privacy impact. Use when a change collects, stores, logs, or sends data to a third party (new database tables or Redis keys, logging request data, a new external API, rate limiting, cookies or browser storage), when handling personal settings, when committing captured third-party content such as test fixtures, or when asked about privacy or data protection.
---

# Privacy check

Gipfelfenster is a public repo and a public site. It keeps personal data to a minimum, and the repo contains none.

## 1. What does the change handle?

- **Collected:** does it read anything about the visitor (IP, headers, location, search input)?
- **Stored:** does anything new go into Postgres, Redis, cookies or `localStorage`? For how long? Keyed by what?
- **Logged:** does it log request data or search parameters? Don't log IPs or search input.
- **Sent:** does it call a new external service (Camptocamp, opentransportdata.swiss, SLF, MeteoSwiss, swisstopo…), and what does the request contain?
- **Published:** does it commit third-party content (fixtures from Camptocamp, SLF…)?

If every answer is "no", say so and stop.

## 2. Rules

- User settings (filters, limits) live in the URL and `localStorage`, not on the server.
- Rate limiting must not store raw IPs: key it by a truncated HMAC of the IP, with the key in an environment variable.
- Fixtures from Camptocamp outings must be anonymized: no author names or user IDs. Review the diff before committing.

## 3. Privacy page

The privacy page is `src/app/privacy/page.tsx`. Update it in the same PR when data flows change: what is stored, which third-party services receive which data, and where they are hosted.

## 4. Report

State what data the change handles, what was minimized, and what was updated (or why nothing needed to be).
