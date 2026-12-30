#!/usr/bin/env bash
# Downloads swisstopo's names (swissNAMES3D, the points) to the given CSV file, for every tour import, and those of
# lines, such as roads, to a second one if given.
# Each edition has its own address.
# Usage: scripts/download-names.sh <output.csv> [<lines.csv>]
set -euo pipefail

out=${1:?usage: scripts/download-names.sh <output.csv> [<lines.csv>]}
lines=${2:-}
edition=2026

curl -fsSL --retry 3 -o "$out.zip" \
  "https://data.geo.admin.ch/ch.swisstopo.swissnames3d/swissnames3d_$edition/swissnames3d_${edition}_2056.csv.zip"
unzip -p "$out.zip" swissNAMES3D_PKT.csv > "$out"
if [ -n "$lines" ]; then
  unzip -p "$out.zip" swissNAMES3D_LIN.csv > "$lines"
fi
rm "$out.zip"
