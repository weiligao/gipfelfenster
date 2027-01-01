import "server-only";
import { mapRoute } from "@/lib/sources/camptocamp/route";
import route1190193 from "@/lib/sources/camptocamp/fixtures/route-1190193.json";
import route1288231 from "@/lib/sources/camptocamp/fixtures/route-1288231.json";
import route1489451 from "@/lib/sources/camptocamp/fixtures/route-1489451.json";
import route157754 from "@/lib/sources/camptocamp/fixtures/route-157754.json";
import route1946758 from "@/lib/sources/camptocamp/fixtures/route-1946758.json";
import route1968037 from "@/lib/sources/camptocamp/fixtures/route-1968037.json";
import route48889 from "@/lib/sources/camptocamp/fixtures/route-48889.json";
import furkaBike from "@/lib/sources/astra-routes/fixtures/mountainbikeland-409.json";
import lungerersee from "@/lib/sources/astra-routes/fixtures/veloland-701.json";
import pazolastock from "@/lib/sources/astra-routes/fixtures/wanderland-676.json";
import reussenbiel from "@/lib/sources/astra-winter-trails/fixtures/winter-78312.json";
import andermatt from "@/lib/sources/schweizmobil-loipen/fixtures/andermatt-471.json";
import diavolo from "@/lib/sources/via-ferratas/fixtures/diavolo.json";
import realp from "@/lib/sources/astra-winter-trails/fixtures/snowshoe-78310.json";
import moleson from "@/lib/sources/swisstopo-routes/fixtures/snowshoe-4775.json";
import { parseRoutes } from "@/lib/sources/swisstopo-routes/tour";
import type { OfficialStop } from "@/lib/sources/bav/stops";
import { STOP_THERE_M } from "@/lib/tours/imported";
import type { Stop } from "@/lib/sources/gtfs/stops";
import { trimRoute } from "@/lib/sources/camptocamp/trim";
import type { LonLat } from "@/lib/geo";
import { stopKey, trailKey, type PlaceLink } from "@/lib/places/links";
import { TOUR_ACTIVITIES } from "@/lib/tours/tour";
import { nextDay, swissDate } from "@/lib/tour-search";
import { BIKE_NOTE } from "@/lib/travel/bike";
import { encodeBikeRow } from "@/lib/travel/bike-rows";
import type { Journey } from "@/lib/travel/profile";
import { encodeTravelRow } from "@/lib/travel/rows";
import { sql } from "drizzle-orm";
import { queryRows, type Db } from "@/server/db/query";
import { WALKS_KEY } from "@/server/walks/store";
import { saveTravelRows, type TravelRowRecord } from "@/server/travel/store";
import { ACTIVITY_PROFILES } from "@/lib/activities";
import { packPointDay, windowKey, type PointDay } from "@/lib/weather/day";
import type { WeatherNode } from "@/lib/weather/points";
import { MAP_GRID, MAP_LAYERS, partsOf, WEATHER_LAYERS, type WeatherLayer } from "@/lib/weather/maps";
import { classPng } from "@/server/weather/png";
import { saveWeatherDays, waypointNodes, type WeatherDayRecord, type WeatherMapRecord } from "@/server/weather/store";
import { setMeta } from "@/server/db/meta";
import { stopWalks } from "@/server/db/schema";
import { placeNodes, savePlaceLinks } from "@/server/places/store";
import { runAstraImport } from "@/server/sources/astra-routes/import";
import { readNamedPlaces } from "@/server/sources/swissnames/read";
import { parseViaFerratas } from "@/lib/sources/openstreetmap/via-ferratas";
import { parseRoadNames } from "@/lib/sources/via-ferratas/ferrata";
import { runFerratasImport } from "@/server/sources/via-ferratas/import";
import { runTrailsImport } from "@/server/sources/astra-winter-trails/import";
import { runTrailsImport as runCrossCountryImport } from "@/server/sources/schweizmobil-loipen/import";
import { runSwisstopoImport } from "@/server/sources/swisstopo-routes/import";
import { replaceStops, saveRecord, writeDayTours } from "@/server/sources/camptocamp/store";
import type { AvalancheDay, DangerLevel } from "@/lib/avalanche/bulletin";
import { roundShapes } from "@/lib/avalanche/map";
import { regionAt } from "@/lib/avalanche/regions";
import { parseBulletin } from "@/lib/sources/slf/caaml";
import winterBulletin from "@/lib/sources/slf/fixtures/bulletin-2026-12-15.json";
import { saveAvalancheDays } from "@/server/avalanche/store";
import { latestSlfDepths, parseSlfStations } from "@/lib/sources/slf/measurements";
import imisStations from "@/lib/sources/slf/fixtures/imis-stations-2026-12-16.json";
import imisMeasurements from "@/lib/sources/slf/fixtures/imis-measurements-2026-12-16.json";
import studyPlotStations from "@/lib/sources/slf/fixtures/study-plot-stations-2026-12-16.json";
import studyPlotMeasurements from "@/lib/sources/slf/fixtures/study-plot-measurements-2026-12-16.json";
import { matchStations, type MeasuredSnow, type SnowTour } from "@/lib/snow/stations";
import { saveMeasuredSnow, snowTours } from "@/server/snow/store";
import outing1864292 from "@/lib/sources/camptocamp/fixtures/outing-1864292.json";
import outing1725686 from "@/lib/sources/camptocamp/fixtures/outing-1725686.json";
import { parseOuting } from "@/lib/sources/camptocamp/outing";
import { daysBefore, MAX_REPORTS, type RecentReports } from "@/lib/reports/recent";
import { closureTours, saveTrailClosures } from "@/server/closures/store";
import { matchClosures, type ClosedTrail } from "@/lib/notices/closures";
import { matchFiring, type FiringZones } from "@/lib/notices/firing";
import type { NoticeTour } from "@/lib/notices/tour";
import { matchWildlife, type WildlifeZone } from "@/lib/notices/wildlife";
import { parseSeason } from "@/lib/sources/bafu-zones/zones";
import { saveFiringNotices } from "@/server/firing/store";
import { ON_SNOW } from "@/server/wildlife/run";
import { saveWildlifeZones } from "@/server/wildlife/store";
import { noticeTours } from "@/server/notices/tours";
import { saveRecentReports, saveRouteReports } from "@/server/reports/store";

