import { ContentPage } from "@/app/components/ContentPage";
import { pageMetadata } from "@/app/seo";
import { ACTIVITY_PROFILES } from "@/lib/activities";
import { formatNumber } from "@/lib/format";
import { getMessages } from "@/lib/i18n";
import { MAX_REPORTS, REPORT_DAYS } from "@/lib/reports/recent";
import { MAX_AGE_DAYS, MAX_ELEVATION_M, MAX_KM, METERS_PER_KM } from "@/lib/snow/stations";
import { HUBS, HUBS_PER_STOP } from "@/lib/travel/hubs";
import { ORIGINS } from "@/lib/travel/origins";
import { clockTime } from "@/lib/travel/stop";

// An explanation in German only, like the privacy and legal pages: written here, not in the
// UI dictionary. Every number comes from the activity profiles, so page and code agree.

export const metadata = pageMetadata({
  path: "/berechnungen",
  title: "So rechnet Gipfelfenster",
  description:
    "Wie Gipfelfenster die Reisezeit mit dem ÖV berechnet und Wetter, Schnee und Lawinengefahr jeder Tour bewertet: Regeln, Grenzwerte und Quellen.",
});

const SKI = ACTIVITY_PROFILES.skitouring;
const SNOWSHOE = ACTIVITY_PROFILES.snowshoeing;
const VIA_FERRATA = ACTIVITY_PROFILES.via_ferrata;
const ROCK = ACTIVITY_PROFILES.rock_climbing;
const number = (value: number) => formatNumber(value, "de-CH");
const hour = (value: number) => `${String(value).padStart(2, "0")}:00`;

