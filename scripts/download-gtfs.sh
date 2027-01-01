#!/usr/bin/env bash
# Downloads the Swiss GTFS feed of the timetable in force today to the given zip file;
# both the travel times and the Camptocamp import's stops use it, so they agree on it.
# The feed is published per timetable year. Next year's appears in autumn but runs only
# from the December timetable change, so it's used once its feed_start_date has come;
# until then, this year's.
# Usage: scripts/download-gtfs.sh <output.zip>
set -euo pipefail

out=${1:?usage: scripts/download-gtfs.sh <output.zip>}
today=$(TZ=Europe/Zurich date +%Y%m%d)
year=$(TZ=Europe/Zurich date +%Y)

for y in $((year + 1)) "$year"; do
  rm -f "$out"
  # curl 8.14 on a Mac reports success for a 404 when it may retry, but saves no file.
  if ! curl -fsSL --retry 3 -o "$out" "https://data.opentransportdata.swiss/dataset/timetable-$y-gtfs2020/permalink" ||
    [ ! -f "$out" ]; then
    echo "No $y timetable to download"
    continue
  fi
  start=$(unzip -p "$out" feed_info.txt | sed -n 2p | cut -d, -f4 | tr -d '"\r')
  if [ "$start" -le "$today" ]; then
    echo "Using the $y timetable (valid from $start)"
    exit 0
  fi
  echo "The $y timetable is valid only from $start"
done

rm -f "$out"
echo "No timetable valid today" >&2
exit 1
