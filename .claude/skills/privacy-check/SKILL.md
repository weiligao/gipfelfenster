---
name: privacy-check
description: Check a Gipfelfenster change for privacy impact. Use when a change collects, stores, logs, or sends data to a third party (new database tables or Redis keys, logging request data, a new external API, rate limiting, cookies or browser storage), when handling the home station or other personal settings, when committing captured third-party content such as test fixtures, or when asked about privacy or data protection.
---

# Privacy check

Gipfelfenster is a public repo and a public site. It keeps personal data to a minimum, and the repo contains none.

## 1. What does the change handle?

- **Collected:** does it read anything about the visitor (IP, headers, location, search input)?
- **Stored:** does anything new go into Postgres, Redis, cookies or `localStorage`? For how long? Keyed by what?
- **Logged:** does it log request data or search parameters? Don't log home stations, IPs or search input.
- **Sent:** does it call a new external service (Camptocamp, Open-Meteo, OJP, SLF, MeteoSwiss, swisstopo…), and what does the request contain? A request must not contain the visitor's home station when it can be avoided.
- **Published:** does it commit third-party content (fixtures from Camptocamp, SLF…)?

If every answer is "no", say so and stop.

## 2. Rules

- A user's home station is personal data: never in code, fixtures, logs or commit messages. The public site's origin (Zürich HB, `src/lib/travel/origins.ts`) is not a home station.
- User settings (filters, limits) live in the URL and `localStorage`, not on the server.
- Rate limiting must not store raw IPs (use a truncated HMAC, as in uto-touren's `rate-limit.ts`).
- Fixtures from Camptocamp outings must be anonymised: no author names or user IDs. Review the diff before committing.

## 3. Privacy page

The privacy page is `src/app/privacy/page.tsx`. Update it in the same PR when data flows change: what is stored, which third-party services receive which data, and where they are hosted.

## 4. Report

State what data the change handles, what was minimised, and what was updated (or why nothing needed to be).
