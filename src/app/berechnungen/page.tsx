import { ContentPage } from "@/app/components/ContentPage";
import { pageMetadata } from "@/app/seo";
import { ACTIVITY_PROFILES } from "@/lib/activities";
import { formatNumber } from "@/lib/format";
import { getMessages } from "@/lib/i18n";
import { ORIGINS } from "@/lib/travel/origins";
import { clockTime } from "@/lib/travel/stop";

// An explanation in German only, like the privacy and legal pages: written here, not in the
// UI dictionary. Every number comes from the activity profiles, so page and code agree.

export const metadata = pageMetadata({
  path: "/berechnungen",
  title: "So rechnet Gipfelfenster",
  description:
    "Wie Gipfelfenster die Reisezeit mit dem ÖV berechnet und Wetter und Verhältnisse jeder Tour bewertet: Regeln, Grenzwerte und Quellen.",
});

const SKI = ACTIVITY_PROFILES.skitouring;
const SNOWSHOE = ACTIVITY_PROFILES.snowshoeing;
const number = (value: number) => formatNumber(value, "de-CH");
const hour = (value: number) => `${String(value).padStart(2, "0")}:00`;

export default function CalculationsPage() {
  const messages = getMessages("de");
  const { travel, weather, weatherLimits: limits } = SKI;
  return (
    <ContentPage messages={messages} title="So rechnet Gipfelfenster" updated="Stand: Dezember 2026">
      <section>
        <h2>Reisezeit</h2>
        <p>
          Die Reisezeit ist die Summe der kürzesten Hinfahrt und der kürzesten Rückfahrt mit dem ÖV ab {ORIGINS[0].name}
          , nach Fahrplan und ohne Verspätungen:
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
      </section>

      <section>
        <h2>Wetter</h2>
        <p>
          Bewertet wird das Wetter tagsüber, von {hour(weather.from)} bis {hour(weather.to)} Uhr, je für den Vormittag
          und den Nachmittag, an jedem Start, Pass, Gipfel und jeder Hütte der Tour. Es zählt der schlechteste Wert.
          Bewölkung allein zählt nicht: Ein grauer, trockener Tag ist gut.
        </p>
        <ul>
          <li>
            <strong>Schlecht:</strong> Gewitter, mehr als {number(limits.precipitationMm.poor)} mm Niederschlag in einem
            Halbtag, Böen über {limits.gustKmh.poor} km/h oder Windchill {limits.windChillC.poor} °C und kälter.
          </li>
          <li>
            <strong>Mittel:</strong> Nebel, mehr als {number(limits.precipitationMm.fair)} mm Niederschlag, Böen über{" "}
            {limits.gustKmh.fair} km/h oder Windchill {limits.windChillC.fair} °C und kälter.
          </li>
          <li>
            <strong>Gut:</strong> sonst.
          </li>
        </ul>
      </section>

      <section>
        <h2>Verhältnisse</h2>
        <p>
          Bewertet wird die Schneehöhe am Morgen ({hour(weather.from)} Uhr) an jedem Start, Pass, Gipfel und jeder Hütte
          der Tour. Es zählt die dünnste Stelle, ob am Start oder auf einem abgeblasenen Gipfel.
        </p>
        <ul>
          <li>
            <strong>Skitour:</strong> gut ab {SKI.snow.goodFromCm} cm, mittel ab {SKI.snow.fairFromCm} cm, darunter
            schlecht.
          </li>
          <li>
            <strong>Schneeschuhtour:</strong> gut ab {SNOWSHOE.snow.goodFromCm} cm, mittel ab {SNOWSHOE.snow.fairFromCm}{" "}
            cm, darunter schlecht.
          </li>
        </ul>
        <p>
          Der Neuschnee der letzten 48 Stunden wird angezeigt, aber nicht bewertet: Er macht die Abfahrt schön und die
          Lawinengefahr grösser. Die Lawinengefahr selbst ist noch nicht Teil der Bewertung.
        </p>
      </section>
    </ContentPage>
  );
}