/** Some lines of swissNAMES3D, read like the real file. */
const NAMES = "src/lib/sources/swissnames/fixtures/places.csv";

/**
 * A few tours from the test fixtures, for the query tests and the browser tests
 * (`e2e/seed.ts`). The stops are made up: real names, invented IDs, placed a few hundred
 * meters from the fixtures' access points (one is too far away, so its route drops out).
 */

const STOPS: Stop[] = [
  { id: "8501001", name: "Gruebe", lon: 7.4854, lat: 46.5185 }, // 48889
  { id: "8501002", name: "Oberalppass", lon: 8.6701, lat: 46.6621 }, // 157754 start
  { id: "8501003", name: "Andermatt", lon: 8.5934, lat: 46.6385 }, // 157754 end
  { id: "8501004", name: "Lauenen", lon: 7.3224, lat: 46.44 }, // 1190193
  { id: "8501005", name: "Les Diablerets", lon: 7.155, lat: 46.38 }, // 1288231, too far
  { id: "8501006", name: "Färnigen", lon: 8.529, lat: 46.736 }, // 1968037
  { id: "8501007", name: "Les Paccots", lon: 6.949, lat: 46.523 }, // 1489451 one end
  { id: "8501008", name: "Semsales", lon: 6.9269, lat: 46.574 }, // 1489451 other end
  { id: "8501011", name: "Lungern", lon: 8.1575, lat: 46.7855 }, // the cycling tour
  { id: "8501010", name: "Niremont", lon: 6.9575, lat: 46.549 }, // on the way of 1489451
];

/** Made up: a stop at the start of 1288231 that the timetable lacks. */
const UNTIMED_STOPS: OfficialStop[] = [
  { id: "8501009", name: "Les Diablerets, Isenau", lon: 7.1555, lat: 46.3535, elevationM: null },
];

/** Minutes by public transport from Zürich HB to each stop (made up); Lauenen is far. */
const TRAVEL_MINUTES: Record<string, number> = {
  "8501001": 150,
  "8501002": 150,
  "8501003": 120,
  "8501004": 250,
  "8501006": 110,
  "8501007": 160,
  "8501008": 150,
  "8501010": 170,
  "8501011": 100,
};

