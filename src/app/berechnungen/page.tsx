import { ContentPage } from "@/app/components/ContentPage";
import { ExternalLink } from "@/app/components/ExternalLink";
import { pageMetadata } from "@/app/seo";
import {
  ACTIVITY_PROFILES,
  type ActivityProfile,
  type ColdSpellLimits,
  type Limit,
  type WeatherLimits,
} from "@/lib/activities";
import { formatNumber } from "@/lib/format";
import { getMessages } from "@/lib/i18n";
import { MAX_REPORTS, REPORT_DAYS } from "@/lib/reports/recent";
import { MAX_AGE_DAYS, MAX_ELEVATION_M, MAX_KM, METERS_PER_KM } from "@/lib/snow/stations";
import { HUBS, HUBS_PER_STOP } from "@/lib/travel/hubs";
import { ORIGINS } from "@/lib/travel/origins";
import { clockTime } from "@/lib/travel/stop";
import { TOUR_ACTIVITIES, type TourActivity } from "@/lib/tours/tour";
import { LIGHTNING_RADIUS_KM, MAX_ICE_DAYS, THUNDERSTORM_LPI } from "@/lib/weather/day";

// An explanation in German only, like the privacy and legal pages: written here, not in the
// UI dictionary. Every number comes from the activity profiles, so page and code agree.

export const metadata = pageMetadata({
  path: "/berechnungen",
  title: "So rechnet Gipfelfenster",
  description:
    "Wie Gipfelfenster die Reisezeit mit dem ÖV berechnet und Wetter, Schnee und Lawinengefahr jeder Tour bewertet: Regeln, Grenzwerte und Quellen.",
});

const SKI = ACTIVITY_PROFILES.skitouring;
const ALPINE = ACTIVITY_PROFILES.mountaineering;
const number = (value: number) => formatNumber(value, "de-CH");
const hour = (value: number) => `${String(value).padStart(2, "0")}:00`;

