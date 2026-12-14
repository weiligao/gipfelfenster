# Changelog

## [1.3.0](https://github.com/weiligao/gipfelfenster/compare/v1.2.1...v1.3.0) (2026-12-14)


### Features

* count the way back only until 30 minutes after sunset ([#29](https://github.com/weiligao/gipfelfenster/issues/29)) ([9ce939c](https://github.com/weiligao/gipfelfenster/commit/9ce939cbdb859899157ff46747149639d94f3459))

## [1.2.1](https://github.com/weiligao/gipfelfenster/compare/v1.2.0...v1.2.1) (2026-12-14)


### Bug Fixes

* shorten the note on the travel-time filter ([#27](https://github.com/weiligao/gipfelfenster/issues/27)) ([3b3b2fa](https://github.com/weiligao/gipfelfenster/commit/3b3b2faec74d55f32cc2b2572fc13b808c28d1f9))

## [1.2.0](https://github.com/weiligao/gipfelfenster/compare/v1.1.0...v1.2.0) (2026-12-14)


### Features

* add Vercel Analytics and Speed Insights ([#23](https://github.com/weiligao/gipfelfenster/issues/23)) ([d13c4b3](https://github.com/weiligao/gipfelfenster/commit/d13c4b3728a26544fb705fdf1a5ab3d0be6100ce))
* calmer results page without tour durations, in UtoTouren's look ([#24](https://github.com/weiligao/gipfelfenster/issues/24)) ([8f5367e](https://github.com/weiligao/gipfelfenster/commit/8f5367ea2139b7ff027edf6fc8990210a4a34a30))
* compute travel times and a day's timeline with a connection scan ([#17](https://github.com/weiligao/gipfelfenster/issues/17)) ([ae020ae](https://github.com/weiligao/gipfelfenster/commit/ae020ae76b15b802df1a3356b1d9efbba290352e))
* compute travel times from Zürich HB every night from the GTFS feed ([#18](https://github.com/weiligao/gipfelfenster/issues/18)) ([0adbc80](https://github.com/weiligao/gipfelfenster/commit/0adbc809e388ae347188a0f88e390339283f2e44))
* show whether a tour fits the day by public transport ([#22](https://github.com/weiligao/gipfelfenster/issues/22)) ([d8051b8](https://github.com/weiligao/gipfelfenster/commit/d8051b80ddb63bc4f6b766b49c0cf18166b23ef2))


### Bug Fixes

* hold no database connection while the travel-times job computes ([#21](https://github.com/weiligao/gipfelfenster/issues/21)) ([dda5852](https://github.com/weiligao/gipfelfenster/commit/dda5852c36f7fa25db3f7abc4ebf83fb2f106fb9))

## [1.1.0](https://github.com/weiligao/gipfelfenster/compare/v1.0.0...v1.1.0) (2026-12-13)


### Features

* prepare for search engines and fold tour rows on phones ([#14](https://github.com/weiligao/gipfelfenster/issues/14)) ([65b0a7c](https://github.com/weiligao/gipfelfenster/commit/65b0a7c57b52447fb84a7bf4fd7b35e442146ed6))

## 1.0.0 (2026-12-13)


### Features

* add the catalogue database schema and migrations ([#6](https://github.com/weiligao/gipfelfenster/issues/6)) ([cd0fec6](https://github.com/weiligao/gipfelfenster/commit/cd0fec67eced48c1a92a4315413ff3eec0c54805))
* add the Gipfelfenster logo, favicons and web app manifest ([#9](https://github.com/weiligao/gipfelfenster/issues/9)) ([60dc9db](https://github.com/weiligao/gipfelfenster/commit/60dc9db90cea95796a27c4d85a01cd867acb5092))
* import the Camptocamp catalogue and GTFS stops weekly ([#10](https://github.com/weiligao/gipfelfenster/issues/10)) ([1f0f8fb](https://github.com/weiligao/gipfelfenster/commit/1f0f8fbc52fcdfff0775268a7773ad4e5c5c77cf))
* list the tours that fit the filters, with privacy and legal pages ([#12](https://github.com/weiligao/gipfelfenster/issues/12)) ([c1b3578](https://github.com/weiligao/gipfelfenster/commit/c1b35789772290e0ffe2c66cfc177fb03d9446a0))
* map Camptocamp routes to day tours with grades and durations ([#4](https://github.com/weiligao/gipfelfenster/issues/4)) ([51c0bee](https://github.com/weiligao/gipfelfenster/commit/51c0bee9ea383d2b94de6a238c26df22ae2652e4))


### Bug Fixes

* start the catalogue import without top-level await ([#11](https://github.com/weiligao/gipfelfenster/issues/11)) ([85b50dc](https://github.com/weiligao/gipfelfenster/commit/85b50dc79605e499e96205ef1c495761a8d24528))
