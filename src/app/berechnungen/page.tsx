import type { ReactNode } from "react";
import { ContentPage } from "@/app/components/ContentPage";
import { ExternalLink } from "@/app/components/ExternalLink";
import { pageMetadata } from "@/app/seo";
import { ACTIVITY_PROFILES, isOnSnow, ratesOnlyAvalanche, type ActivityProfile, type Limit } from "@/lib/activities";
import { CARRY_M } from "@/lib/conditions/rating";
import { formatNumber } from "@/lib/format";
import { getMessages } from "@/lib/i18n";
import { de } from "@/lib/i18n/de";
import { MIN_SHARED_KM, NEAR_KM } from "@/lib/notices/crossing";
import { MAX_REPORTS, REPORT_DAYS } from "@/lib/reports/recent";
import { MAX_ON_MAP } from "@/lib/tours/variant-group";
import { MAX_ENDS_KM, ON_PATHS, ON_SNOW, SAME_TRAIL_SHARE, VARIANT_SHARE } from "@/lib/tours/same-tour";
import { END_KM, END_STOP_KM, LOCAL_NAME_KM, MAX_GAP_KM, ON_ROUTE_KM, TOP_ABOVE_M } from "@/lib/tours/named-places";
import { MISSING_CANTONS } from "@/lib/sources/bafu-zones/cantons";
import { MIN_HUT_M } from "@/lib/sources/swissnames/place";
import { MAX_NEXT_STOP_DISTANCE_M, MAX_STOP_CLIMB_M, MAX_STOP_DISTANCE_M, STOP_THERE_M } from "@/lib/tours/imported";
import { MAX_AGE_DAYS, MAX_ELEVATION_M, MAX_KM } from "@/lib/snow/stations";
import { HUBS, HUBS_PER_STOP } from "@/lib/travel/hubs";
import { ORIGINS } from "@/lib/travel/origins";
import { clockTime } from "@/lib/travel/stop";
import { TOUR_ACTIVITIES, type TourActivity } from "@/lib/tours/tour";
import { LIGHTNING_RADIUS_KM, MAX_ICE_DAYS, THUNDERSTORM_LPI } from "@/lib/weather/day";

// An explanation in German only, like the privacy and legal pages: written here, not in the
// UI dictionary. Every limit comes from the activity profiles, so page and code agree.

export const metadata = pageMetadata({
  path: "/berechnungen",
  title: "So rechnet Gipfelfenster",
  description:
    "Wie Gipfelfenster die Reisezeit mit dem ÖV berechnet und Wetter, Schnee und Lawinengefahr jeder Tour bewertet: was die Werte bedeuten, Grenzwerte und Quellen.",
});

const SKI = ACTIVITY_PROFILES.skitouring;
const ALPINE = ACTIVITY_PROFILES.mountaineering;
const ICE = ACTIVITY_PROFILES.ice_climbing;
const number = (value: number) => formatNumber(value, "de-CH");
const hour = (value: number) => `${String(value).padStart(2, "0")}:00`;