/** Hourly connections: there from 05:30 to 11:30, back from 14:00 to 23:00. */
function journeys(first: number, last: number, minutes: number, notes?: number): Journey[] {
  const list: Journey[] = [];
  for (let departure = first; departure <= last; departure += 60) {
    list.push({ departure, arrival: departure + minutes, ...(notes && { notes }) });
  }
  return list;
}

/** Travel rows from Zürich HB for 5 days from `today`, as the nightly job writes them. */
function sampleTravel(today: string): { rows: TravelRowRecord[]; lastDate: string } {
  const row = (first: number, last: number, notes?: number) =>
    new Map(Object.entries(TRAVEL_MINUTES).map(([stop, m]) => [stop, journeys(first, last, m, notes)]));
  const out = row(5 * 60 + 30, 11 * 60 + 30);
  const back = row(14 * 60, 23 * 60);
  // With a bike, the same journeys, with every note on the way there and one on the way back.
  const bikeOut = row(5 * 60 + 30, 11 * 60 + 30, BIKE_NOTE.reservation | BIKE_NOTE.notStated | BIKE_NOTE.ifSpace);
  const bikeBack = row(14 * 60, 23 * 60, BIKE_NOTE.notStated);
  const rows: TravelRowRecord[] = [];
  let date = today;
  for (let i = 0; i < 5; i += 1, date = nextDay(date)) {
    const day = { origin: "8503000", serviceDate: date };
    rows.push({ ...day, direction: "out", data: encodeTravelRow(out) });
    rows.push({ ...day, direction: "back", data: encodeTravelRow(back) });
    rows.push({ ...day, direction: "bike-out", data: encodeBikeRow(bikeOut, out) });
    rows.push({ ...day, direction: "bike-back", data: encodeBikeRow(bikeBack, back) });
  }
  return { rows, lastDate: rows.at(-1)?.serviceDate ?? today };
}

/** A calm winter day with 80 cm of snow: good weather and conditions. */
const FINE: PointDay = {
  halves: [
    { code: 1, rainMmH: 0, gustKmh: 25, windChillC: -6, maxTempC: -2, maxLpi: 0 },
    { code: 2, rainMmH: 0, gustKmh: 30, windChillC: -8, maxTempC: -3, maxLpi: 0 },
  ],
  snowDepthCm: 80,
  freshSnowCm: 5,
  rainBeforeMm: 0,
  rainEarlierMm: 0,
  iceDays: { count: 7, complete: true },
};

/**
 * The forecast at every weather point for 5 days from `today`. Every day is fine, except
 * the day after tomorrow: storm at the Oberalp traverse (east of 8.55°, poor weather) and
 * thin snow at Rügge Tälti's start (west of 7.6°, fair conditions), so the browser tests
 * can see the rating filters hide tours.
 */
function sampleWeather(nodes: readonly WeatherNode[], today: string): { days: WeatherDayRecord[]; lastDate: string } {
  const window = windowKey(ACTIVITY_PROFILES.skitouring.weather);
  const days: WeatherDayRecord[] = [];
  let date = today;
  for (let i = 0; i < 5; i += 1, date = nextDay(date)) {
    const data: WeatherDayRecord["data"] = {};
    for (const node of nodes) {
      let day = FINE;
      if (i === 2 && node.lon > 8.55) {
        day = {
          ...FINE,
          halves: [FINE.halves[0], { code: 3, rainMmH: 0, gustKmh: 78, windChillC: -22, maxTempC: -9, maxLpi: 0 }],
        };
      } else if (i === 2 && node.lon < 7.6 && node.lon > 7.4) {
        day = { ...FINE, snowDepthCm: 30 };
      }
      data[String(node.id)] = packPointDay(day);
    }
    days.push({ day: date, window, data });
  }
  return { days, lastDate: days.at(-1)?.day ?? today };
}

/**
 * The weather maps of the sample's days: on the day after tomorrow, when the forecast has a storm in the east, each layer
 * gets stronger from 8° eastward in waves, further west in the afternoon; clear on the others.
 */
