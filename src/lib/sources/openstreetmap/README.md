# Data from OpenStreetMap

`huts-abroad.json` is a database derived from [OpenStreetMap](https://www.openstreetmap.org): mountain huts near the Swiss border that swisstopo's names lack. Their elevations aren't OpenStreetMap's: they come from swisstopo's model [swissALTIRegio](https://www.swisstopo.admin.ch/en/height-model-swissaltiregio-20240405).

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The file is under the [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/), not under the MIT license of the code: whoever publishes it, or a database made from it, credits OpenStreetMap and keeps this license.

`npm run update-huts-abroad` writes it (`scripts/update-huts-abroad.ts`); don't edit it by hand. Correct mistakes in OpenStreetMap.