/** "a, b und c" */
const listed = (items: string[]) =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} und ${items.at(-1) ?? ""}`;

/** After "bei": the tour types in the dative plural. */
const AFTER_BEI: Record<TourActivity, string> = {
  skitouring: "Skitouren",
  snowshoeing: "Schneeschuhtouren",
  winter_hiking: "Winterwanderungen",
  hiking: "Wanderungen",
  via_ferrata: "Klettersteigtouren",
  mountaineering: "Hochtouren",
  rock_climbing: "Kletterrouten",
  ice_climbing: "Eisklettern",
  mountain_biking: "Mountainbiketouren",
};

const activitiesWhere = (test: (profile: ActivityProfile) => boolean) =>
  TOUR_ACTIVITIES.filter((activity) => test(ACTIVITY_PROFILES[activity]));

const where = (test: (profile: ActivityProfile) => boolean) =>
  listed(activitiesWhere(test).map((activity) => AFTER_BEI[activity]));

/** What makes a value fair and poor for one tour type (null: no such limit); null: not rated. */
type Cells = { fair: string | null; poor: string | null };
type LimitsOf = (profile: ActivityProfile) => Cells | null;

/** Weather limits count above the value ("mehr als"). */
const more = (limit: Limit | null, unit: string): Cells | null =>
  limit && { fair: `mehr als ${number(limit.fair)} ${unit}`, poor: `mehr als ${number(limit.poor)} ${unit}` };

const ANY_PRECIPITATION = "ab 0,1 mm/h";
const POSSIBLE_THUNDERSTORM = "über 0 J/kg";

const THUNDERSTORM_LIMITS: LimitsOf = ({ weatherLimits: { thunderstorm } }) => {
  if (thunderstorm === null) {
    return null;
  }
  return thunderstorm === "poor"
    ? { fair: null, poor: POSSIBLE_THUNDERSTORM }
    : { fair: POSSIBLE_THUNDERSTORM, poor: `ab ${number(THUNDERSTORM_LPI)} J/kg` };
};

/** Any precipitation is fair, or poor where the poor limit is 0. */
const PRECIPITATION_LIMITS: LimitsOf = ({ weatherLimits: { rainMmH } }) => {
  if (!rainMmH) {
    return null;
  }
  return rainMmH.poor === 0
    ? { fair: null, poor: ANY_PRECIPITATION }
    : { fair: ANY_PRECIPITATION, poor: `mehr als ${number(rainMmH.poor)} mm/h` };
};

const GUST_LIMITS: LimitsOf = ({ weatherLimits }) => more(weatherLimits.gustKmh, "km/h");

/** Wind chill counts at the value and below. */
const WIND_CHILL_LIMITS: LimitsOf = ({ weatherLimits: { windChillC } }) =>
  windChillC && {
    fair: `${number(windChillC.fair)} °C und kälter`,
    poor: `${number(windChillC.poor)} °C und kälter`,
  };

const HEAT_LIMITS: LimitsOf = ({ weatherLimits }) => more(weatherLimits.heatC, "°C");

const FOG_LIMITS: LimitsOf = ({ weatherLimits }) =>
  weatherLimits.fog ? { fair: "Sicht unter 1 km", poor: null } : null;

const SNOW_LIMITS: LimitsOf = ({ snow }) => {
  if (snow?.kind === "need") {
    return { fair: `unter ${snow.goodFromCm} cm`, poor: `unter ${snow.fairFromCm} cm` };
  }
  if (snow?.kind === "hazard") {
    return {
      fair: snow.fairFromCm === snow.poorFromCm ? null : `ab ${snow.fairFromCm} cm`,
      poor: `ab ${snow.poorFromCm} cm`,
    };
  }
  return null;
};

const WET_GROUND_LIMITS: LimitsOf = ({ wetGround }) =>
  wetGround && { fair: `ab ${number(wetGround.fairFromMm)} mm`, poor: `ab ${number(wetGround.poorFromMm)} mm` };

const COLD_SPELL_LIMITS: LimitsOf = ({ coldSpell }) =>
  coldSpell && {
    fair: `${coldSpell.fairFromDays} bis ${coldSpell.goodFromDays - 1} Eistage`,
    poor: `weniger als ${coldSpell.fairFromDays} Eistage`,
  };

const AVALANCHE_LIMITS: LimitsOf = ({ avalanche }) =>
  avalanche && {
    fair: avalanche.fairFrom === avalanche.poorFrom ? null : `Stufe ${avalanche.fairFrom}`,
    poor: `ab Stufe ${avalanche.poorFrom}`,
  };

// Fixed thirds, so every table on the page lines up, whatever its text.
const TABLE = "mt-3 w-full table-fixed border-collapse text-left text-xs";
const CAPTION = "mb-1 text-left text-xs font-semibold text-rock-900";
const HEAD_ROW = "border-b border-rock-200 text-rock-500";
const ROW = "border-b border-rock-100";
const CELL = "py-1 pr-3 align-top";

function LimitCell({ value }: { value: string | null }) {
  return (
    <td className={CELL}>
      {value ?? (
        <>
          <span aria-hidden="true">–</span>
          <span className="sr-only">kein Grenzwert</span>
        </>
      )}
    </td>
  );
}

/**
 * The limits of one value for every tour type, side by side: tour types with the same limits share
 * a row, and the ones that don't rate it are named below.
 */
function Limits({ of }: { of: LimitsOf }) {
  const names = getMessages("de").filters.activities;
  const rows = new Map<string, { activities: TourActivity[]; cells: Cells }>();
  const notRated: TourActivity[] = [];
  for (const activity of TOUR_ACTIVITIES) {
    const cells = of(ACTIVITY_PROFILES[activity]);
    if (!cells) {
      notRated.push(activity);
      continue;
    }
    const key = `${cells.fair ?? ""}|${cells.poor ?? ""}`;
    const row = rows.get(key) ?? { activities: [], cells };
    row.activities.push(activity);
    rows.set(key, row);
  }
  return (
    <>
      <table className={TABLE}>
        <caption className={CAPTION}>Grenzwerte</caption>
        <colgroup>
          <col className="w-1/3" />
          <col className="w-1/3" />
          <col className="w-1/3" />
        </colgroup>
        <thead>
          <tr className={HEAD_ROW}>
            <th scope="col" className={`${CELL} font-medium`}>
              Tourenart
            </th>
            <th scope="col" className={`${CELL} font-medium`}>
              mittel
            </th>
            <th scope="col" className={`${CELL} font-medium`}>
              schlecht
            </th>
          </tr>
        </thead>
        <tbody>
          {[...rows.values()].map(({ activities, cells }) => (
            <tr key={activities.join()} className={ROW}>
              <th scope="row" className={`${CELL} font-normal text-rock-800`}>
                {activities.map((activity) => names[activity]).join(", ")}
              </th>
              <LimitCell value={cells.fair} />
              <LimitCell value={cells.poor} />
            </tr>
          ))}
        </tbody>
      </table>
      {notRated.length > 0 && (
        <p className="mt-1 text-xs text-rock-500">
          Nicht bewertet bei {listed(notRated.map((activity) => AFTER_BEI[activity]))}.
        </p>
      )}
    </>
  );
}

/** What the values mean in practice: a value or range, and what it's like on a tour. */
function Scale({ value, rows }: { value: string; rows: [string, string][] }) {
  return (
    <table className={TABLE}>
      <caption className={CAPTION}>Was die Werte bedeuten</caption>
      <colgroup>
        <col className="w-1/3" />
        <col className="w-2/3" />
      </colgroup>
      <thead>
        <tr className={HEAD_ROW}>
          <th scope="col" className={`${CELL} font-medium`}>
            {value}
          </th>
          <th scope="col" className={`${CELL} font-medium`}>
            Auf der Tour
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([range, meaning]) => (
          <tr key={range} className={ROW}>
            <th scope="row" className={`${CELL} font-normal text-rock-800`}>
              {range}
            </th>
            <td className={CELL}>{meaning}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The longer explanation of a block, folded: model, sources, caveats. */
function More({ children }: { children: ReactNode }) {
  return (
    <details className="mt-3">
      <summary className="cursor-pointer font-medium text-glacier-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-glacier-600">
        Mehr dazu
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  );
}

export default function CalculationsPage() {
  const messages = getMessages("de");
  const { travel, weather, avalanche } = SKI;
  return (
    <ContentPage messages={messages} title="So rechnet Gipfelfenster" updated="Stand: Dezember 2026">
      <section>
        <h2>Kurz erklärt</h2>
        <p>
          Für jede Tour und jeden Tag fasst Gipfelfenster viele Werte zu je einer Stufe für das Wetter und für die
          Verhältnisse zusammen: gut, mittel oder schlecht. Mit diesen Stufen kannst du die Touren filtern. Die Stufe
          ist berechnet: Gipfelfenster vergleicht die Werte der Prognose und des Lawinenbulletins mit Grenzwerten, die
          von der Art der Tour abhängen. Welche Werte zählen und ab wann, steht weiter unten.
        </p>
        <ul>
          <li>
            <strong>Gut:</strong> Kein Wert liegt im Bereich «mittel» oder «schlecht». Die Grenzwerte für «mittel» sind
            so gewählt, dass die Werte darunter für eine erfahrene Person keine Erschwernis erwarten lassen.
          </li>
          <li>
            <strong>Mittel:</strong> Mindestens ein Wert liegt im Bereich «mittel», keiner im Bereich «schlecht». Die
            Werte sind nicht ideal; die Grenzwerte für «schlecht» sind so gewählt, dass die Tour für eine erfahrene
            Person darunter in der Regel noch gut machbar ist.
          </li>
          <li>
            <strong>Schlecht:</strong> Mindestens ein Wert liegt im Bereich «schlecht».
          </li>
        </ul>
        <p>
          Die Bereiche stehen bei jedem Wert weiter unten. Es zählt der schlechteste Wert, über alle Wegpunkte der Tour,
          am Vormittag und am Nachmittag. Unter der Tabelle einer Tour steht, woher ihre Werte stammen und von wann sie
          sind.
        </p>
        <p>
          Auf der Karte hat jede Tour nur ein Symbol: Es zeigt die schlechtere der beiden Bewertungen, Wetter oder
          Verhältnisse. Fehlt eine davon, zeigt es die andere. Wählst du eine Tour, siehst du beide.
        </p>
        <p>
          Die Grenzwerte sind Faustregeln (Heuristiken): Gipfelfenster hat sie nach Angaben von Wetterdiensten, dem SLF
          und Bergsportquellen festgelegt. Sie sind nicht wissenschaftlich überprüft und passen nicht für jede Tour,
          jede Person und jeden Tag.
        </p>
        <p>
          <strong>Gut heisst nicht sicher.</strong> Die Stufe sagt nur etwas über die Werte, die Gipfelfenster kennt:
          nicht über das Gelände, die Steilheit der Hänge, die Schwierigkeit der Route, deine Erfahrung oder die
          Verhältnisse vor Ort. Prognosen können falsch sein. Du entscheidest, ob und wie du eine Tour machst; die Stufe
          ersetzt keine eigene Planung und keine Beurteilung vor Ort.
        </p>
      </section>

      <section>
        <h2>Welche Touren du siehst</h2>
        <p>
          Gipfelfenster übernimmt alle Touren seiner Quellen. Ohne andere Wahl siehst du jene, die beide Punkte
          erfüllen; die übrigen findest du unter «{de.filters.advanced}»:
        </p>
        <ul>
          <li>
            <strong>{de.filters.stops}:</strong> Höchstens {number(MAX_STOP_DISTANCE_M / 1000)} km Luftlinie vom Start
            und vom Ende liegt eine Haltestelle. Ist sie mehr als {number(STOP_THERE_M)} m entfernt, zählt sie nur, wenn
            sie höchstens {number(MAX_STOP_CLIMB_M)} m höher oder tiefer liegt. Es zählt nur die nächste Haltestelle,
            auch wenn eine andere etwas weiter weg besser passt. Das hängt nicht vom gewählten Tag ab.
          </li>
          <li>
            <strong>Verbindung:</strong> An diesem Tag gibt es eine Verbindung hin und zurück.
          </li>
        </ul>
        <p>
          Bei «{de.tour.ends.descent}» beschreibt die Quelle einen anderen Abstieg, zeichnet ihn aber nicht ein. Das
          Ende ist dann nicht bekannt. Ob eine Tour mehrere Tage dauert, steht höchstens bei ihrer Quelle; bewertet ist
          immer nur der gewählte Tag.
        </p>
        <p>
          Fehlt einer Tour ein Wert, siehst du sie nur, solange du den passenden Filter offen lässt. Eine Ausnahme sind{" "}
          {where(ratesOnlyAvalanche)} ohne <a href="#lawinengefahr">Lawinenbulletin</a>.
        </p>
      </section>

      <section>
        <h2>Reisezeit</h2>
        <p>
          Die Reisezeit ist die Summe der kürzesten Hinfahrt und der kürzesten Rückfahrt mit dem ÖV ab der gewählten
          Haltestelle, ohne Wahl ab {ORIGINS[0].name}, nach Fahrplan und ohne Verspätungen:
        </p>
        <ul>
          <li>
            <strong>Hinfahrt:</strong> die kürzeste Verbindung zur Haltestelle am Start mit Ankunft bis{" "}
            {clockTime(travel.arriveBy)}.
          </li>
          <li>
            <strong>Rückfahrt:</strong> die kürzeste Verbindung ab der Haltestelle am Ende, mit Abfahrt zwischen{" "}
            {clockTime(travel.leaveFrom)} und {travel.leaveByAfterSunset} Minuten nach Sonnenuntergang dort.
          </li>
          <li>
            <strong>Haltestelle:</strong> die nächstgelegene. Hat sie an diesem Tag keine passende Verbindung, zählt die
            nächste im Umkreis von {number(MAX_NEXT_STOP_DISTANCE_M / 1000)} km Luftlinie. Der Fussweg ist nicht
            eingerechnet.
          </li>
        </ul>
        <p>
          Führt eine Tour an einen anderen Ort, gilt die Richtung, in der ihre Wegpunkte aufgeführt sind. Ist Start oder
          Ende nicht bekannt oder ohne Haltestelle in der Nähe, zeigt Gipfelfenster keine Reisezeit. Dasselbe gilt für
          Haltestellen, die in den Fahrplandaten fehlen, vor allem Sesselbahnen und saisonale Busse. Wie lange die Tour
          selbst dauert, schätzt Gipfelfenster nicht: Ob die Zeit dazwischen reicht, entscheidest du. Nennt die Quelle
          eine Aufstiegs-, Abstiegs- oder Gehzeit, steht sie unverändert auf der Seite der Tour, ebenso die Distanz. Die
          Liste, die Filter und die Bewertungen verwenden sie nicht.
        </p>
        <More>
          <p>
            Die Rückfahrt zählt bis nach Sonnenuntergang, denn man ist unterwegs, solange es hell ist. Sind mehrere
            Verbindungen gleich kurz, zählt die späteste.
          </p>
          <p>
            Gipfelfenster berechnet die Verbindungen jede Nacht ab {HUBS.length} grossen Bahnhöfen. Startest du an einer
            anderen Haltestelle, setzt es die Reise aus zwei Teilen zusammen: von deiner Haltestelle zu einem der{" "}
            {HUBS_PER_STOP} dieser Bahnhöfe, die du am schnellsten erreichst, und nach dem Umsteigen dort weiter zur
            Tour. Für die Rückfahrt gilt dasselbe in umgekehrter Richtung. Die Reisezeit kann deshalb länger sein als
            mit der schnellsten Verbindung, etwa wegen eines Umwegs über den Bahnhof, aber nie kürzer. Die Links zum
            SBB-Fahrplan zeigen die tatsächlichen Verbindungen.
          </p>
        </More>
      </section>

      <section>
        <h2>Schwierigkeit</h2>
        <p>
          Die Schwierigkeit stammt aus der Quelle der Tour. Ski- und Schneeschuhtouren zeigt Gipfelfenster auf den
          Skalen des SAC, die swisstopo und der SAC selbst verwenden. Bei Wanderungen zeigt Gipfelfenster sie auf der
          Wanderskala des SAC (T1 bis T6), bei Mountainbiketouren auf der Singletrail-Skala (S0 bis S5). Verwendet eine
          Quelle eine andere Skala, rechnet Gipfelfenster ihre Angaben um:
        </p>
        <ul>
          <li>
            <strong>Wanderland Schweiz:</strong> «Leicht» wird zu T1 und «mittel» zu T2–T3; eine Tour mit T2–T3 findest
            du unter beiden Stufen. Hindernisfreie Wege zeigt Gipfelfenster als T1, weil ihre Stufe angibt, wie
            schwierig sie im Rollstuhl sind.
          </li>
          <li>
            <strong>Signalisierte Schneeschuhrouten:</strong> «Leicht» wird zu WT1–WT2, «mittel» zu WT2 und «schwer» zu
            WT3; eine Tour mit WT1–WT2 findest du unter beiden Stufen.
          </li>
          <li>
            <strong>Mountainbikeland Schweiz:</strong> «Leicht» wird zu S0, «mittel» zu S1 und «schwierig» zu S2. Auf
            schwierigen Routen sind ausnahmsweise auch Stellen mit S3 möglich.
          </li>
          <li>
            <strong>Signalisierte Winterwanderwege:</strong> Sie haben keine Schwierigkeit, denn die Quelle gibt keine
            an. Der Filter fehlt deshalb bei dieser Tourenart.
          </li>
          <li>
            <strong>Camptocamp, Mountainbiketouren:</strong> V1 bis V4 werden zu S0 bis S3. V5 entspricht S4 bis S5;
            eine solche Tour findest du unter beiden Stufen.
          </li>
        </ul>
        <More>
          <p>
            Für die Mountainbike-Skala von Camptocamp gibt es keine offizielle Umrechnung. Gipfelfenster stützt sich auf
            die Beschreibungen beider Skalen. Camptocamp bewertet zudem die Route als Ganzes, einzelne kurze Stellen
            können schwieriger sein.
          </p>
          <p>
            Die Umrechnung für Wanderland und Mountainbikeland Schweiz folgt dem Handbuch «Schwierigkeitsgrade
            Langsamverkehr» von SchweizMobil (2020). Es legt fest, welche Stufen der beiden Skalen auf einer leichten,
            mittleren oder schwierigen Route vorkommen.
          </p>
          <p>
            Für die signalisierten Schneeschuhrouten nennt das Handbuch keine Stufen des SAC. Gipfelfenster stützt sich
            auf seine Beschreibungen: Leicht ist nicht steil und in der Regel ungefährlich, mittel ist mässig steil und
            teilweise exponiert, schwer ist oft steil und exponiert. WT1 und WT2 sind gleich steil, aber nur bei WT1
            besteht laut SAC keine Lawinengefahr. Das sagt «leicht» nicht aus, deshalb steht es für beide.
          </p>
        </More>
      </section>

      <section>
        <h2>Touren aus mehreren Quellen</h2>
        <p>
          Gibt es eine Tour in mehreren Quellen, zeigt Gipfelfenster sie nur einmal, mit den Werten und Wegpunkten der
          offiziellen Quelle: swisstopo und SAC oder SchweizMobil. Von Camptocamp kommen die Berichte dazu. Auf der
          Seite der Tour stehen unter «{de.tour.sections.sources}» die Links zu den einzelnen Quellen.
        </p>
        <More>
          <p>
            Ob zwei Einträge dieselbe Tour sind, sagen die Quellen nicht. Gipfelfenster berechnet es aus den
            eingezeichneten Routen: Beide müssen auf mindestens {ON_PATHS.share * 100} % ihrer Länge höchstens{" "}
            {ON_PATHS.km * 1000} m auseinanderliegen. Bei einer Überschreitung dürfen zudem die beiden Startorte und die
            beiden Zielorte je höchstens {formatNumber(MAX_ENDS_KM, "de-CH")} km auseinanderliegen. Touren ohne
            eingezeichnete Route lassen sich nicht vergleichen und können darum doppelt vorkommen.
          </p>
          <p>
            Bei Ski- und Schneeschuhtouren müssen beide Einträge auf denselben Gipfel führen. Spuren im Schnee weichen
            stärker voneinander ab als Wege. Darum genügt es dort, wenn die Routen auf mindestens {ON_SNOW.share * 100}{" "}
            % ihrer Länge höchstens {ON_SNOW.km * 1000} m auseinanderliegen.
          </p>
          <p>
            Einige signalisierte Schneeschuh- und Winterwanderwege führen auf weiten Teilen derselben Strecke. Zwei
            davon gelten erst als dieselbe Tour, wenn sie auf mindestens {SAME_TRAIL_SHARE * 100} % ihrer Länge
            übereinstimmen.
          </p>
          <p>
            Führen mehrere Touren zum selben Ziel, verweisen sie auf ihren Seiten unter «{de.tour.sections.moreRoutes}»
            aufeinander, auch wenn sie an verschiedenen Orten beginnen oder aus verschiedenen Quellen stammen. Als Ziel
            gilt der Wegpunkt, den der Titel nennt, sonst der höchste Gipfel, Pass oder die höchste Hütte. Sie sind nach
            Schwierigkeit nummeriert, die leichteste zuerst, bei gleicher Schwierigkeit von Westen nach Osten nach ihrem
            Start. Zuerst stehen höchstens {MAX_ON_MAP} davon, dieselben wie auf der Karte, die übrigen erscheinen mit
            «Alle anzeigen». Bei Fels- und Eisklettereien stehen unter «{de.tour.sections.moreClimbs}» die anderen am
            selben Ort.
          </p>
          <p>
            Auf der Seite einer Tour stehen unter «{de.tour.sections.stages}» die benachbarten Etappen einer
            signalisierten Route. Dazu kommen Touren desselben Typs, die dort enden, wo die Tour beginnt, oder dort
            beginnen, wo sie endet: an einer Hütte, einem Gipfel oder einem Pass ohne Haltestelle im Umkreis von{" "}
            {number(STOP_THERE_M)} m oder am Ziel der Tour. Eine Tour hin und zurück kann auch an ihrem Ziel enden, eine
            Überschreitung zählt nur in der beschriebenen Richtung. In einem Dorf oder an einem Bahnhof stehen keine,
            weil dort viele Touren beginnen, die sonst nichts verbindet. Ob sich das an einem Tag machen lässt,
            entscheidest du.
          </p>
          <p>
            Aus solchen Etappen kannst du eine eigene Tour zusammenstellen. Die Reisezeit zählt dann die Hinfahrt am
            ersten und die Rückfahrt am letzten Tag. Wetter und Verhältnisse stehen bei jeder Etappe für ihren Tag. Von
            einer Tour, die zu einer Hütte und zurück führt, zählt nur der Aufstieg, wenn die nächste Etappe bei der
            Hütte beginnt, und nach der Nacht dort nur der Abstieg.
          </p>
          <p>
            Signalisierte Wanderungen, Winterwanderungen und Velotouren haben nur dann ein solches Ziel, wenn sie keine
            Etappe sind und ihr Titel einen Gipfel, einen Pass oder eine Hütte nennt. Sonst sind sie Varianten, wenn sie
            einen grossen Teil des Wegs teilen, zum Beispiel wenn eine im Tal beginnt und die andere an der Bergstation:
            Die eine muss auf mindestens {VARIANT_SHARE.shorter * 100} % ihrer Länge der anderen folgen und diese auf
            mindestens {VARIANT_SHARE.longer * 100} % der einen. Dieselbe Route in der Gegenrichtung zählt nicht dazu.
          </p>
        </More>
      </section>

      <section>
        <h2>Tabelle der Wegpunkte</h2>
        <p>
          Die Tabelle zeigt für jeden Wegpunkt das Wetter am Vormittag und am Nachmittag und die Verhältnisse des Tages,
          mit einer Spalte für jeden Wert, den die Art der Tour bewertet. Werte, die mittel oder schlecht sind, sind
          farbig und fett markiert.
        </p>
        <More>
          <p>
            Die Wegpunkte stehen in der Reihenfolge, in der du die Tour gehst: entlang der Route, wo die Quelle sie
            eingezeichnet hat. Sonst ist die Reihenfolge geschätzt: der kürzeste Weg vom Start über alle Wegpunkte, bei
            einer Überschreitung zum anderen Ende, bei einer Rundtour zurück zum Start. Die Luftlinie kennt das Gelände
            nicht; ein Wegpunkt jenseits eines Grats kann darum falsch eingereiht sein.
          </p>
          <p>
            Die Wegpunkte stammen aus den Namen der Landeskarte von swisstopo, bei allen Quellen nach denselben Regeln:
          </p>
          <ul>
            <li>
              <strong>Start und Ende:</strong> der Name von swisstopo, wenn es derselbe Ort ist: eine Hütte, ein Gipfel
              oder ein Pass im Umkreis von {END_KM * 1000} m, eine Haltestelle oder Bergbahn im Umkreis von{" "}
              {END_STOP_KM * 1000} m. Hat der Ort dort mehrere Namen, gilt der, den die Quelle verwendet, sonst der
              offizielle. Kennt swisstopo den Ort nicht, gilt der Name der Quelle. Nennt sie keinen, gilt der Name der
              Hütte, der Haltestelle oder der Flur, die dort liegt.
            </li>
            <li>
              <strong>Unterwegs:</strong> Gipfel, Pässe, Hütten, Gasthäuser (ab {number(MIN_HUT_M)} m Höhe) und
              Bergbahnen, höchstens {ON_ROUTE_KM * 1000} m neben der Route und etwa auf ihrer Höhe.
            </li>
            <li>
              <strong>Höchster Punkt:</strong> wenn die Route mehr als {TOP_ABOVE_M} m über alle anderen Wegpunkte
              steigt, wenn möglich mit einem Flurnamen im Umkreis von {LOCAL_NAME_KM * 1000} m.
            </li>
            <li>
              <strong>Lücken:</strong> Ist die Route mehr als {MAX_GAP_KM} km von jedem Wegpunkt entfernt, kommt dort
              eine Haltestelle oder ein Flurname dazu.
            </li>
          </ul>
          <p>
            Camptocamp nennt eigene Wegpunkte, auch Klettergebiete, Wasserfälle, Seen, Suonen und Flurnamen. Kennt
            swisstopo denselben Gipfel, denselben Pass oder dieselbe Hütte, gelten Name und Höhe von swisstopo. Auch die
            Ziele der SAC-Touren heissen so. Touren ohne eingezeichnete Route haben nur die Wegpunkte von Camptocamp.
          </p>
          <p>
            Den höchsten Punkt der Touren von Wanderland und Mountainbikeland Schweiz berechnet Gipfelfenster aus dem
            Höhenprofil.
          </p>
          <p>
            Camptocamp zählt den Aufstieg manchmal nicht ab dem Start, den Gipfelfenster zeigt, sondern ab einer Hütte,
            einer Bergstation oder dem Ende einer Strasse. Ist er mehr als 150 m und mehr als 20 % kleiner als die Höhe
            vom Start zum höchsten Punkt, sagt ein Hinweis beim Wert, ab wo er vermutlich gezählt ist. Das leitet
            Gipfelfenster aus dem tiefsten Punkt der Route, den verknüpften Hütten und den Ortsnamen von swisstopo ab.
            Der angegebene Wert bleibt unverändert, und auch die Filter und die Sortierung verwenden ihn.
          </p>
          <p>
            Bei den Ski- und Schneeschuhtouren von swisstopo und dem SAC ist nur das Ziel mit seiner Höhe angegeben. Es
            liegt dort, wo eine der Routen dorthin am offiziellen Ort mit diesem Namen vorbeiführt, sonst dort, wo die
            Höhe passt. Start und Ende nennt oft der Titel, etwa «Von Schwarzsee nach Jaun»: Der Ort zählt, wenn die
            Route dort beginnt oder wenn seine Höhe zum angegebenen Aufstieg passt. Sonst ist es das Ende der
            eingezeichneten Route, das am besten zu den angegebenen Höhenmetern passt. Passt keines, bleibt der Start
            unbekannt. Die Höhen entlang der Route stammen aus dem Höhenmodell DHM25 von swisstopo. Aufstieg und Abstieg
            sind immer die angegebenen.
          </p>
          <p>
            Bei {where(isOnSnow)} zeigt die Tabelle dazu den Neuschnee und gemessene Schneehöhen, damit du die Prognose
            prüfen kannst; bewertet werden die beiden nicht (siehe{" "}
            <a href="#gemessene-schneehoehe">Gemessene Schneehöhe und Neuschnee</a>).
          </p>
        </More>
      </section>

      <section>
        <h2>Wetter</h2>
        <p>
          Bewertet wird das Wetter tagsüber, von {hour(weather.from)} bis {hour(weather.to)} Uhr, bei Hochtouren ab{" "}
          {hour(ALPINE.weather.from)} Uhr, weil sie in der Nacht beginnen: je am Vormittag (bis {hour(weather.split)}{" "}
          Uhr) und am Nachmittag, an jedem Wegpunkt der Tour. Bewölkung allein zählt nicht: Ein grauer, trockener Tag
          ist gut.
        </p>
        <More>
          <p>
            Die Prognose stammt aus den Wettermodellen ICON-CH1 und ICON-CH2 von MeteoSchweiz, für jeden Punkt aus dem
            nächstgelegenen Modellfeld ähnlicher Höhe, die Temperatur auf seine Höhe umgerechnet. Ein Modell kennt
            einzelne Grate und Rinnen nicht: Vor Ort kann es windiger, kälter oder nasser sein.
          </p>
        </More>

        <h3 id="gewitter">Gewitter</h3>
        <p>
          Gipfelfenster erkennt Gewitter am Blitzpotenzial des Modells, dem höchsten im Umkreis von{" "}
          {LIGHTNING_RADIUS_KM} km um den Punkt. Bei {where((profile) => profile.weatherLimits.thunderstorm === "fair")}{" "}
          kannst du vor einem Gewitter umkehren; bei {where((profile) => profile.weatherLimits.thunderstorm === "poor")}{" "}
          kommst du von einem Drahtseil, einer Wand oder einem Grat nicht schnell weg.
        </p>
        <Scale
          value="Blitzpotenzial"
          rows={[
            ["0 J/kg", "Das Modell sieht kein Gewitter."],
            ["über 0 J/kg", "Ein Gewitter ist möglich, am Punkt oder in der Nähe."],
            [`ab ${number(THUNDERSTORM_LPI)} J/kg`, "Ein Gewitter ist wahrscheinlich, mit Blitz, Hagel und Sturmböen."],
          ]}
        />
        <Limits of={THUNDERSTORM_LIMITS} />
        <More>
          <p>
            Das Blitzpotenzial (in J/kg) misst, wie viel Energie eine Gewitterwolke hat, um elektrische Ladung zu
            trennen: aus dem Aufwind und dem Eis, Graupel und Wasser in der Wolke. Das Modell setzt eine Gewitterzelle
            oft ein paar Kilometer daneben, und ein Gewitter in der Nähe ist schon gefährlich; darum zählt das höchste
            im Umkreis. Ab {number(THUNDERSTORM_LPI)} J/kg ist ein Gewitter wahrscheinlich, und das Wetter ist bei jeder
            Tourenart, die Gewitter bewertet, schlecht. Bei{" "}
            {where((profile) => profile.weatherLimits.thunderstorm === null)} zählen Gewitter nicht: Im Winter sind sie
            selten, und ihr Niederschlag zählt ohnehin.
          </p>
        </More>

        <h3 id="niederschlag">Niederschlag</h3>
        <p>
          Es zählt die nasseste Stunde, Regen oder Schnee. Jeder Niederschlag macht das Wetter höchstens mittel; bei{" "}
          {where((profile) => profile.weatherLimits.rainMmH?.poor === 0)} macht er es schlecht: Nasser Fels, nasses Eis
          und nasse Drahtseile sind rutschig, und Schnee verdeckt Griffe und Spalten.
        </p>
        <Scale
          value="nasseste Stunde"
          rows={[
            ["0,1 mm/h", "Ein paar Tropfen oder Nieselregen; als Schnee ein paar Flocken."],
            ["0,5 mm/h", "Leichter Regen: Nach einer Stunde ist die Jacke nass. Als Schnee füllt sich die Spur."],
            ["1 mm/h", "Mässiger Regen: Ohne Regenschutz bist du in einer Stunde durchnässt."],
            ["2 mm/h", "Kräftiger Regen: Wege werden zu Bächen."],
            ["ab 5 mm/h", "Starkregen, meist in einem Schauer oder Gewitter."],
          ]}
        />
        <Limits of={PRECIPITATION_LIMITS} />
        <More>
          <p>
            Ab 0,1 mm in einer Stunde zählt Niederschlag, so genau rechnet das Modell. Ein Schauer zählt nach seiner
            Stärke, auch wenn er kurz ist.
          </p>
        </More>

        <h3 id="boeen">Böen</h3>
        <p>Es zählt die stärkste Böe. Am Drahtseil, im Fels und am Eis stören Böen früher als zu Fuss.</p>
        <Scale
          value="stärkste Böe"
          rows={[
            ["20 bis 30 km/h", "Spürbar, die Kapuze flattert."],
            ["30 bis 40 km/h", "Auf Graten unangenehm."],
            ["40 bis 50 km/h", "Böen bringen dich aus dem Gleichgewicht."],
            ["50 bis 60 km/h", "Gehen ist schwer, auf Graten gefährlich."],
            ["über 60 km/h", "Böen können dich umwerfen."],
          ]}
        />
        <Limits of={GUST_LIMITS} />

        <h3 id="windchill">Windchill</h3>
        <p>
          Der Windchill sagt, wie kalt sich die Luft bei Wind auf der Haut anfühlt. Es zählt der kälteste Wert. Bei
          Windstille ist er so kalt wie die Luft.
        </p>
        <Scale
          value="Windchill"
          rows={[
            ["5 bis 0 °C", "Am kalten Fels werden die Finger klamm."],
            ["0 bis −10 °C", "Kalt: ohne Mütze und Handschuhe unangenehm."],
            ["−10 bis −20 °C", "Sehr kalt: Pausen werden kurz, bei langem Aufenthalt drohen Erfrierungen."],
            ["−20 bis −28 °C", "Gesicht und Finger brauchen Schutz."],
            ["unter −28 °C", "Ungeschützte Haut kann in 10 bis 30 Minuten erfrieren."],
          ]}
        />
        <Limits of={WIND_CHILL_LIMITS} />
        <More>
          <p>
            Gipfelfenster rechnet den Windchill-Index, den auch MeteoSchweiz und der kanadische Wetterdienst verwenden,
            aus der Temperatur und dem Wind in 10 m Höhe. Die Angaben zu den Erfrierungen stammen vom kanadischen
            Wetterdienst.
          </p>
        </More>

        <h3 id="waerme">Wärme</h3>
        <p>
          Es zählt die wärmste Stunde. Bei Hochtouren zählt sie nicht: Dort oben ist es selten so warm, und wichtig
          wäre, ob der Schnee in der Nacht gefriert.
        </p>
        <Scale
          value="wärmste Stunde"
          rows={[
            ["ab 26 °C", "Im Aufstieg anstrengend, du brauchst viel Wasser."],
            ["ab 30 °C", "Ein Hitzetag nach MeteoSchweiz: Auf langen Aufstiegen droht Hitzeerschöpfung."],
            ["ab 35 °C", "Ein Hitzschlag droht."],
          ]}
        />
        <Limits of={HEAT_LIMITS} />

        <h3 id="nebel">Nebel</h3>
        <p>
          Nebel erkennt Gipfelfenster an einer Sichtweite unter 1 km ohne Niederschlag. Er zählt, wo du den Weg finden
          musst, nicht am Fels oder am Eisfall.
        </p>
        <Limits of={FOG_LIMITS} />
      </section>

      <section>
        <h2>Verhältnisse</h2>
        <p>
          Die Verhältnisse bewerten den Zustand am Boden: Schnee, nassen Untergrund, die Kälte der Tage davor und die
          Lawinengefahr, je nach Art der Tour.
        </p>

        <h3 id="schneehoehe">Schneehöhe</h3>
        <p>
          Es zählt die Schneehöhe laut Prognose am Morgen ({hour(weather.from)} Uhr) an jedem Punkt der Tour. Bei{" "}
          {where((profile) => profile.snow?.kind === "need")} braucht es Schnee: Es zählt die dünnste Stelle, weit unten
          auf der Tour höchstens mittel. Bei {where((profile) => profile.snow?.kind === "hazard")} ist Schnee ein
          Hindernis: Es zählt die tiefste Stelle.
        </p>
        <Scale
          value="Schneehöhe"
          rows={[
            ["1 bis 5 cm", "Wege und Fels sind gezuckert, Griffe und Tritte verdeckt."],
            ["10 cm", "Der Weg ist verschneit, steiles Gras wird tückisch."],
            ["15 bis 25 cm", "Zu Fuss mühsam; mit Schneeschuhen knapp, mit Ski steinig."],
            ["25 bis 50 cm", "Mit Ski geht es, auf abgeblasenen Stellen schauen Steine heraus."],
            ["ab 50 cm", "Genug Schnee für Ski, meist auch auf abgeblasenen Stellen."],
          ]}
        />
        <Limits of={SNOW_LIMITS} />
        <More>
          <p>
            Die dünnste Stelle ist oft ein abgeblasener Gipfel. Bis {CARRY_M} m über dem tiefsten Wegpunkt macht zu
            wenig Schnee die Verhältnisse höchstens mittel, nie schlecht: Oft trägst du die Ski oder Schneeschuhe ein
            Stück, bis der Schnee beginnt. Weiter oben zählt er voll, auch an einer Bergstation. Ist kein Start bekannt,
            zählt er überall voll. Bei {where((profile) => profile.snow === null)} wird die Schneehöhe nicht bewertet:
            Gletscher und Firnfelder haben immer Schnee, und Eisfälle brauchen Kälte, nicht Schnee.
          </p>
          <p>
            Bei {where((profile) => profile.snow?.kind === "shown")} zeigt die Tabelle die Schneehöhe, bewertet sie aber
            nicht: Die Wege sind präpariert, und die Prognose sagt nichts darüber, in welchem Zustand sie sind.
          </p>
        </More>

        <h3 id="nasser-untergrund">Nasser Untergrund</h3>
        <p>
          Es zählt, wie viel es vor {hour(weather.from)} Uhr geregnet hat: der Regen der letzten 24 Stunden und die
          Hälfte des Regens der 24 Stunden davor, an der Stelle mit dem meisten Regen. Schnee zählt hier nicht, er zählt
          bei der Schneehöhe.
        </p>
        <Scale
          value="Regen davor"
          rows={[
            ["1 mm", "Ein Schauer: Fels ist stellenweise feucht, nach ein paar Sonnenstunden trocken."],
            ["3 bis 5 mm", "Ein paar Regenstunden: Wege sind matschig, Wurzeln und Platten rutschig, Risse nass."],
            ["10 bis 15 mm", "Ein Regentag: Steiles Gras ist rutschig, Risse sickern einen Tag oder länger."],
            ["ab 25 mm", "Starkregen: Wege sind durchnässt, Bäche hoch."],
          ]}
        />
        <Limits of={WET_GROUND_LIMITS} />
        <More>
          <p>
            So zählt auch ein Regentag vorgestern, aber weniger als der Regen der letzten Nacht. Der Wert ist berechnet,
            aus der Prognose von MeteoSchweiz, an jedem Start, Pass, Gipfel, jeder Hütte und jedem Klettergebiet der
            Tour. Wie schnell Fels, Wege und Wurzeln trocknen, hängt von Sonne, Wind und Exposition ab, und das weiss
            Gipfelfenster nicht. Die Grenzwerte sind deshalb vorsichtig.
          </p>
          <p>
            MeteoSchweiz behält seine Prognosen nur 24 Stunden. Gipfelfenster übernimmt deshalb den Regen der Tage davor
            aus seiner eigenen, früheren Berechnung. Fehlt er trotzdem, etwa für einen neuen Wegpunkt, steht unter der
            Tabelle der Wegpunkte, dass der nasse Untergrund nicht oder nur nach den letzten 24 Stunden bewertet ist.
          </p>
        </More>

        <h3 id="kaelteperiode">Kälteperiode</h3>
        <p>
          Ein Eisfall braucht Kälte: Eis bildet sich in etwa einer Woche Frost und hält, solange er anhält; Tauwetter
          macht es morsch. Es zählen die Eistage in Folge vor der Tour, an jedem Wasserfall und Klettergebiet der Tour.
          Ein Eistag sind 24 Stunden, in denen es jede Stunde unter 0 °C blieb.
        </p>
        <Scale
          value="Eistage in Folge"
          rows={[
            ["0 bis 1", "Es hat kürzlich getaut: Das Eis ist morsch oder fehlt."],
            ["2 bis 3", "Das Eis ist dünn oder erholt sich erst."],
            ["4 bis 6", "Das Eis wächst."],
            [`${MAX_ICE_DAYS}`, "Eine Woche Frost: Das Eis ist gewachsen."],
          ]}
        />
        <Limits of={COLD_SPELL_LIMITS} />
        <More>
          <p>
            Die Eistage zählen ab {hour(ICE.weather.from)} Uhr am Tag der Tour zurück, höchstens {MAX_ICE_DAYS}, laut
            der Prognose von MeteoSchweiz für die Höhe des Wasserfalls. Nur Wasserfälle und Klettergebiete zählen: Dort
            wird geklettert, dort ist das Eis. Ein Gipfel liegt oft Hunderte Meter über dem Eis und ist kälter, der
            Start liegt darunter und ist wärmer. Hat eine Tour weder Wasserfall noch Klettergebiet als Wegpunkt, etwa
            eine Eisrinne zu einem Gipfel, wird die Kälteperiode nicht bewertet.
          </p>
          <p>
            Wie beim nassen Untergrund übernimmt Gipfelfenster die Tage davor aus seiner eigenen, früheren Berechnung.
            Reicht sie noch nicht weit genug zurück, zeigt die Tabelle «≥» vor der Zahl, und unter{" "}
            {ICE.coldSpell.goodFromDays} Tagen steht unter der Tabelle, dass die Kälteperiode nicht bewertet ist.
          </p>
          <p>
            Der Wert ist berechnet und grob: Ob ein Eisfall in der Sonne oder im Schatten liegt, wie viel Wasser er
            führt und wie kalt es in seiner Schlucht ist, weiss Gipfelfenster nicht.
          </p>
        </More>

        <h3 id="lawinengefahr">Lawinengefahr</h3>
        <p>
          Für heute und morgen zählt die Gefahrenstufe des Lawinenbulletins des SLF, die das SLF für die ganze Region
          angibt, an jedem Punkt der Tour und nie tiefer. Liegt die Tour in mehreren Regionen, zählt die höchste Stufe.
          Für spätere Tage gibt es kein Bulletin.
        </p>
        <p>
          Bei {where(ratesOnlyAvalanche)} zählt für die Verhältnisse nur die Lawinengefahr. Ohne Bulletin für den Tag
          oder den Ort bleiben die Verhältnisse deshalb ohne Bewertung. Damit die Touren trotzdem in der Liste stehen,
          gilt der Filter «{de.filters.conditions}» für sie dann nicht. Das heisst nicht, dass die Lawinengefahr gering
          ist.
        </p>
        <Scale
          value="Gefahrenstufe"
          rows={[
            ["1 gering", "Lawinen meist nur an sehr steilen Hängen."],
            ["2 mässig", "Die meisten Touren gehen; Vorsicht an steilen Hängen in den Kernzonen."],
            [
              "3 erheblich",
              "Hier passieren die meisten tödlichen Lawinenunfälle; es braucht Erfahrung und eine sorgfältige Wahl der Hänge.",
            ],
            ["4 gross, 5 sehr gross", "Lawinengelände meiden."],
          ]}
        />
        <Limits of={AVALANCHE_LIMITS} />
        <p className="mt-2">
          Gut heisst nicht sicher: Auch bei Stufe 2 passieren viele Lawinenunfälle. Die Hänge entlang deiner Route
          kannst du mit <ExternalLink href="https://www.whiterisk.ch">White Risk</ExternalLink> des SLF und{" "}
          <ExternalLink href="https://www.skitourenguru.ch">Skitourenguru</ExternalLink> beurteilen.
        </p>
        <More>
          <p>
            Das SLF publiziert das Bulletin um 17 Uhr für den nächsten Tag, mit einer Prognose für den Tag danach, und
            aktualisiert es um 8 Uhr.
          </p>
          <ul>
            <li>
              <strong>Region:</strong> Jeder Punkt der Tour in der Schweiz liegt in einer der 149 Warnregionen des SLF.
              Für Punkte im Ausland gibt das SLF keine Stufe; dort zählt sie nicht.
            </li>
            <li>
              <strong>Kernzone:</strong> Das Bulletin nennt, in welchen Höhenlagen und Expositionen die Gefahr am
              grössten ist. Gipfelfenster prüft nicht, ob die Tour dort durchgeht: Die meisten Touren haben keinen
              genauen Routenverlauf. Die Kernzonen stehen im Bulletin, das jeder Wegpunkt verlinkt.
            </li>
            <li>
              <strong>Prognose für den Tag danach:</strong> Sie nennt nur trockene und nasse Lawinen, ohne Höhenlagen
              und Expositionen. Es zählt ihre Stufe.
            </li>
            <li>
              <strong>Vormittag und Nachmittag:</strong> Nennt das Bulletin im Frühling zwei Stufen, zählt die höhere.
            </li>
            <li>
              <strong>Warum Stufe {avalanche.poorFrom} schlecht ist:</strong> Ob du bei erheblicher Gefahr sicher
              unterwegs bist, hängt von der Wahl der Hänge ab, und die Steilheit der Hänge kennt Gipfelfenster nicht.
              Die Bewertung ersetzt keine Beurteilung mit dem ganzen Bulletin, der Karte und vor Ort.
            </li>
          </ul>
        </More>

        <h3 id="gemessene-schneehoehe">Gemessene Schneehöhe und Neuschnee</h3>
        <p>
          Bei {where(isOnSnow)} verweist die Tabelle unter den Wegpunkten auf die Messstationen von SLF und MeteoSchweiz
          in der Nähe. Dort findest du die gemessene Schneehöhe. Die Tabelle zeigt neben der Prognose den Neuschnee der
          letzten 24 Stunden. Bewertet werden die beiden nicht; mit ihnen kannst du die Prognose prüfen.
        </p>
        <More>
          <p>
            Zu jeder Tour stehen alle Stationen, die in Luftlinie höchstens {MAX_KM} km von einem Wegpunkt entfernt und
            höchstens {MAX_ELEVATION_M} m höher oder tiefer liegen als dieser. Passt eine Station zu mehreren
            Wegpunkten, steht sie beim nächsten. Messungen, die älter als {MAX_AGE_DAYS} Tage sind, zählen nicht. Wann
            gemessen wurde, steht auf der verlinkten Seite der Station.
          </p>
          <p>
            Die automatischen Stationen messen laufend, die Beobachterinnen und Beobachter an den manuellen Stationen
            einmal am Morgen; MeteoSchweiz veröffentlicht diese Werte ein bis zwei Tage später. Die Messung gilt am Ort
            der Station, auf einem flachen, geschützten Messfeld, und nicht für den Tag, den du suchst. Der Neuschnee
            macht die Abfahrt schön und die Lawinengefahr grösser.
          </p>
        </More>

        <h3 id="tourenberichte">Tourenberichte</h3>
        <p>
          Unter «{de.tour.sections.reports}» stehen die letzten {MAX_REPORTS} Berichte zur Route auf Camptocamp, auch
          wenn sie Jahre alt sind; hat die Route mehr, zeigt sie «{de.tour.reports.showAll}». Jeder ist mit dem Bericht
          verlinkt. Gipfelfenster bewertet nichts daraus.
        </p>
        <More>
          <p>
            Zu jedem siehst du das Datum, die Schwierigkeit, welche die Verfassenden angeben, umgeschrieben auf die
            Skala der Tour, und, falls angegeben, wie sie die Verhältnisse bewerten. Das gilt für den Tag des Berichts
            und sagt bei älteren nichts über heute. Die Berichte erscheinen auch, wenn du einen späteren Tag suchst.
            Gipfelfenster übernimmt diese Angaben, wie sie im Bericht stehen; sie zählen weder für die Bewertung noch
            für die Sortierung. Unter «Erweiterte Filter» kannst du nur Touren mit einem Bericht der letzten{" "}
            {REPORT_DAYS} Tage anzeigen lassen.
          </p>
        </More>
      </section>

      <section>
        <h2 id="sperrungen">Sperrungen</h2>
        <p>
          Bei {where((profile) => profile.closuresOn.length > 0)} zeigt Gipfelfenster die Sperrungen, die das ASTRA und
          die Kantone auf Wanderwegen und Mountainbikerouten melden: mit einem Warnzeichen neben dem Titel, mit dem Text
          der Meldung auf der Seite der Tour und als gestrichelte Linie auf der Karte. Sie zählen nicht für die
          Bewertung, und keine Tour wird deswegen ausgeblendet. Die Meldungen können unvollständig sein; es gilt, was
          vor Ort signalisiert ist.
        </p>
        <More>
          <ul>
            <li>
              <strong>Welche Touren:</strong> Eine Sperrung gehört zur Tour, wenn deren Route dem gesperrten Abschnitt
              über mindestens {number(MIN_SHARED_KM * 1000)} m folgt und dabei höchstens {number(NEAR_KM * 1000)} m
              daneben liegt; ist er kürzer, über den grössten Teil davon. Kreuzt die Route ihn nur, zählt er nicht.
              Fehlt die Route, prüft Gipfelfenster nur die Wegpunkte. Sperrungen auf Mountainbikerouten zählen nur für
              Mountainbiketouren.
            </li>
            <li>
              <strong>Welche Tage:</strong> Nennt die Meldung einen ersten und einen letzten Tag, erscheint sie nur an
              diesen und den Tagen dazwischen. Steht dort etwas anderes, etwa «bis auf Weiteres», erscheint sie immer.
              Manche Abschnitte sind nur an Werktagen gesperrt oder am Wochenende offen; das steht nur im Text der
              Meldung.
            </li>
            <li>
              <strong>Umleitung:</strong> «Mit Umleitung» steht dort, wo die Meldung eine enthält. Wo sie durchführt,
              zeigt die Karte von swisstopo, die bei jeder Sperrung verlinkt ist.
            </li>
          </ul>
        </More>
      </section>

      <section>
        <h2 id="schiessen">Militärisches Schiessen</h2>
        <p>
          Führt eine Tour durch die Gefahrenzone eines Schiessplatzes der Schweizer Armee, zeigt ihre Seite, ob dort am
          gewählten Tag geschossen wird, mit den Zeiten und der Schiessanzeige. An Tagen mit Schiessen steht ein
          Warnzeichen neben dem Titel, und die Zone ist auf der Karte rot. Auch das zählt nicht für die Bewertung und
          blendet keine Tour aus: Wann und wo du passieren kannst, etwa in Schiesspausen, steht in der Schiessanzeige.
        </p>
        <More>
          <ul>
            <li>
              <strong>Welche Touren:</strong> Es zählen alle Arten von Touren, deren Route durch eine Gefahrenzone
              führt, auch nur ein kurzes Stück, oder die einen Wegpunkt darin haben. Fehlt die Route, prüft
              Gipfelfenster nur die Wegpunkte.
            </li>
            <li>
              <strong>Welche Tage:</strong> Die Armee publiziert die Schiessanzeigen für etwa die nächsten 10 Tage. Für
              spätere Tage steht auf der Seite der Tour, dass sie noch nicht publiziert sind.
            </li>
          </ul>
        </More>
      </section>

      <section>
        <h2 id="wildruhezonen">Wildruhezonen und Jagdbanngebiete</h2>
        <p>
          Bei {where(isOnSnow)} zeigt die Seite der Tour, durch welche Wildruhezonen und eidgenössischen Jagdbanngebiete
          die Route führt, mit Bestimmung und Schutzzeit im Wortlaut der Quelle. Zonen in der Schutzzeit sind auf der
          Karte orange mit gestricheltem Rand. Sie zählen nicht für die Bewertung und blenden keine Tour aus. Ob du auf
          deiner Route durch eine Zone darfst, sagt Gipfelfenster nicht: Die eingezeichneten Wege und Routen stehen auf
          der verlinkten Karte des Bundes, und geräumte Strassen und Winterwanderwege fehlen in den Daten.
        </p>
        <More>
          <ul>
            <li>
              <strong>Welche Touren:</strong> Es zählt jede Zone, durch welche die Route führt, auch nur ein kurzes
              Stück, oder in der ein Wegpunkt liegt. Fehlt die Route, prüft Gipfelfenster nur die Wegpunkte.
            </li>
            <li>
              <strong>Welche Tage:</strong> Ausserhalb der Schutzzeit steht nur eine Zeile. Beschreibt die Quelle die
              Schutzzeit in Worten, etwa «16.12. bis Ende Skisaison», erscheint die Zone immer.
            </li>
            <li>
              <strong>Welche Kantone:</strong> Nicht enthalten sind die Wildruhezonen der Kantone{" "}
              {MISSING_CANTONS.join(", ")}, weil Daten fehlen oder nicht weitergegeben werden dürfen.
            </li>
          </ul>
        </More>
      </section>
    </ContentPage>
  );
}