function sampleMaps(days: readonly string[]): WeatherMapRecord[] {
  const { width, height, west, east } = MAP_GRID;
  const classes = (layer: WeatherLayer, start: number) =>
    Uint8Array.from({ length: width * height }, (_, i) => {
      const lon = west + ((i % width) / width) * (east - west);
      const front = start + 0.25 * Math.sin(Math.floor(i / width) / 25) + (layer === "clouds" ? 0 : 0.4);
      return Math.min(MAP_LAYERS[layer].colors.length, Math.max(0, Math.ceil((lon - front) / 0.25)));
    });
  return days.flatMap((day, i) =>
    WEATHER_LAYERS.flatMap((layer) =>
      partsOf(layer).map((part) => ({
        day,
        part,
        layer,
        data: classPng(
          i === 2 ? classes(layer, part === "afternoon" ? 7.8 : 8.4) : new Uint8Array(width * height),
          MAP_LAYERS[layer].colors,
        ),
      })),
    ),
  );
}

/**
 * SLF's bulletin of 15 December 2026 for today and tomorrow, as the avalanche run stores it: its
 * regions, outlines and problems, but every level capped at moderate (2), so tomorrow's
 * tours keep good conditions and the browser tests' default search finds them all. How levels
 * rate is tested in src/lib/conditions/rating.test.ts.
 */
function sampleAvalanche(nodes: readonly WeatherNode[], today: string, now: Date) {
  const bulletin = parseBulletin(winterBulletin);
  const moderate = (level: DangerLevel) => Math.min(level, 2) as DangerLevel;
  const regions: AvalancheDay["regions"] = Object.fromEntries(
    Object.entries(bulletin.regions).map(([id, region]) => [
      id,
      {
        ...region,
        ...(id === "1111" && { names: { fr: "Préalpes vaudoises", it: "Prealpi vodesi", en: "Vaud Prealps" } }),
        level: moderate(region.level),
        problems: region.problems.map((problem) => ({ ...problem, level: problem.level && moderate(problem.level) })),
      },
    ]),
  );
  const nodeRegions: AvalancheDay["nodeRegions"] = {};
  for (const node of nodes) {
    const region = regionAt({ lon: node.lon, lat: node.lat }, bulletin.shapes);
    if (region !== null) {
      nodeRegions[String(node.id)] = region;
    }
  }
  const data: AvalancheDay = { publishedAt: now.toISOString(), regions, nodeRegions };
  return [today, nextDay(today)].map((day) => ({ day, data, shapes: roundShapes(bulletin.shapes) }));
}

/**
 * SLF's stations near the sample tours and their snow depth on the morning of 16 December 2026,
 * matched to the tours as the snow run does; measured an hour before `now`, so they
 * count as current whenever the browser tests run.
 */
function sampleSnow(tours: readonly SnowTour[], now: Date): MeasuredSnow {
  const measuredAt = new Date(now.getTime() - 3_600_000).toISOString();
  const networks = [
    { stations: parseSlfStations(imisStations, "slf-imis"), depths: latestSlfDepths(imisMeasurements) },
    { stations: parseSlfStations(studyPlotStations, "slf-manual"), depths: latestSlfDepths(studyPlotMeasurements) },
  ];
  const measurements = networks.flatMap(({ stations, depths }) =>
    stations.flatMap((station) => {
      const depth = depths.get(station.code);
      return depth ? [{ station, depthCm: depth.depthCm, measuredAt }] : [];
    }),
  );
  return matchStations(tours, measurements);
}

/**
 * Two Camptocamp outings of the ski tour from Lauenen (route 1190193), moved to two and five
 * days before `today` so they count as recent whenever the browser tests run, with two older ones, and one from
 * 2019 on the ski tour from the Oberalppass (route 157754). The other tours have none.
 */
