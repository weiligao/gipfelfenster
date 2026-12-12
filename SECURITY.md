# Security policy

## Reporting a vulnerability

**Please do not report security vulnerabilities through public GitHub issues.**

Use [GitHub private vulnerability reporting](https://github.com/weiligao/gipfelfenster/security/advisories/new) to submit a report confidentially. Please include:

- A description of the vulnerability
- Steps to reproduce
- Potential impact

## Scope

Gipfelfenster reads public data (Camptocamp, Swiss public transport, MeteoSwiss/Open-Meteo, SLF) and suggests tours. It has no user accounts. The main attack surface is the public API routes that call third-party APIs; they are cache-first and rate-limited.

## Supported versions

Only the latest release on `main` is maintained.