export default function CalculationsPage() {
  const messages = getMessages("de");
  const { travel, weather, weatherLimits: limits, avalanche } = SKI;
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
        <h2>Wetter</h2>
        <p>
          Bewertet wird das Wetter tagsüber, von {hour(weather.from)} bis {hour(weather.to)} Uhr, je für den Vormittag
          und den Nachmittag, an jedem Start, Pass, Gipfel und jeder Hütte der Tour. Es zählt der schlechteste Wert.
          Beim Niederschlag zählt die nasseste Stunde: Ein Schauer zählt nach seiner Stärke, Nieselregen bleibt leicht,
          auch wenn er lange dauert. Bewölkung allein zählt nicht: Ein grauer, trockener Tag ist gut.
        </p>
        <ul>
          <li>
            <strong>Schlecht:</strong> Gewitter, mehr als {number(limits.rainMmH.poor)} mm Niederschlag in einer Stunde,
            Böen über {limits.gustKmh.poor} km/h oder Windchill {limits.windChillC.poor} °C und kälter.
          </li>
          <li>
            <strong>Mittel:</strong> Nebel, mehr als {number(limits.rainMmH.fair)} mm Niederschlag in einer Stunde, Böen
            über {limits.gustKmh.fair} km/h oder Windchill {limits.windChillC.fair} °C und kälter.
          </li>
          <li>
            <strong>Gut:</strong> sonst.
          </li>
        </ul>
        <p>
          Die Prognose stammt aus den Wettermodellen ICON-CH1 und ICON-CH2 von MeteoSchweiz, für jeden Punkt aus dem
          nächstgelegenen Modellfeld ähnlicher Höhe, die Temperatur auf seine Höhe umgerechnet. Gewitter erkennt
          Gipfelfenster am Blitzpotenzial des Modells, Nebel an einer Sichtweite unter 1 km ohne Niederschlag.
        </p>
      </section>

      <section>
        <h2>Verhältnisse</h2>
        <p>
          Die Verhältnisse bewerten die Schneehöhe und, wo es ein Lawinenbulletin gibt, die Lawinengefahr. Es zählt die
          schlechtere der beiden Bewertungen.
        </p>

        <h3>Schneehöhe</h3>
        <p>
          Bewertet wird die Schneehöhe laut Prognose am Morgen ({hour(weather.from)} Uhr) an jedem Start, Pass, Gipfel
          und jeder Hütte der Tour. Es zählt die dünnste Stelle, ob am Start oder auf einem abgeblasenen Gipfel.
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
          Der Neuschnee der letzten 24 Stunden wird angezeigt, aber nicht bewertet: Er macht die Abfahrt schön und die
          Lawinengefahr grösser.
        </p>

        <h3>Nasser Fels</h3>
        <p>
          Bei Klettersteigen und Klettertouren zählt, wie viel es in den 24 Stunden vor {hour(weather.from)} Uhr
          geregnet oder geschneit hat, laut der Prognose von MeteoSchweiz, an jedem Start, Pass, Gipfel, jeder Hütte und
          jedem Klettergebiet der Tour. Es zählt die Stelle mit dem meisten Niederschlag. Der Wert ist berechnet: Wie
          schnell der Fels trocknet, hängt von Sonne, Wind und Exposition ab, und das weiss Gipfelfenster nicht. Die
          Grenzwerte sind deshalb vorsichtig.
        </p>
        <ul>
          <li>
            <strong>Klettersteig:</strong> mittel ab {number(VIA_FERRATA.wetRock.fairFromMm)} mm, schlecht ab{" "}
            {number(VIA_FERRATA.wetRock.poorFromMm)} mm.
          </li>
          <li>
            <strong>Klettertour:</strong> mittel ab {number(ROCK.wetRock.fairFromMm)} mm, schlecht ab{" "}
            {number(ROCK.wetRock.poorFromMm)} mm.
          </li>
        </ul>
        <p>Für heute fehlt der Wert: Die Prognose reicht nur bis Mitternacht zurück.</p>

        <h3>Gemessene Schneehöhe</h3>
        <p>
          Neben der Prognose zeigt die Tabelle die zuletzt gemessene Schneehöhe einer Messstation des SLF oder von
          MeteoSchweiz, so wie die Station sie meldet. Jeder Wegpunkt bekommt die nächste Station, die höchstens{" "}
          {MAX_KM} km entfernt liegt und höchstens {MAX_ELEVATION_M} m höher oder tiefer; dabei zählen {METERS_PER_KM}{" "}
          Höhenmeter wie 1 km Distanz. Messungen, die älter als {MAX_AGE_DAYS} Tage sind, zählen nicht. Unter dem
          Wegpunkt steht, welche Station gemessen hat, mit einem Link zu ihren Messwerten; dort steht auch, wann.
        </p>
        <p>
          Die automatischen Stationen messen laufend, die Beobachterinnen und Beobachter an den manuellen Stationen
          einmal am Morgen; MeteoSchweiz veröffentlicht diese Werte ein bis zwei Tage später. Die Messung gilt am Ort
          der Station, auf einem flachen, geschützten Messfeld, und nicht für den Tag, den du suchst. Sie wird deshalb
          nicht bewertet: Die Messung hilft dir, die Prognose zu prüfen.
        </p>

        <h3>Lawinengefahr</h3>
        <p>
          Für heute und morgen zählt auch die Lawinengefahr aus dem Lawinenbulletin des SLF. Das SLF publiziert es um 17
          Uhr für den nächsten Tag, mit einer Prognose für den Tag danach, und aktualisiert es um 8 Uhr. Für spätere
          Tage gibt es kein Bulletin, dann wird nur die Schneehöhe bewertet.
        </p>
        <ul>
          <li>
            <strong>Region:</strong> Jeder Start, Pass, Gipfel und jede Hütte in der Schweiz liegt in einer der 149
            Warnregionen des SLF. Für Punkte im Ausland gibt das SLF keine Stufe; dort zählt nur die Schneehöhe.
          </li>
          <li>
            <strong>Kernzone:</strong> Das Bulletin nennt für jedes Lawinenproblem die Höhenlagen und Expositionen, in
            denen es gilt. Liegt der Punkt in dieser Höhe und hat die Tour eine dieser Expositionen (laut Camptocamp),
            zählt die Stufe des Bulletins, z.&nbsp;B. «3−».
          </li>
          <li>
            <strong>Ausserhalb der Kernzone:</strong> Dort sagt das SLF nur, dass die Gefahr kleiner ist, nicht um wie
            viel. Gipfelfenster zeigt dann «&lt;&nbsp;3» und bewertet mit einer Stufe weniger. Eine Stufe wird nie
            geschätzt.
          </li>
          <li>
            <strong>Prognose für den Tag danach:</strong> Sie nennt nur trockene und nasse Lawinen, ohne Höhenlagen und
            Expositionen. Dann zählt ihre Stufe an jedem Punkt der Region.
          </li>
          <li>
            <strong>Vormittag und Nachmittag:</strong> Nennt das Bulletin im Frühling zwei Stufen, zählt die höhere.
          </li>
          <li>
            <strong>Grenzwerte:</strong> gut bis Stufe {avalanche.fairFrom - 1}, mittel bei Stufe {avalanche.fairFrom},
            schlecht ab Stufe {avalanche.poorFrom}. Es zählt der Punkt mit der höchsten Stufe.
          </li>
        </ul>
        <p>
          Gut heisst nicht sicher: Auch bei Stufe 2 passieren viele Lawinenunfälle. Die Bewertung kennt die Steilheit
          der Hänge nicht und ersetzt keine Beurteilung mit dem ganzen Bulletin, der Karte und vor Ort.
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
    </ContentPage>
  );
}