async function sampleReports(db: Db, today: string): Promise<RecentReports> {
  const reports = [
    { ...outing1864292, date_end: daysBefore(today, 2) },
    { ...outing1725686, date_end: daysBefore(today, 5) },
    { ...outing1725686, document_id: 1, date_end: "2019-03-02" },
    { ...outing1725686, document_id: 2, date_end: "2024-02-10" },
    { ...outing1725686, document_id: 3, date_end: "2018-02-10", labande_global_rating: null },
  ].flatMap((raw) => parseOuting(raw) ?? []);
  const rows = await queryRows<{ id: number; route: string }>(
    db,
    sql`SELECT l.id, CASE WHEN l.activity = 'skitouring' THEN ll.external_id END AS route
        FROM legs l JOIN leg_links ll ON ll.leg_id = l.id WHERE ll.source = 'camptocamp'`,
  );
  const ofRoute: Record<string, number[]> = {
    "1190193": [outing1864292.document_id, outing1725686.document_id, 2, 3],
    "157754": [1],
  };
  await saveRouteReports(
    db,
    Object.entries(ofRoute).map(([externalId, ids]) => ({
      externalId,
      activity: "skitouring",
      reports: reports
        .filter(({ id }) => ids.includes(id))
        .map(({ id, date, grades, rating }) => ({
          id,
          date,
          grade: grades?.skitouring ?? null,
          rating,
        })),
    })),
    new Date(`${today}T00:00:00Z`),
  );
  const all = rows.map(({ id, route }) => [id, ofRoute[route] ?? []] as const);
  return {
    reports: Object.fromEntries(reports.map((report) => [report.id, report])),
    tours: Object.fromEntries(all.map(([id, ids]) => [id, ids.slice(0, MAX_REPORTS)])),
    totals: Object.fromEntries(all.map(([id, ids]) => [id, ids.length])),
  };
}

/** A made-up closure with a detour on the middle third of the hike around the Pazolastock, until further notice. */
function sampleClosure(tours: readonly NoticeTour[], id: number | undefined): ClosedTrail[] {
  const line = tours.find((tour) => tour.id === id)?.line ?? [];
  const third = Math.floor(line.length / 3);
  return [
    {
      key: "hiking:1",
      closure: {
        network: "hiking",
        hasDetour: true,
        period: null,
        texts: {
          de: {
            title: "Oberalppass – Badushütte",
            reason: "Steinschlag",
            dates: "bis auf Weiteres",
            text: "Der Weg ist wegen Steinschlag gesperrt. Folge der signalisierten Umleitung.",
            url: "https://schweizmobil.ch/de/sperrungen-umleitungen",
          },
          fr: {
            title: "Oberalppass – Badushütte",
            reason: "Chute de pierres",
            dates: "jusqu'à nouvel ordre",
            text: "Le chemin est fermé en raison de chutes de pierres. Suivez la déviation signalée.",
            url: "https://schweizmobil.ch/fr/fermetures-deviations",
          },
          it: {
            title: "Oberalppass – Badushütte",
            reason: "Caduta di pietre",
            dates: "fino a nuovo avviso",
            text: "Il sentiero è chiuso per caduta di pietre. Segui la deviazione segnalata.",
            url: "https://schweizmobil.ch/it/chiusure-deviazioni",
          },
          en: {
            title: "Oberalppass – Badushütte",
            reason: "Rockfall",
            dates: "until further notice",
            text: "The trail is closed because of rockfall. Follow the signposted detour.",
            url: "https://schweizmobil.ch/en/closures-detours",
          },
        },
        mapUrl: "https://map.geo.admin.ch/#/map?lang=de&layers=ch.astra.wanderland-sperrungen_umleitungen",
      },
      line: line.slice(third, 2 * third),
    },
  ];
}

/** A made-up closure without a detour, on the middle of the cycling tour. */
function sampleClosureOnCycling(tours: readonly NoticeTour[], id: number | undefined): ClosedTrail[] {
  const line = tours.find((tour) => tour.id === id)?.line ?? [];
  const third = Math.floor(line.length / 3);
  const texts = (reason: string, dates: string) => ({ title: "Lungerersee", reason, dates, text: null, url: null });
  return [
    {
      key: "cycling:1",
      closure: {
        network: "cycling",
        hasDetour: false,
        period: null,
        texts: {
          de: texts("Hangrutsch", "bis auf Weiteres"),
          fr: texts("Glissement de terrain", "jusqu'à nouvel ordre"),
          it: texts("Frana", "fino a nuovo avviso"),
          en: texts("Landslide", "until further notice"),
        },
        mapUrl: "https://map.geo.admin.ch/#/map?lang=de&layers=ch.astra.veloland-sperrungen_umleitungen",
      },
      line: line.slice(third, 2 * third),
    },
  ];
}

/** The climb at a made-up crag, and the entry that describes the way there. */
const [access] = route1946758.associations.waypoints;
const atCrag = {
  associations: {
    waypoints: [
      access,
      {
        ...access,
        document_id: 900_901,
        waypoint_type: "climbing_outdoor",
        locales: [{ lang: "fr", title: "Mauvoisin" }],
      },
    ],
  },
};
const CLIMB = { ...route1946758, ...atCrag };
const APPROACH = {
  ...CLIMB,
  document_id: 900_902,
  activities: ["hiking"],
  locales: [{ lang: "fr", title: "Accès pédestre", description: "Du barrage, suivre le sentier. ".repeat(5) }],
};

