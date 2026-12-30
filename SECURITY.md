# Security policy

## Reporting a vulnerability

**Please do not report security vulnerabilities through public GitHub issues.**

Use [GitHub private vulnerability reporting](https://github.com/weiligao/gipfelfenster/security/advisories/new) and include:

- A description of the vulnerability
- Steps to reproduce
- Potential impact

## Scope

Gipfelfenster reads public data (Camptocamp, Swiss public transport, MeteoSwiss, SLF, swisstopo) and suggests tours. Accounts are optional and hold no name or email address, only passkeys; the filters a visitor sets stay in their browser.

- **Public pages and API routes** (`/api/tours`, `/api/stops`, `/api/mcp`, `/api/health`) answer from the site's own database, memory and cache. None calls a third-party API, so none is rate-limited yet.
- **Background jobs** run in GitHub Actions on a schedule and write to the production database. They are the only code that contacts the sources.

## Supported versions

Only the latest release on `main` is maintained.