/** "a, b und c" */
const listed = (items: string[]) =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} und ${items.at(-1) ?? ""}`;

/** After "bei": the tour types in the dative plural. */
const AFTER_BEI: Record<TourActivity, string> = {
  skitouring: "Skitouren",
  snowshoeing: "Schneeschuhtouren",
  hiking: "Wanderungen",
  via_ferrata: "Klettersteigtouren",
  mountaineering: "Hochtouren",
  rock_climbing: "Kletterrouten",
  ice_climbing: "Eisfällen",
  mountain_biking: "Mountainbiketouren",
};

const where = (test: (profile: ActivityProfile) => boolean) =>
  listed(TOUR_ACTIVITIES.filter((activity) => test(ACTIVITY_PROFILES[activity])).map((a) => AFTER_BEI[a]));

/** What makes a criterion fair and poor (null: no limit), or one text across both columns. */
type Cells = { fair: string | null; poor: string | null } | { both: string };
type LimitRow = { criterion: string } & Cells;

const NOT_RATED = "nicht bewertet";

/** Weather limits count above the value ("mehr als"), wind chill at it and below. */
const more = (limit: Limit | null, unit: string): Cells =>
  limit
    ? { fair: `mehr als ${number(limit.fair)} ${unit}`, poor: `mehr als ${number(limit.poor)} ${unit}` }
    : { both: NOT_RATED };

const ANY_PRECIPITATION = "jeder Niederschlag (ab 0,1 mm/h)";

/** Any precipitation is fair, or poor where the poor limit is 0. */
function precipitation(limit: Limit | null): Cells {
  if (!limit) {
    return { both: NOT_RATED };
  }
  return limit.poor === 0
    ? { fair: null, poor: ANY_PRECIPITATION }
    : { fair: ANY_PRECIPITATION, poor: `mehr als ${number(limit.poor)} mm/h` };
}

/** A possible thunderstorm (any lightning potential) rates fair or poor; a likely one is always poor. */
function thunderstormRow(possible: WeatherLimits["thunderstorm"]): Cells {
  if (possible === null) {
    return { both: NOT_RATED };
  }
  if (possible === "poor") {
    return { fair: null, poor: "Blitzpotenzial über 0 J/kg" };
  }
  return { fair: "Blitzpotenzial über 0 J/kg", poor: `Blitzpotenzial ab ${number(THUNDERSTORM_LPI)} J/kg` };
}

/** Every limit of an activity, in the order the page explains them. */
function limitRows(profile: ActivityProfile): LimitRow[] {
  const { weather, weatherLimits: limits, snow, wetGround, avalanche, coldSpell } = profile;
  const coldSpellRow = (cold: ColdSpellLimits | null): LimitRow => ({
    criterion: "Kälteperiode, Eistage in Folge",
    ...(cold
      ? { fair: `${cold.fairFromDays} bis ${cold.goodFromDays - 1}`, poor: `weniger als ${cold.fairFromDays}` }
      : { both: NOT_RATED }),
  });
  let snowRow: LimitRow = { criterion: "Schneehöhe", both: NOT_RATED };
  if (snow?.kind === "need") {
    snowRow = {
      criterion: "Schneehöhe (Start höchstens mittel)",
      fair: `unter ${snow.goodFromCm} cm`,
      poor: `unter ${snow.fairFromCm} cm`,
    };
  } else if (snow?.kind === "hazard") {
    snowRow = {
      criterion: "Schneehöhe",
      fair: snow.fairFromCm === snow.poorFromCm ? null : `ab ${snow.fairFromCm} cm`,
      poor: `ab ${snow.poorFromCm} cm`,
    };
  }
  return [
    { criterion: "Zeitfenster", both: `${hour(weather.from)} bis ${hour(weather.to)} Uhr` },
    {
      criterion: "Gewitter",
      ...thunderstormRow(limits.thunderstorm),
    },
    { criterion: "Niederschlag, nasseste Stunde", ...precipitation(limits.rainMmH) },
    { criterion: "Böen", ...more(limits.gustKmh, "km/h") },
    {
      criterion: "Windchill",
      ...(limits.windChillC
        ? {
            fair: `${number(limits.windChillC.fair)} °C und kälter`,
            poor: `${number(limits.windChillC.poor)} °C und kälter`,
          }
        : { both: NOT_RATED }),
    },
    { criterion: "Wärme, wärmste Stunde", ...more(limits.heatC, "°C") },
    { criterion: "Nebel", ...(limits.fog ? { fair: "Sicht unter 1 km", poor: null } : { both: NOT_RATED }) },
    snowRow,
    {
      criterion: "Nasser Untergrund",
      ...(wetGround
        ? { fair: `ab ${number(wetGround.fairFromMm)} mm`, poor: `ab ${number(wetGround.poorFromMm)} mm` }
        : { both: NOT_RATED }),
    },
    coldSpellRow(coldSpell),
    {
      criterion: "Lawinengefahr",
      ...(avalanche
        ? {
            fair: avalanche.fairFrom === avalanche.poorFrom ? null : `Stufe ${avalanche.fairFrom}`,
            poor: `ab Stufe ${avalanche.poorFrom}`,
          }
        : { both: NOT_RATED }),
    },
  ];
}

function LimitCell({ value }: { value: string | null }) {
  return (
    <td className="py-1 pr-2 align-top">
      {value ?? (
        <>
          <span aria-hidden="true">–</span>
          <span className="sr-only">kein Grenzwert</span>
        </>
      )}
    </td>
  );
}

/** One activity's limits: what makes its weather and conditions fair (mittel) and poor (schlecht). */
function LimitTable({ activity, name }: { activity: TourActivity; name: string }) {
  return (
    <table className="w-full border-collapse text-left text-xs">
      <caption className="mb-1 text-left text-sm font-semibold text-rock-900">{name}</caption>
      <thead>
        <tr className="border-b border-rock-200 text-rock-500">
          <th scope="col" className="py-1 pr-2 font-medium">
            <span className="sr-only">Kriterium</span>
          </th>
          <th scope="col" className="py-1 pr-2 font-medium">
            mittel
          </th>
          <th scope="col" className="py-1 pr-2 font-medium">
            schlecht
          </th>
        </tr>
      </thead>
      <tbody>
        {limitRows(ACTIVITY_PROFILES[activity]).map((row) => (
          <tr key={row.criterion} className="border-b border-rock-100">
            <th scope="row" className="py-1 pr-2 align-top font-normal text-rock-800">
              {row.criterion}
            </th>
            {"both" in row ? (
              <td colSpan={2} className="py-1 pr-2 align-top text-rock-500">
                {row.both}
              </td>
            ) : (
              <>
                <LimitCell value={row.fair} />
                <LimitCell value={row.poor} />
              </>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function CalculationsPage() {
  const messages = getMessages("de");
  const { travel, weather, avalanche } = SKI;
  const names = messages.filters.activities;
  return (
    <ContentPage messages={messages} title="So rechnet Gipfelfenster" updated="Stand: Dezember 2026">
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
            <strong>Rückfahrt:</strong> die kürzeste Verbindung ab der Haltestelle am Ziel, mit Abfahrt zwischen{" "}
            {clockTime(travel.leaveFrom)} und {travel.leaveByAfterSunset} Minuten nach Sonnenuntergang dort, denn man
            ist unterwegs, solange es hell ist. Sind mehrere gleich kurz, zählt die späteste.
          </li>
        </ul>
        <p>
          Eine Tour ohne passende Hin- oder Rückfahrt erscheint für diesen Tag nicht. Wie lange die Tour selbst dauert,
          schätzt Gipfelfenster nicht: Ob die Zeit dazwischen reicht, entscheidest du.
        </p>
        <p>
          Gipfelfenster berechnet die Verbindungen jede Nacht ab {HUBS.length} grossen Bahnhöfen. Startest du an einer
          anderen Haltestelle, setzt es die Reise aus zwei Teilen zusammen: von deiner Haltestelle zu einem der{" "}
          {HUBS_PER_STOP} dieser Bahnhöfe, die du am schnellsten erreichst, und nach dem Umsteigen dort weiter zur Tour.
          Für die Rückfahrt gilt dasselbe in umgekehrter Richtung. Die Reisezeit kann deshalb länger sein als mit der
          schnellsten Verbindung, etwa wegen eines Umwegs über den Bahnhof, aber nie kürzer. Die Links zum SBB-Fahrplan
          zeigen die tatsächlichen Verbindungen.
        </p>
      </section>

      <section>
        <h2>Schwierigkeit</h2>
        <p>
          Die Schwierigkeit stammt von Camptocamp. Bei Mountainbiketouren bewertet Camptocamp die Abfahrt von V1 bis V5;
          Gipfelfenster rechnet sie in die Singletrail-Skala um:
        </p>
        <ul>
          <li>
            <strong>V1 bis V4:</strong> S0 bis S3, je eine Stufe tiefer.
          </li>
          <li>
            <strong>V5:</strong> S4 bis S5; eine solche Tour erscheint unter S4 und unter S5.
          </li>
        </ul>
        <p>
          Eine offizielle Umrechnung gibt es nicht: Gipfelfenster liest die Beschreibungen beider Skalen nebeneinander.
          Camptocamp bewertet zudem die ganze Route, eine kurze schwierigere Stelle kann darin vorkommen.
        </p>
      </section>

      <section>
        <h2>Wetter</h2>
        <p>
          Bewertet wird das Wetter tagsüber, von {hour(weather.from)} bis {hour(weather.to)} Uhr, bei Hochtouren ab{" "}
          {hour(ALPINE.weather.from)} Uhr, weil sie in der Nacht beginnen. Bewertet wird je der Vormittag und der
          Nachmittag, an jedem Start, Pass, Gipfel, jeder Hütte, jedem Klettergebiet und Wasserfall der Tour. Es zählt
          der schlechteste Wert.
        </p>
        <p>
          Jeder Niederschlag, auch Schnee, macht das Wetter höchstens mittel: ab 0,1 mm in einer Stunde, so genau
          rechnet das Modell. Bei {where((profile) => profile.weatherLimits.rainMmH?.poor === 0)} macht er es schlecht:
          Nasser Fels, nasses Eis und nasse Drahtseile sind rutschig, und Schnee verdeckt Griffe und Spalten. Sonst
          entscheidet die nasseste Stunde, ab wann er es schlecht macht: Ein Schauer zählt nach seiner Stärke, auch wenn
          er kurz ist.
        </p>
        <p>
          Gewitter zählen bei {where((profile) => profile.weatherLimits.thunderstorm !== null)}. Gipfelfenster erkennt
          sie am Blitzpotenzial des Modells (in J/kg), das die Tabelle der Wegpunkte zeigt: das höchste im Umkreis von{" "}
          {LIGHTNING_RADIUS_KM} km um den Punkt, denn das Modell setzt eine Gewitterzelle oft ein paar Kilometer
          daneben, und ein Gewitter in der Nähe ist schon gefährlich. Liegt es über 0, ist ein Gewitter möglich: Bei{" "}
          {where((profile) => profile.weatherLimits.thunderstorm === "fair")} ist das Wetter dann höchstens mittel, denn
          du kannst rechtzeitig umkehren; bei {where((profile) => profile.weatherLimits.thunderstorm === "poor")} ist es
          schlecht, denn von einem Drahtseil, einer Wand oder einem Grat kommst du nicht schnell weg. Ab{" "}
          {number(THUNDERSTORM_LPI)} J/kg ist ein Gewitter wahrscheinlich, und das Wetter ist überall schlecht. Bei{" "}
          {where((profile) => profile.weatherLimits.thunderstorm === null)} zählen sie nicht: Im Winter sind sie selten,
          und ihr Niederschlag zählt ohnehin. Bei {where((profile) => profile.weatherLimits.heatC !== null)} zählt auch
          die Wärme, an der wärmsten Stunde: Ab {number(ACTIVITY_PROFILES.hiking.weatherLimits.heatC.fair)} °C wird es
          anstrengend, ab {number(ACTIVITY_PROFILES.hiking.weatherLimits.heatC.poor)} °C droht ein Hitzschlag. Bei
          Hochtouren zählt sie nicht: Dort oben ist es selten so warm, und wichtig wäre, ob der Schnee in der Nacht
          gefriert.
        </p>
        <p>
          Bewölkung allein zählt nicht: Ein grauer, trockener Tag ist gut. Die Grenzwerte hängen von der Art der Tour
          ab; sie stehen in den <a href="#grenzwerte">Grenzwerten je Tourenart</a>.
        </p>
        <p>
          Die Wegpunkte stehen in der Reihenfolge, in der du die Tour gehst: entlang der Route, wo Camptocamp sie
          eingezeichnet hat. Sonst ist die Reihenfolge geschätzt: der kürzeste Weg vom Start über alle Wegpunkte, bei
          einer Überschreitung zum anderen Ende, bei einer Rundtour zurück zum Start. Die Luftlinie kennt das Gelände
          nicht; ein Wegpunkt jenseits eines Grats kann darum falsch eingereiht sein.
        </p>
        <p>
          Die Tabelle der Wegpunkte zeigt bei jeder Tour das Wettersymbol und die Werte, die für ihre Art bewertet
          werden. Bei {where((profile) => profile.snow?.kind === "need")} zeigt sie dazu neben der Schneehöhe laut
          Prognose die gemessene Schneehöhe und den Neuschnee, damit du die Prognose prüfen kannst; bewertet werden die
          beiden nicht.
        </p>
        <p>
          Die Prognose stammt aus den Wettermodellen ICON-CH1 und ICON-CH2 von MeteoSchweiz, für jeden Punkt aus dem
          nächstgelegenen Modellfeld ähnlicher Höhe, die Temperatur auf seine Höhe umgerechnet. Nebel erkennt
          Gipfelfenster an einer Sichtweite unter 1 km ohne Niederschlag.
        </p>
        <p>
          Der Windchill ist der Windchill-Index, den auch MeteoSchweiz und der kanadische Wetterdienst verwenden: wie
          kalt sich die Luft bei Wind auf der Haut anfühlt, aus der Temperatur und dem Wind in 10 m Höhe. Bei Windstille
          ist er so kalt wie die Luft. Nach dem kanadischen Wetterdienst drohen ab −10 °C Erfrierungen, wenn du lange
          draussen bist, ab −28 °C kann ungeschützte Haut in 10 bis 30 Minuten erfrieren. Bei den Böen gilt: Ab etwa 30
          km/h spürst du sie auf Graten, ab etwa 40 km/h bringen sie dich aus dem Gleichgewicht, ab etwa 50 km/h wird
          das Gehen schwer; am Drahtseil, im Fels und am Eis schon früher.
        </p>
      </section>

      <section>
        <h2>Verhältnisse</h2>
        <p>
          Die Verhältnisse bewerten die Schneehöhe, bei {where((profile) => profile.wetGround !== null)} nassen
          Untergrund, bei {where((profile) => profile.coldSpell !== null)} die Kälte der Tage davor und bei{" "}
          {where((profile) => profile.avalanche !== null)} die Lawinengefahr, wo es ein Lawinenbulletin gibt. Es zählt
          die schlechteste Bewertung.
        </p>

        <h3>Schneehöhe</h3>
        <p>
          Bewertet wird die Schneehöhe laut Prognose am Morgen ({hour(weather.from)} Uhr) an jedem Punkt der Tour. Bei{" "}
          {where((profile) => profile.snow?.kind === "need")} braucht es Schnee: Es zählt die dünnste Stelle, etwa ein
          abgeblasener Gipfel. Am Start macht zu wenig Schnee die Verhältnisse höchstens mittel, nie schlecht: Oft
          trägst du die Ski oder Schneeschuhe ein Stück, bis der Schnee beginnt. Bei{" "}
          {where((profile) => profile.snow?.kind === "hazard")} ist Schnee ein Hindernis: Es zählt die tiefste Stelle.
          Bei {where((profile) => profile.snow === null)} wird sie nicht bewertet: Gletscher und Firnfelder haben immer
          Schnee, und Eisfälle brauchen Kälte, nicht Schnee.
        </p>
        <p>
          Bei {where((profile) => profile.snow?.kind === "need")} zeigt die Tabelle den Neuschnee der letzten 24
          Stunden, bewertet ihn aber nicht: Er macht die Abfahrt schön und die Lawinengefahr grösser.
        </p>

        <h3>Nasser Untergrund</h3>
        <p>
          Bei {where((profile) => profile.wetGround !== null)} zählt, wie viel es vor {hour(weather.from)} Uhr geregnet
          hat, laut der Prognose von MeteoSchweiz, an jedem Start, Pass, Gipfel, jeder Hütte und jedem Klettergebiet der
          Tour: der Regen der letzten 24 Stunden und die Hälfte des Regens der 24 Stunden davor. So zählt auch ein
          Regentag vorgestern, aber weniger als der Regen der letzten Nacht. Es zählt nur Regen, nicht Schnee: Liegt
          Schnee, zählt er bei der Schneehöhe. Es zählt die Stelle mit dem meisten Regen.
        </p>
        <p>
          Der Wert ist berechnet: Wie schnell Fels, Wege und Wurzeln trocknen, hängt von Sonne, Wind und Exposition ab,
          und das weiss Gipfelfenster nicht. Die Grenzwerte sind deshalb vorsichtig.
        </p>
        <p>
          MeteoSchweiz behält seine Prognosen nur 24 Stunden. Gipfelfenster übernimmt deshalb den Regen der Tage davor
          aus seiner eigenen, früheren Berechnung. Fehlt er trotzdem, etwa für einen neuen Wegpunkt, steht unter der
          Tabelle der Wegpunkte, dass der nasse Untergrund nicht oder nur nach den letzten 24 Stunden bewertet ist.
        </p>

        <h3>Kälteperiode</h3>
        <p>
          Ein Eisfall braucht Kälte: Eis bildet sich in etwa einer Woche Frost und hält, solange er anhält; Tauwetter
          macht es morsch und bringt es zum Absturz. Bei {where((profile) => profile.coldSpell !== null)} zählt deshalb,
          wie viele Eistage in Folge vor der Tour liegen, an jedem Wasserfall und Klettergebiet der Tour, laut der
          Prognose von MeteoSchweiz für seine Höhe. Ein Eistag sind hier 24 Stunden, in denen die Temperatur jede Stunde
          unter 0 °C blieb, gezählt ab {hour(ACTIVITY_PROFILES.ice_climbing.weather.from)} Uhr am Tag der Tour zurück,
          höchstens {MAX_ICE_DAYS}. Ab {ACTIVITY_PROFILES.ice_climbing.coldSpell.goodFromDays} Eistagen sind die
          Verhältnisse gut, ab {ACTIVITY_PROFILES.ice_climbing.coldSpell.fairFromDays} mittel, sonst schlecht: Gab es
          gestern Tauwetter, sind sie schlecht.
        </p>
        <p>
          Nur Wasserfälle und Klettergebiete zählen: Dort wird geklettert, dort ist das Eis. Ein Gipfel liegt oft
          Hunderte Meter über dem Eis und ist kälter, der Start liegt darunter und ist wärmer. Hat eine Tour weder
          Wasserfall noch Klettergebiet als Wegpunkt, etwa eine Eisrinne zu einem Gipfel, wird die Kälteperiode nicht
          bewertet. Wie beim nassen Untergrund übernimmt Gipfelfenster die Tage davor aus seiner eigenen, früheren
          Berechnung. Reicht sie noch nicht weit genug zurück, zeigt die Tabelle «≥» vor der Zahl, und unter{" "}
          {ACTIVITY_PROFILES.ice_climbing.coldSpell.goodFromDays} Tagen steht unter der Tabelle, dass die Kälteperiode
          nicht bewertet ist.
        </p>
        <p>
          Der Wert ist berechnet und grob: Ob ein Eisfall in der Sonne oder im Schatten liegt, wie viel Wasser er führt
          und wie kalt es in seiner Schlucht ist, weiss Gipfelfenster nicht.
        </p>

        <h3>Gemessene Schneehöhe</h3>
        <p>
          Bei {where((profile) => profile.snow?.kind === "need")} zeigt die Tabelle neben der Prognose die zuletzt
          gemessene Schneehöhe einer Messstation des SLF oder von MeteoSchweiz, so wie die Station sie meldet. Jeder
          Wegpunkt bekommt die nächste Station, die höchstens {MAX_KM} km entfernt liegt und höchstens {MAX_ELEVATION_M}{" "}
          m höher oder tiefer; dabei zählen {METERS_PER_KM} Höhenmeter wie 1 km Distanz. Messungen, die älter als{" "}
          {MAX_AGE_DAYS} Tage sind, zählen nicht. Unter dem Wegpunkt steht, welche Station gemessen hat, mit einem Link
          zu ihren Messwerten; dort steht auch, wann.
        </p>
        <p>
          Die automatischen Stationen messen laufend, die Beobachterinnen und Beobachter an den manuellen Stationen
          einmal am Morgen; MeteoSchweiz veröffentlicht diese Werte ein bis zwei Tage später. Die Messung gilt am Ort
          der Station, auf einem flachen, geschützten Messfeld, und nicht für den Tag, den du suchst. Sie wird deshalb
          nicht bewertet: Die Messung hilft dir, die Prognose zu prüfen.
        </p>

        <h3>Lawinengefahr</h3>
        <p>
          Für heute und morgen zählt bei {where((profile) => profile.avalanche !== null)} auch die Lawinengefahr aus dem
          Lawinenbulletin des SLF. Das SLF publiziert es um 17 Uhr für den nächsten Tag, mit einer Prognose für den Tag
          danach, und aktualisiert es um 8 Uhr. Für spätere Tage gibt es kein Bulletin, dann zählt sie nicht.
        </p>
        <ul>
          <li>
            <strong>Region:</strong> Jeder Punkt der Tour in der Schweiz liegt in einer der 149 Warnregionen des SLF.
            Für Punkte im Ausland gibt das SLF keine Stufe; dort zählt sie nicht.
          </li>
          <li>
            <strong>Stufe der Region:</strong> Es zählt die Stufe, die das SLF für die ganze Region angibt, an jedem
            Punkt der Tour, nie tiefer.
          </li>
          <li>
            <strong>Kernzone:</strong> Das Bulletin nennt, in welchen Höhenlagen und Expositionen die Gefahr am grössten
            ist. Gipfelfenster prüft nicht, ob die Tour dort durchgeht: Die meisten Touren haben keinen genauen
            Routenverlauf. Die Kernzonen stehen im Bulletin, das jeder Wegpunkt verlinkt.
          </li>
          <li>
            <strong>Prognose für den Tag danach:</strong> Sie nennt nur trockene und nasse Lawinen, ohne Höhenlagen und
            Expositionen. Es zählt ihre Stufe.
          </li>
          <li>
            <strong>Vormittag und Nachmittag:</strong> Nennt das Bulletin im Frühling zwei Stufen, zählt die höhere.
          </li>
          <li>
            <strong>Grenzwerte:</strong> gut bis Stufe {avalanche.fairFrom - 1}, schlecht ab Stufe {avalanche.poorFrom}:
            Bei Stufe 3 (erheblich) passieren die meisten tödlichen Lawinenunfälle, und ob du sicher unterwegs bist,
            hängt dann von der Wahl der Hänge ab, die Gipfelfenster nicht kennt. Liegt die Tour in mehreren Regionen,
            zählt die höchste Stufe.
          </li>
        </ul>
        <p>
          Gut heisst nicht sicher: Auch bei Stufe 2 passieren viele Lawinenunfälle. Die Bewertung kennt die Steilheit
          der Hänge nicht und ersetzt keine Beurteilung mit dem ganzen Bulletin, der Karte und vor Ort. Die Hänge
          entlang deiner Route kannst du mit <ExternalLink href="https://www.whiterisk.ch">White Risk</ExternalLink> des
          SLF und <ExternalLink href="https://www.skitourenguru.ch">Skitourenguru</ExternalLink> beurteilen.
        </p>

        <h3>Tourenberichte</h3>
        <p>
          Unter «Berichte» stehen die Berichte zur Route auf Camptocamp aus den {REPORT_DAYS} Tagen vor heute, die
          neuesten {MAX_REPORTS}, auch wenn du einen späteren Tag suchst: das Datum, die Verhältnisse, wie die
          Verfassenden sie bewerten, und wo der Schnee im Aufstieg begann, je mit einem Link zum Bericht. Gipfelfenster
          übernimmt diese Angaben, wie sie im Bericht stehen, und bewertet nichts daraus: Die Berichte zählen weder für
          die Bewertung noch für die Sortierung. Unter «Erweiterte Filter» kannst du nur Touren mit einem solchen
          Bericht anzeigen lassen.
        </p>
      </section>

      <section id="grenzwerte">
        <h2>Grenzwerte je Tourenart</h2>
        <p>
          Bei diesen Werten ist das Wetter oder sind die Verhältnisse mittel oder schlecht, sonst gut. «Mehr als» und
          «ab» gelten an irgendeinem Punkt der Tour, am Vormittag oder am Nachmittag. Es sind erste Werte, die
          Gipfelfenster mit der Erfahrung anpasst.
        </p>
        <div className="mt-4 grid gap-6 sm:grid-cols-2">
          {TOUR_ACTIVITIES.map((activity) => (
            <LimitTable key={activity} activity={activity} name={names[activity]} />
          ))}
        </div>
      </section>

      <section>
        <h2>Nicht bewertet</h2>
        <p>Gut heisst nicht sicher. Diese Gefahren kennt die Bewertung nicht:</p>
        <ul>
          <li>
            <strong>Steilheit:</strong> wie steil die Hänge entlang der Route sind.
          </li>
          <li>
            <strong>Wiedergefrieren:</strong> ob Schnee und Gletscher auf Hochtouren in der Nacht gefrieren. Es zählt
            die Temperatur auf dem Gletscher, und Camptocamp kennt Gletscher nicht als Wegpunkte.
          </li>
          <li>
            <strong>Wärme während der Tour an Eisfällen:</strong> bewertet ist nur die Kälte der Tage davor.
          </li>
        </ul>
      </section>
    </ContentPage>
  );
}