const ROUTES: unknown[] = [
  route48889,
  route157754,
  route1190193,
  route1288231,
  route1968037,
  route1489451,
  CLIMB,
  APPROACH,
];

const variantOf = (row: typeof moleson.row) => ({
  ...row,
  sacid: 9_004_775,
  name: "Variante",
  name_de: "Variante",
  name_fr: null,
  url_sac_de: row.url_sac_de.replace(/4775$/, "9004775"),
});

/** A made-up danger zone across the Furka Bike: firing tomorrow, and notices for ten days. */
function sampleFiring(line: readonly LonLat[], today: string): FiringZones {
  const { lon, lat } = line[Math.floor(line.length / 2)] ?? { lon: 0, lat: 0 };
  const [west, east, south, north] = [lon - 0.01, lon + 0.01, lat - 0.007, lat + 0.007];
  const page = {
    de: "https://www.armee.ch/schiessanzeigen/0000.000",
    en: "https://www.armee.ch/shootingrangebulletin/0000.000",
    fr: "https://www.armee.ch/avisdetir/0000.000",
    it: "https://www.armee.ch/avvisoditiro/0000.000",
  };
  const times = [
    { from: "08:00", to: "12:00" },
    { from: "13:00", to: "17:00" },
  ];
  return {
    until: daysBefore(today, -9),
    zones: {
      sample: {
        range: "Furka",
        zone: "Zielgebiet Nord",
        outline: [
          [
            [
              [west, south],
              [east, south],
              [east, north],
              [west, north],
              [west, south],
            ],
          ],
        ],
        page,
        days: { [nextDay(today)]: { times, notice: page } },
      },
    },
  };
}

/** The square of about 1.5 km around a place. */
function squareAround({ lon, lat }: LonLat): WildlifeZone["outline"] {
  const [west, east, south, north] = [lon - 0.01, lon + 0.01, lat - 0.007, lat + 0.007];
  return [
    [
      [
        [west, south],
        [east, south],
        [east, north],
        [west, north],
        [west, south],
      ],
    ],
  ];
}

/**
 * Made-up zones: on the snowshoe tours from Les Rosalys a reserve in season all year and a rest zone whose season starts
 * three days after `today`; around the target of the ski tour without a line one with a season in words.
 */
function sampleWildlife(tours: readonly NoticeTour[], today: string): Record<string, WildlifeZone> {
  const withLine = tours.find(({ line, waypoints }) => line && waypoints.some(({ name }) => /Moléson/.test(name)));
  const middle = withLine?.line?.[Math.floor(withLine.line.length / 2)] ?? { lon: 0, lat: 0 };
  const target = tours.flatMap(({ waypoints }) => waypoints).find(({ name }) => /Landvogtehore/.test(name));
  const dayOf = (days: number) => daysBefore(today, -days).split("-").slice(1).toReversed().join(".");
  const season = `${dayOf(3)}. - ${dayOf(90)}.`;
  const zone: WildlifeZone = {
    kind: "rest-zone",
    name: "Les Rosalys (Nr. 1.0)",
    rule: {
      de: "Zutrittsverbot abseits der eingezeichneten Wege, Leinenpflicht",
      fr: "Accès interdit hors des chemins indiqués, laisse obligatoire",
      it: "Divieto di accesso fuori dai sentieri segnalati, obbligo del guinzaglio",
    },
    isBinding: false,
    season,
    period: parseSeason(season),
    extra: null,
    lang: "de",
    url: null,
    outline: squareAround(middle),
  };
  return {
    "rest-zone:1": zone,
    "reserve:1": {
      ...zone,
      kind: "reserve",
      name: "Moléson (Nr. 2.00)",
      isBinding: true,
      season: "01.01.-31.12.",
      period: parseSeason("01.01.-31.12."),
      extra: "les chiens doivent être tenus en laisse",
      lang: "fr",
      url: "https://www.bafu.admin.ch/districts-francs",
    },
    "rest-zone:2": {
      ...zone,
      name: "Tälti (Nr. 3.0)",
      season: "16.12. bis Ende Skisaison.",
      period: null,
      outline: squareAround(target ?? { lon: 0, lat: 0 }),
    },
  };
}

/**
 * Copies of the hike, as hikes only, under new IDs and numbered titles: enough of them fill
 * more than one page of results, for the browser test of "Mehr anzeigen".
 */
function hikeCopies(count: number): unknown[] {
  return Array.from({ length: count }, (_, i) => ({
    ...route1489451,
    document_id: 900_001 + i,
    activities: ["hiking"],
    locales: route1489451.locales.map((locale) => ({ ...locale, title: `${locale.title} ${i + 2}` })),
  }));
}

/** One hut with its own website, one with the SAC's page. */
const HUT_LINKS: Record<string, PlaceLink> = {
  ["Badushütte"]: { url: "https://www.badushuette.ch/", source: "openstreetmap" },
  "Sewenhütte SAC": { url: "https://www.sac-cas.ch/de/huetten-und-touren/sac-tourenportal/2147000247", source: "sac" },
};

/**
 * Loads the sample tours as of `now`, travel times and the forecast for 5 days, the
 * avalanche bulletin for 2 days from `today` (YYYY-MM-DD), measured snow, recent reports, closures, firing and
 * wildlife zones: the browser tests search the real tomorrow. `hikeCopies` adds that many copies of the hike, `stages` makes the second hiking route one
 * of two stages.
 */
export async function seedSample(
  db: Db,
  now: Date,
  today: string,
  { hikeCopies: copies = 0, stages = false } = {},
): Promise<void> {
  // Those of a sample loaded before, which the imports would choose the stops by.
  await db.delete(stopWalks);
  await replaceStops(db, STOPS, now, UNTIMED_STOPS);
  const routes = [...ROUTES, ...hikeCopies(copies)];
  const places = await readNamedPlaces(NAMES);
  for (const raw of routes) {
    // The fixtures were saved without a version.
    const payload = trimRoute(raw, places) as { document_id: number; version?: number };
    await saveRecord(db, "route", { id: payload.document_id, version: payload.version ?? 1, payload, fetchedAt: now });
  }
  const mappings = routes.map((raw) => mapRoute(trimRoute(raw, places), places, now.toISOString()));
  const coverage = await writeDayTours(db, mappings, now);
  await setMeta(db, "tours", { importedAt: now.toISOString(), coverage }, now);
  // The hike belongs to a second, made-up route with another grade, so it is listed with that link.
  const { route, stage } = pazolastock;
  const second = {
    route: { ...route, NrR: "9676", NameR: "Rheinquelle-Rundweg" },
    stage: { ...stage, NrR: "9676", NrEtappe: stages ? 1 : 0, TechnikE: "easy" },
  };
  const nextStage = { route: second.route, stage: { ...furkaBike.stage, NrR: "9676", NrEtappe: 2, TechnikE: "easy" } };
  for (const [source, routes] of [
    ["mountainbikeland", [furkaBike]],
    ["veloland", [lungerersee]],
    ["wanderland", [pazolastock, second, ...(stages ? [nextStage] : [])]],
  ] as const) {
    await runAstraImport({
      db,
      source,
      data: {
        routes: routes.map((entry) => entry.route),
        stages: routes.map((entry) => ({ ...entry.stage, geom: Buffer.from(entry.stage.geom, "base64") })),
        ways: [...furkaBike.ways, ...pazolastock.ways, ...lungerersee.ways].map((way) => ({
          ...way,
          geom: Buffer.from(way.geom, "base64"),
        })),
      },
      places,
      now: () => now,
    });
  }
  await runSwisstopoImport({
    db,
    // A second route to the same target, made up on the same line, for the browser test of the variants.
    routes: parseRoutes(
      "snowshoe",
      [moleson.row, variantOf(moleson.row)].map((row) => ({ ...row, geom: Buffer.from(moleson.geom, "base64") })),
    ),
    elevationsOf: () => Promise.resolve([...moleson.elevations, ...moleson.elevations]),
    places,
    now: () => now,
  });
  for (const [source, trail] of [
    ["snowshoe_trails", realp],
    ["winter_trails", reussenbiel],
  ] as const) {
    await runTrailsImport({
      db,
      source,
      trails: [{ ...trail, geom: Buffer.from(trail.geom, "base64") }],
      places,
      now: () => now,
    });
  }
  await runCrossCountryImport({
    db,
    styles: new Map([["471", ["classic", "skating"]]]),
    trails: [{ ...andermatt, geom: Buffer.from(andermatt.geom, "base64") }],
    places,
    now: () => now,
  });
  await runFerratasImport({
    db,
    pieces: diavolo.pieces,
    names: parseRoadNames(diavolo.names),
    osm: parseViaFerratas(diavolo.osm),
    elevationsOf: () => Promise.resolve(diavolo.elevations),
    places,
    now: () => now,
  });
  // A third longer than the straight line, a little uphill to the stop.
  await db.execute(
    sql`INSERT INTO stop_walks (node_id, stop_id, distance_m, ascent_m, descent_m, minutes)
        SELECT id, stop_id, round(stop_distance_m * 1.33), 120, 30, 25 FROM nodes WHERE stop_distance_m > ${STOP_THERE_M}::int`,
  );
  await setMeta(db, WALKS_KEY, { inputs: "sample" }, now);
  const travel = sampleTravel(today);
  await saveTravelRows(db, travel.rows, { firstDate: today, lastDate: travel.lastDate }, now);
  // The import matches waypoints to MeteoSwiss's points and starts to swisstopo's localities;
  // here the Oberalp traverse's starts get Andermatt's local forecast page and Six Madun its own.
  await db.execute(
    sql`UPDATE nodes SET locality_name = 'Andermatt', forecast_place = 'andermatt/6490', forecast_page_exists = true
        WHERE kind = 'access-point' AND ST_X(position) > 8.55`,
  );
  await db.execute(
    sql`UPDATE nodes SET locality_name = NULL, forecast_place = 'six-madun', forecast_page_exists = true
        WHERE kind = 'summit' AND name LIKE 'Six Madun%'`,
  );
  const weather = sampleWeather(await waypointNodes(db), today);
  const nodes = await waypointNodes(db);
  await saveWeatherDays(
    db,
    { days: weather.days, maps: sampleMaps(weather.days.map(({ day }) => day)) },
    { firstDate: today, lastDate: weather.lastDate },
    now,
  );
  await saveAvalancheDays(db, sampleAvalanche(nodes, today, now), now);
  await saveMeasuredSnow(db, sampleSnow(await snowTours(db), now), now);
  await saveRecentReports(db, await sampleReports(db, today), now);
  const [hike] = await queryRows<{ id: number }>(
    db,
    sql`SELECT id FROM legs WHERE source = 'wanderland' AND same_as IS NULL AND title LIKE 'Pazolastock%'`,
  );
  const [ride] = await queryRows<{ id: number }>(
    db,
    sql`SELECT id FROM legs WHERE activity = 'cycling' AND same_as IS NULL`,
  );
  const closable = await closureTours(db);
  await saveTrailClosures(
    db,
    matchClosures(closable, [...sampleClosure(closable, hike?.id), ...sampleClosureOnCycling(closable, ride?.id)]),
    now,
  );
  const all = await noticeTours(db, TOUR_ACTIVITIES);
  const bikeLine = all.find(({ activity, line }) => activity === "mountain_biking" && line)?.line ?? [];
  await saveFiringNotices(db, matchFiring(all, sampleFiring(bikeLine, today)), now);
  const onSnow = await noticeTours(db, ON_SNOW);
  await saveWildlifeZones(db, matchWildlife(onSnow, sampleWildlife(onSnow, today)), now);
  const huts = await placeNodes(db, "hut");
  await savePlaceLinks(
    db,
    {
      ...Object.fromEntries(huts.flatMap(({ id, name }) => (HUT_LINKS[name] ? [[id, HUT_LINKS[name]]] : []))),
      // Les Diablerets, Isenau: a lift without timetable data.
      [stopKey("8501009")]: { url: "https://www.villars-diablerets.ch/", source: "by-hand" },
      [trailKey("471")]: { url: "https://imholzsport-andermatt.ch/winter/filiale-nordic-house/", source: "centers" },
    },
    now,
  );
}

/** The sample of `npm run dev:sample` and `npm run e2e:db`: the same, so the browser tests pass on either database. */
export function seedLocalSample(db: Db, today = swissDate(new Date())): Promise<void> {
  return seedSample(db, new Date("2026-12-14T03:00:00Z"), today, { hikeCopies: 19, stages: true });
}
