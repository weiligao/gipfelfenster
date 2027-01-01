import { ExternalLink } from "@/app/components/ExternalLink";
import { isOnSnow, ratesNothing, ratesOnlyAvalanche } from "@/lib/activities";
import { CARRY_M } from "@/lib/conditions/rating";
import { de } from "@/lib/i18n/de";
import { MIN_SHARED_KM, NEAR_KM } from "@/lib/notices/crossing";
import { MAX_REPORTS, REPORT_DAYS } from "@/lib/reports/recent";
import { MAX_AGE_DAYS, MAX_ELEVATION_M, MAX_KM } from "@/lib/snow/stations";
import { MISSING_CANTONS } from "@/lib/sources/bafu-zones/cantons";
import { MIN_HUT_M } from "@/lib/sources/swissnames/place";
import {
  MAX_NEAREST_STOP_WALK_MIN,
  MAX_STOP_WALK_MIN,
  MIN_WALK_SAVED_MIN,
  MAX_NEXT_STOP_DISTANCE_M,
  MAX_STOP_CLIMB_M,
  MAX_STOP_DISTANCE_M,
  STOP_THERE_M,
} from "@/lib/tours/imported";
import { PACE } from "@/lib/walks/network";
import { END_KM, END_STOP_KM, LOCAL_NAME_KM, MAX_GAP_KM, ON_ROUTE_KM, TOP_ABOVE_M } from "@/lib/tours/named-places";
import { MAX_ENDS_KM, ON_PATHS, ON_SNOW, SAME_TRAIL_SHARE, VARIANT_SHARE } from "@/lib/tours/same-tour";
import { SUN_SOURCE } from "@/lib/tours/sources";
import { MAX_ON_MAP } from "@/lib/tours/variant-group";
import { HUBS, HUBS_PER_STOP } from "@/lib/travel/hubs";
import { ORIGINS } from "@/lib/travel/origins";
import { clockTime } from "@/lib/travel/stop";
import { LIGHTNING_RADIUS_KM, MAX_ICE_DAYS, THUNDERSTORM_LPI } from "@/lib/weather/day";
import { ALPINE, calculationParts, hour, ICE, SKI } from "./parts";

// The page in German. Same content as the other languages' files here; keep them in step.

const { number, where, Limits, Scale, More } = calculationParts(de, {
  // After "bei": the dative plural.
  activities: {
    skitouring: "Skitouren",
    snowshoeing: "Schneeschuhtouren",
    winter_hiking: "Winterwanderungen",
    cross_country_skiing: "Langlaufloipen",
    hiking: "Wanderungen",
    via_ferrata: "Klettersteigtouren",
    mountaineering: "Hochtouren",
    rock_climbing: "Kletterrouten",
    ice_climbing: "Eisklettern",
    cycling: "Velotouren",
    mountain_biking: "Mountainbiketouren",
  },
  more: "Mehr dazu",
  table: {
    limits: "Grenzwerte",
    activity: "Tourenart",
    fair: "mittel",
    poor: "schlecht",
    noLimit: "kein Grenzwert",
    notRated: (activities) => `Nicht bewertet bei ${activities}.`,
    meaning: "Was die Werte bedeuten",
    onTour: "Auf der Tour",
  },
  moreThan: (value) => `mehr als ${value}`,
  from: (value) => `ab ${value}`,
  under: (value) => `unter ${value}`,
  andColder: (value) => `${value} und kälter`,
  anyPrecipitation: "ab 0,1 mm/h",
  possibleThunderstorm: "über 0 J/kg",
  fog: "Sicht unter 1 km",
  iceDays: (from, to) => `${from} bis ${to} Eistage`,
  fewerIceDays: (value) => `weniger als ${value} Eistage`,
  level: (value) => `Stufe ${value}`,
  fromLevel: (value) => `ab Stufe ${value}`,
});

export const title = "So rechnet Gipfelfenster";
export const description =
  "Wie Gipfelfenster die Reisezeit mit dem ÖV berechnet und Wetter, Schnee und Lawinengefahr jeder Tour bewertet: was die Werte bedeuten, Grenzwerte und Quellen.";
export const updated = "Stand: Dezember 2026";

export function Content() {
  const { travel, weather, avalanche } = SKI;
  return (
    <>
      <section>
        <h2>Kurz erklärt</h2>
        <p>
          Gipfelfenster bewertet für jede Tour und jeden Tag das Wetter und die Verhältnisse: gut, mittel oder schlecht.
          Dazu vergleicht es die Werte der Prognose und des Lawinenbulletins mit Grenzwerten, die von der Tourenart
          abhängen und weiter unten stehen. Nach diesen Stufen kannst du filtern.
        </p>
        <ul>
          <li>
            <strong>Gut:</strong> Kein Wert ist mittel oder schlecht. Die Werte lassen für eine erfahrene Person keine
            Erschwernis erwarten.
          </li>
          <li>
            <strong>Mittel:</strong> Mindestens ein Wert ist mittel, keiner schlecht. Die Werte sind nicht ideal, aber
            für eine erfahrene Person ist die Tour damit in der Regel noch gut machbar.
          </li>
          <li>
            <strong>Schlecht:</strong> Mindestens ein Wert ist schlecht.
          </li>
        </ul>
        <p>
          Es zählt der schlechteste Wert über alle Wegpunkte, am Vormittag und am Nachmittag. Quelle und Stand der Werte
          stehen unter der Tabelle der Tour.
        </p>
        <p>
          Das Symbol auf der Karte zeigt die schlechtere der beiden Bewertungen oder, wenn eine fehlt, die andere.
          Wählst du eine Tour, siehst du beide.
        </p>
        <p>
          Die Grenzwerte sind Faustregeln nach Angaben von Wetterdiensten, dem SLF und Bergsportquellen. Sie sind nicht
          wissenschaftlich überprüft und passen nicht für jede Tour, jede Person und jeden Tag.
        </p>
        <p>
          <strong>Gut heisst nicht sicher.</strong> Die Stufe berücksichtigt weder das Gelände, die Steilheit der Hänge
          und die Schwierigkeit der Route noch deine Erfahrung und die Verhältnisse vor Ort. Prognosen können falsch
          sein. Die Stufe ersetzt keine eigene Planung und keine Beurteilung vor Ort: Du entscheidest, ob und wie du
          eine Tour machst.
        </p>
      </section>

      <section>
        <h2>Welche Touren du siehst</h2>
        <p>
          Ohne andere Wahl siehst du die Touren, die beide Punkte erfüllen; die übrigen findest du unter «
          {de.filters.advanced}»:
        </p>
        <ul>
          <li>
            <strong>Haltestelle:</strong> Start und Ende haben eine Haltestelle, die zu Fuss höchstens{" "}
            {MAX_STOP_WALK_MIN} Minuten entfernt ist oder in Luftlinie höchstens {number(MAX_STOP_DISTANCE_M / 1000)}{" "}
            km. Bei mehr als {number(STOP_THERE_M)} m Luftlinie darf sie dabei höchstens {number(MAX_STOP_CLIMB_M)} m
            höher oder tiefer liegen; der Fussweg darf höchstens {MAX_NEAREST_STOP_WALK_MIN} Minuten dauern. Es zählt
            die nächste, ausser eine andere ist zu Fuss mehr als {MIN_WALK_SAVED_MIN} Minuten schneller erreicht. Diese
            Gehzeit dient nur der Auswahl, mit {number(PACE.km)} km, {PACE.upM} m Aufstieg oder {PACE.downM} m Abstieg
            pro Stunde. Der Tag spielt keine Rolle.
          </li>
          <li>
            <strong>Verbindung:</strong> An diesem Tag gibt es eine Verbindung hin und zurück.
          </li>
        </ul>
        <p>
          Bei «{de.tour.ends.descent}» beschreibt die Quelle einen anderen Abstieg, zeichnet ihn aber nicht ein: Das
          Ende ist nicht bekannt. Bewertet ist immer nur der gewählte Tag, auch wenn eine Tour laut Quelle mehrere
          dauert.
        </p>
        <p>
          Fehlt einer Tour ein Wert, siehst du sie nur ohne den passenden Filter. Ausnahme: {where(ratesOnlyAvalanche)}{" "}
          ohne <a href="#lawinengefahr">Lawinenbulletin</a>, und für den Filter «{de.filters.conditions}»{" "}
          {where(ratesNothing)}.
        </p>
      </section>

      <section>
        <h2 id="reisezeit">Reisezeit</h2>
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
            <strong>Haltestelle:</strong> wie oben gewählt. Hat sie an diesem Tag keine passende Verbindung, zählt die
            nächste im Umkreis von {number(MAX_NEXT_STOP_DISTANCE_M / 1000)} km Luftlinie.
          </li>
          <li>
            <strong>Fussweg:</strong> nicht eingerechnet. Ist die Haltestelle zu Fuss mehr als {number(STOP_THERE_M)} m
            entfernt, stehen Distanz, Aufstieg und Abstieg des schnellsten Wegs auf der Seite der Tour, berechnet auf
            den Strassen und Wegen von swissTLM3D (swisstopo), im Sommer wie im Winter. Wege über Gletscher und
            Sperrungen fehlen dort. Ohne bekannten Weg steht die Luftlinie.
          </li>
          <li>
            <strong>Sonnenaufgang und Sonnenuntergang:</strong> am Start und am Ende, berechnet mit den Formeln der{" "}
            <ExternalLink href={SUN_SOURCE.url}>NOAA</ExternalLink> für einen flachen Horizont, auf etwa eine Minute
            genau. Hinter Bergen kommt die Sonne später und geht früher.
          </li>
        </ul>
        <p>
          Führt eine Tour an einen anderen Ort, gilt die Richtung, in der ihre Wegpunkte aufgeführt sind. Keine
          Reisezeit gibt es, wenn Start oder Ende nicht bekannt oder ohne Haltestelle in der Nähe ist oder die
          Haltestelle in den Fahrplandaten fehlt, vor allem bei Sesselbahnen und saisonalen Bussen. Wie lange die Tour
          dauert, schätzt Gipfelfenster nicht: Ob die Zeit dazwischen reicht, entscheidest du. Zeiten und Distanz aus
          der Quelle stehen unverändert auf der Seite der Tour; die Distanz auch in Liste und Filter. Die Bewertungen
          verwenden beide nicht.
        </p>
        <p>
          Bei {where((profile) => profile.withBike === true)} zählen nur Verbindungen, die Velos mitnehmen, nach den
          Angaben im Fahrplan. Steht dort nichts, zählen Züge dazu und Postautos bei freiem Platz; bei anderen Bussen,
          Trams, Seilbahnen und Schiffen steht auf der Seite der Tour, dass die Mitnahme nicht angegeben ist. Ob eine
          Reservation nötig sein kann, richtet sich bei den InterCity-Linien nach der Regel der SBB für das Datum, sonst
          nach dem Fahrplan, der nicht nach Tagen unterscheidet.
        </p>
        <p>
          <strong>{de.surface.heading}:</strong> Bei den Wander-, Velo- und Mountainbikerouten des ASTRA berechnet
          Gipfelfenster aus dessen Wegnetz, wie viele Kilometer auf welchem Belag liegen. Fahrten mit Schiff, Bus oder
          Bahn zählen nicht mit. Singletrails sind nur bei Mountainbiketouren ausgewiesen und zählen nicht zum
          Naturbelag.
        </p>
        <More>
          <p>Sind mehrere Verbindungen gleich kurz, zählt die späteste.</p>
          <p>
            Gipfelfenster berechnet die Verbindungen jede Nacht ab {HUBS.length} grossen Bahnhöfen. Startest du an einer
            anderen Haltestelle, setzt es die Reise aus zwei Teilen zusammen: von deiner Haltestelle zu einem der{" "}
            {HUBS_PER_STOP} dieser Bahnhöfe, die du am schnellsten erreichst, und nach dem Umsteigen dort weiter zur
            Tour. Die Rückfahrt geht umgekehrt. Die Reisezeit kann deshalb länger sein als mit der schnellsten
            Verbindung, aber nie kürzer. Die Links zum SBB-Fahrplan zeigen die tatsächlichen Verbindungen.
          </p>
        </More>
      </section>

      <section>
        <h2>Schwierigkeit</h2>
        <p>
          Die Schwierigkeit stammt aus der Quelle der Tour. Ski-, Schneeschuhtouren und Wanderungen (T1 bis T6) stehen
          auf den Skalen des SAC, Mountainbiketouren auf der Singletrail-Skala (S0 bis S5). Andere Skalen rechnet
          Gipfelfenster um. Die schwierigsten Touren können schwieriger sein als die umgerechnete Stufe:
        </p>
        <ul>
          <li>
            <strong>Wanderland Schweiz:</strong> leicht = T1, mittel = T2. Hindernisfreie Wege sind immer T1, denn ihre
            Stufe gilt für den Rollstuhl. Nach ihr kannst du sie in den erweiterten Filtern suchen.
          </li>
          <li>
            <strong>Mountainbikeland Schweiz:</strong> leicht = S0, mittel = S1, schwer = S2.
          </li>
          <li>
            <strong>Signalisierte Schneeschuhrouten:</strong> leicht = WT1, mittel = WT2, schwer = WT3.
          </li>
          <li>
            <strong>Camptocamp, Schneeschuhtouren:</strong> R1 bis R5 = WT1 bis WT5.
          </li>
          <li>
            <strong>Camptocamp, Mountainbiketouren:</strong> V1 bis V5 = S0 bis S4.
          </li>
        </ul>
        <p>
          Langlaufloipen haben die Stufe von SchweizMobil: leicht bis 8 km und 100 m Aufstieg, mittel bis 16 km und 200
          m, sonst schwer. Sie sagt nichts über die Technik und ist nicht die Farbe auf den Tafeln.
        </p>
        <p>
          Auch Velotouren haben die Stufe von SchweizMobil für die Kondition, nach Länge und Aufstieg. Eine für die
          Technik gibt es nicht.
        </p>
        <p>Gibt die Quelle keine Schwierigkeit an:</p>
        <ul>
          <li>
            <strong>Signalisierte Winterwanderwege:</strong> Für sie gibt es keinen Filter.
          </li>
          <li>
            <strong>Klettersteige (K1 bis K6):</strong> Es gilt die Schwierigkeit von OpenStreetMap, ohne «+» und «-».
            Hat ein Klettersteig mehrere Teile, zählt meist der schwierigste.
          </li>
        </ul>
        <More>
          <p>
            Für die Mountainbike-Skala von Camptocamp gibt es keine offizielle Umrechnung. Gipfelfenster stützt sich auf
            die Beschreibungen beider Skalen. V5 umfasst S4 und S5, Gipfelfenster verwendet S4. Camptocamp bewertet die
            Route als Ganzes; kurze Stellen können schwieriger sein.
          </p>
          <p>
            Die Umrechnung für Wanderland und Mountainbikeland Schweiz folgt dem Handbuch «Schwierigkeitsgrade
            Langsamverkehr» von SchweizMobil (2020). Bei Wanderland umfasst «mittel» T2 und T3, Gipfelfenster verwendet
            T2. Schwierige Routen von Mountainbikeland können ausnahmsweise Stellen mit S3 haben.
          </p>
          <p>
            Für die signalisierten Schneeschuhrouten nennt das Handbuch keine Stufen des SAC. Gipfelfenster stützt sich
            auf seine Beschreibungen: Leicht ist nicht steil und in der Regel ungefährlich, mittel ist mässig steil und
            teilweise exponiert, schwer ist oft steil und exponiert. WT1 und WT2 sind gleich steil, aber nur bei WT1
            besteht laut SAC keine Lawinengefahr. Das sagt «leicht» nicht aus, eine solche Route kann also auch WT2
            sein.
          </p>
          <p>
            Auch für die Schneeschuh-Skala von Camptocamp gibt es keine offizielle Umrechnung. Laut den Beschreibungen
            ist R2 höchstens etwa 20° steil und nicht markiert, R3 steiler, R4 ab 30° und R5 ab etwa 35°. Die SAC-Touren
            auf dieselben Gipfel sind bei R2 etwa gleich oft mit WT2 und WT3 eingestuft.
          </p>
        </More>
      </section>

      <section>
        <h2>Touren aus mehreren Quellen</h2>
        <p>
          Eine Tour aus mehreren Quellen steht nur einmal da, mit den Werten und Wegpunkten der offiziellen Quelle
          (swisstopo und SAC oder SchweizMobil) und den Berichten von Camptocamp. Die Links zu allen Quellen stehen auf
          ihrer Seite unter «{de.tour.sections.sources}».
        </p>
        <More>
          <p>
            Ob zwei Einträge dieselbe Tour sind, berechnet Gipfelfenster aus den eingezeichneten Routen: Beide müssen
            auf mindestens {ON_PATHS.share * 100} % ihrer Länge höchstens {ON_PATHS.km * 1000} m auseinanderliegen. Bei
            einer Überschreitung dürfen zudem die beiden Startorte und die beiden Zielorte je höchstens{" "}
            {number(MAX_ENDS_KM)} km auseinanderliegen. Touren ohne eingezeichnete Route können deshalb doppelt
            vorkommen.
          </p>
          <p>
            Bei Ski- und Schneeschuhtouren müssen beide Einträge auf denselben Gipfel führen. Weil Spuren im Schnee
            stärker voneinander abweichen, genügt es dort, wenn die Routen auf mindestens {ON_SNOW.share * 100} % ihrer
            Länge höchstens {ON_SNOW.km * 1000} m auseinanderliegen.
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
            Auf der Seite einer Tour stehen unter «{de.tour.sections.previousStages}» die Touren desselben Typs, die
            dort enden, wo sie beginnt, und unter «{de.tour.sections.nextStages}» jene, die dort beginnen, wo sie endet.
            Eine Tour hin und zurück kann auch an ihrem Ziel enden oder von dort aus nur hinunter führen, eine
            Überschreitung zählt nur in der beschriebenen Richtung. Das gilt an einer Hütte, einem Gipfel oder einem
            Pass ohne Haltestelle im Umkreis von {number(STOP_THERE_M)} m und am Ziel der Tour, nicht in einem Dorf oder
            an einem Bahnhof, weil dort zu viele Touren beginnen. Dazu kommen immer die benachbarten Etappen einer
            signalisierten Route. Varianten der Tour und Klettereien stehen nicht dabei. Die Karte zeigt je höchstens{" "}
            {MAX_ON_MAP}, bei mehr wählst du unter der Tabelle, welche. Ob sich das an einem Tag machen lässt,
            entscheidest du.
          </p>
          <p>
            Signalisierte Wanderungen, Winterwanderungen, Velo- und Mountainbiketouren haben nur dann ein solches Ziel,
            wenn sie keine Etappe sind und ihr Titel einen Gipfel, einen Pass oder eine Hütte nennt. Sonst sind sie
            Varianten, wenn sie einen grossen Teil des Wegs teilen, zum Beispiel wenn eine im Tal beginnt und die andere
            an der Bergstation: Die eine muss auf mindestens {VARIANT_SHARE.shorter * 100} % ihrer Länge der anderen
            folgen und diese auf mindestens {VARIANT_SHARE.longer * 100} % der einen. Dieselbe Route in der
            Gegenrichtung zählt nicht dazu.
          </p>
        </More>
      </section>

      <section>
        <h2>Tabelle der Wegpunkte</h2>
        <p>
          Die Tabelle zeigt für jeden Wegpunkt das Wetter am Vormittag und am Nachmittag und die Verhältnisse des Tages,
          mit den Werten, die für die Tourenart zählen. Mittlere und schlechte Werte sind farbig und fett.
        </p>
        <More>
          <p>
            Die Wegpunkte stehen in der Reihenfolge, in der du die Tour gehst: entlang der Route, wo die Quelle sie
            eingezeichnet hat. Sonst ist die Reihenfolge geschätzt: der kürzeste Weg vom Start über alle Wegpunkte, bei
            einer Überschreitung zum anderen Ende, bei einer Rundtour zurück zum Start. Ein Wegpunkt jenseits eines
            Grats kann deshalb falsch eingereiht sein.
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
              Bergbahnen, höchstens {ON_ROUTE_KM * 1000} m neben der Route und etwa auf ihrer Höhe. Hütten jenseits der
              Grenze, die swisstopo nicht kennt, stammen von OpenStreetMap, ihre Höhen aus dem Höhenmodell von
              swisstopo.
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
            Den höchsten Punkt der Touren von Wanderland, Veloland und Mountainbikeland Schweiz berechnet Gipfelfenster
            aus dem Höhenprofil.
          </p>
          <p>
            Camptocamp zählt den Aufstieg manchmal nicht ab dem Start, den Gipfelfenster zeigt, sondern ab einer Hütte,
            einer Bergstation oder dem Ende einer Strasse. Ist er mehr als 150 m und mehr als 20 % kleiner als die Höhe
            vom Start zum höchsten Punkt, sagt ein Hinweis beim Wert, ab wo er vermutlich gezählt ist. Das leitet
            Gipfelfenster aus dem tiefsten Punkt der Route, den verknüpften Hütten und den Ortsnamen von swisstopo ab.
            Der angegebene Wert bleibt unverändert, auch für Filter und Sortierung.
          </p>
          <p>
            Bei den Ski- und Schneeschuhtouren von swisstopo und dem SAC ist nur das Ziel mit seiner Höhe angegeben. Es
            liegt dort, wo eine der Routen dorthin am offiziellen Ort mit diesem Namen vorbeiführt, sonst dort, wo die
            Höhe passt. Start und Ende nennt oft der Titel, etwa «Von Schwarzsee nach Jaun»: Der Ort zählt, wenn die
            Route dort beginnt oder wenn seine Höhe zum angegebenen Aufstieg passt. Sonst ist es das Ende der
            eingezeichneten Route, das am besten zu den angegebenen Höhenmetern passt. Passt keines, bleibt der Start
            unbekannt. Die Höhen entlang der Route stammen aus dem Höhenmodell swissALTIRegio von swisstopo. Aufstieg
            und Abstieg sind immer die angegebenen.
          </p>
          <p>
            Bei {where(isOnSnow)} zeigt die Tabelle dazu Neuschnee und gemessene Schneehöhen, ohne sie zu bewerten
            (siehe <a href="#gemessene-schneehoehe">Gemessene Schneehöhe und Neuschnee</a>).
          </p>
        </More>
      </section>

      <section>
        <h2>Wetter</h2>
        <p>
          Bewertet wird das Wetter tagsüber, von {hour(weather.from)} bis {hour(weather.to)} Uhr, bei Hochtouren ab{" "}
          {hour(ALPINE.weather.from)} Uhr, weil sie in der Nacht beginnen: je am Vormittag (bis {hour(weather.split)}{" "}
          Uhr) und am Nachmittag, an jedem Wegpunkt der Tour. Bewölkung allein zählt nicht.
        </p>
        <More>
          <p>
            Die Prognose stammt aus den Wettermodellen ICON-CH1 und ICON-CH2 von MeteoSchweiz, für jeden Punkt aus dem
            nächstgelegenen Modellfeld ähnlicher Höhe, die Temperatur auf seine Höhe umgerechnet. Einzelne Grate und
            Rinnen kennt es nicht: Vor Ort kann es windiger, kälter oder nasser sein.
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
        <Limits of="thunderstorm" />
        <More>
          <p>
            Das Blitzpotenzial (in J/kg) misst, wie viel Energie eine Gewitterwolke hat, um elektrische Ladung zu
            trennen: aus dem Aufwind und dem Eis, Graupel und Wasser in der Wolke. Das höchste im Umkreis zählt, weil
            das Modell Gewitterzellen oft einige Kilometer daneben setzt und schon ein Gewitter in der Nähe gefährlich
            ist. Ab {number(THUNDERSTORM_LPI)} J/kg ist ein Gewitter wahrscheinlich, und das Wetter ist bei jeder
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
        <Limits of="precipitation" />
        <More>
          <p>Niederschlag zählt ab 0,1 mm in einer Stunde, auch ein kurzer Schauer.</p>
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
        <Limits of="gusts" />

        <h3 id="windchill">Windchill</h3>
        <p>Der Windchill sagt, wie kalt sich die Luft bei Wind auf der Haut anfühlt. Es zählt der kälteste Wert.</p>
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
        <Limits of="windChill" />
        <More>
          <p>
            Gipfelfenster rechnet den Windchill-Index, den auch MeteoSchweiz und der kanadische Wetterdienst verwenden,
            aus der Temperatur und dem Wind in 10 m Höhe. Die Angaben zu den Erfrierungen stammen vom kanadischen
            Wetterdienst.
          </p>
        </More>

        <h3 id="waerme">Wärme</h3>
        <p>Es zählt die wärmste Stunde, ausser bei Hochtouren: Dort oben ist es selten so warm.</p>
        <Scale
          value="wärmste Stunde"
          rows={[
            ["ab 26 °C", "Im Aufstieg anstrengend, du brauchst viel Wasser."],
            ["ab 30 °C", "Ein Hitzetag nach MeteoSchweiz: Auf langen Aufstiegen droht Hitzeerschöpfung."],
            ["ab 35 °C", "Ein Hitzschlag droht."],
          ]}
        />
        <Limits of="heat" />

        <h3 id="nebel">Nebel</h3>
        <p>
          Als Nebel gilt eine Sichtweite unter 1 km ohne Niederschlag. Er zählt, wo du den Weg finden musst, nicht am
          Fels oder am Eisfall.
        </p>
        <Limits of="fog" />
      </section>

      <section>
        <h2>Verhältnisse</h2>
        <p>Je nach Tourenart zählen Schnee, nasser Untergrund, die Kälte der Tage davor und die Lawinengefahr.</p>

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
            ["25 bis 50 cm", "Mit Ski möglich, auf abgeblasenen Stellen ragen Steine heraus."],
            ["ab 50 cm", "Genug Schnee für Ski, meist auch auf abgeblasenen Stellen."],
          ]}
        />
        <Limits of="snow" />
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
          Hälfte des Regens der 24 Stunden davor, an der Stelle mit dem meisten Regen. Schnee zählt nur bei der
          Schneehöhe.
        </p>
        <Scale
          value="Regen davor"
          rows={[
            ["1 mm", "Ein Schauer: Fels ist stellenweise feucht, nach einigen Sonnenstunden trocken."],
            ["3 bis 5 mm", "Ein paar Regenstunden: Wege sind matschig, Wurzeln und Platten rutschig, Risse nass."],
            ["10 bis 15 mm", "Ein Regentag: Steiles Gras ist rutschig, Risse sickern einen Tag oder länger."],
            ["ab 25 mm", "Starkregen: Wege sind durchnässt, Bäche hoch."],
          ]}
        />
        <Limits of="wetGround" />
        <More>
          <p>
            Der Wert ist aus der Prognose von MeteoSchweiz berechnet, an jedem Start, Pass, Gipfel, jeder Hütte und
            jedem Klettergebiet der Tour. Wie schnell Fels, Wege und Wurzeln trocknen, hängt von Sonne, Wind und
            Exposition ab. Die kennt Gipfelfenster nicht, deshalb sind die Grenzwerte vorsichtig.
          </p>
          <p>
            Den Regen der Tage davor übernimmt Gipfelfenster aus seiner früheren Berechnung, denn MeteoSchweiz behält
            Prognosen nur 24 Stunden. Fehlt er, etwa für einen neuen Wegpunkt, steht unter der Tabelle, dass der nasse
            Untergrund nicht oder nur nach den letzten 24 Stunden bewertet ist.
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
        <Limits of="coldSpell" />
        <More>
          <p>
            Die Eistage zählen ab {hour(ICE.weather.from)} Uhr am Tag der Tour zurück, höchstens {MAX_ICE_DAYS}, laut
            der Prognose von MeteoSchweiz für die Höhe des Wasserfalls. Nur Wasserfälle und Klettergebiete zählen, denn
            dort ist das Eis; am Gipfel ist es oft kälter, am Start wärmer. Hat eine Tour weder Wasserfall noch
            Klettergebiet als Wegpunkt, etwa eine Eisrinne zu einem Gipfel, wird die Kälteperiode nicht bewertet.
          </p>
          <p>
            Auch hier stammen die Tage davor aus der früheren Berechnung. Reicht sie noch nicht weit genug zurück, zeigt
            die Tabelle «≥» vor der Zahl, und unter {ICE.coldSpell.goodFromDays} Tagen steht unter der Tabelle, dass die
            Kälteperiode nicht bewertet ist.
          </p>
          <p>Der Wert ist grob: Sonne, Wassermenge und die Kälte in der Schlucht kennt Gipfelfenster nicht.</p>
        </More>

        <h3 id="lawinengefahr">Lawinengefahr</h3>
        <p>
          Für heute und morgen zählt die Gefahrenstufe des Lawinenbulletins des SLF, die das SLF für die ganze Region
          angibt, an jedem Punkt der Tour und nie tiefer. Liegt die Tour in mehreren Regionen, zählt die höchste Stufe.
          Für spätere Tage gibt es kein Bulletin.
        </p>
        <p>
          Bei {where(ratesOnlyAvalanche)} zählt für die Verhältnisse nur die Lawinengefahr. Ohne Bulletin für den Tag
          oder den Ort sind sie nicht bewertet, und der Filter «{de.filters.conditions}» blendet die Touren nicht aus.
          Das heisst nicht, dass die Lawinengefahr gering ist.
        </p>
        <p>
          Bei {where(ratesNothing)} sind die Verhältnisse nie bewertet: Laut SchweizMobil führen Loipen durch
          lawinensicheres Gelände und werden bei Gefahr gesperrt. Ob eine offen und gespurt ist, steht auf ihrer Seite
          bei SchweizMobil. Statt einer Bewertung steht die Schneehöhe laut Prognose am Wegpunkt mit dem wenigsten
          Schnee, ohne Kunstschnee.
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
        <Limits of="avalanche" />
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
              genauen Routenverlauf. Die Kernzonen stehen im Bulletin, das bei den Wegpunkten verlinkt ist.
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
          in der Nähe. Dort findest du die gemessene Schneehöhe. Die Tabelle zeigt dazu den Neuschnee der letzten 24
          Stunden. Beide sind nicht bewertet; mit ihnen kannst du die Prognose prüfen.
        </p>
        <More>
          <p>
            Bei jedem Wegpunkt steht die nächste Station, die in Luftlinie höchstens {MAX_KM} km entfernt ist und
            höchstens {MAX_ELEVATION_M} m höher oder tiefer liegt. Passt eine Station zu mehreren Wegpunkten, steht sie
            beim nächsten. Messungen, die älter als {MAX_AGE_DAYS} Tage sind, zählen nicht. Wann gemessen wurde, steht
            auf der verlinkten Seite der Station.
          </p>
          <p>
            Die automatischen Stationen messen laufend, die Beobachterinnen und Beobachter an den manuellen Stationen
            einmal am Morgen; MeteoSchweiz veröffentlicht diese Werte ein bis zwei Tage später. Die Messung gilt für ein
            flaches, geschütztes Messfeld bei der Station, nicht für den Tag, den du suchst. Neuschnee macht die
            Lawinengefahr grösser.
          </p>
        </More>

        <h3 id="tourenberichte">Tourenberichte</h3>
        <p>
          Unter «{de.tour.sections.reports}» stehen die letzten {MAX_REPORTS} Berichte zur Route auf Camptocamp, auch
          wenn sie Jahre alt sind; hat die Route mehr, zeigt sie «{de.tour.reports.showAll}». Bewertet wird nichts
          daraus.
        </p>
        <More>
          <p>
            Zu jedem siehst du das Datum, die angegebene Schwierigkeit, umgerechnet auf die Skala der Tour, und, falls
            vorhanden, die Bewertung der Verhältnisse. Sie gilt für den Tag des Berichts, nicht für heute. Unter «
            {de.filters.advanced}» kannst du nur Touren mit einem Bericht der letzten {REPORT_DAYS} Tage anzeigen
            lassen.
          </p>
        </More>
      </section>

      <section>
        <h2 id="sperrungen">Sperrungen</h2>
        <p>
          Bei {where((profile) => profile.closuresOn.length > 0)} zeigt Gipfelfenster die Sperrungen, die das ASTRA und
          die Kantone auf Wanderwegen, Velo- und Mountainbikerouten melden: mit einer Absperrung als Symbol neben dem
          Titel, mit dem Text der Meldung auf der Seite der Tour und als gestrichelte Linie auf der Karte. Sie zählen
          nicht für die Bewertung. Touren, die auf ihrem Weg ohne gemeldete Umleitung gesperrt sind, erscheinen nur,
          wenn du sie einblendest (erweiterte Filter). Die Meldungen können unvollständig sein; es gilt, was vor Ort
          signalisiert ist.
        </p>
        <More>
          <ul>
            <li>
              <strong>Welche Touren:</strong> Eine Sperrung gehört zur Tour, wenn deren Route dem gesperrten Abschnitt
              über mindestens {number(MIN_SHARED_KM * 1000)} m folgt und dabei höchstens {number(NEAR_KM * 1000)} m
              daneben liegt; ist er kürzer, über den grössten Teil davon. Kreuzt die Route ihn nur, zählt er nicht.
              Fehlt die Route, prüft Gipfelfenster nur die Wegpunkte. Sperrungen auf Mountainbikerouten zählen nur für
              Mountainbiketouren, die auf Velorouten, auch gesperrte Passstrassen, für Velo- und Mountainbiketouren.
            </li>
            <li>
              <strong>Welche Tage:</strong> Nennt die Meldung einen ersten und einen letzten Tag, erscheint sie nur in
              dieser Zeit, sonst immer, etwa bei «bis auf Weiteres». Ob ein Abschnitt nur an Werktagen gesperrt ist,
              steht nur im Text der Meldung.
            </li>
            <li>
              <strong>Umleitung:</strong> «Mit Umleitung» steht, wo die Meldung eine enthält. Den Verlauf zeigt die
              verlinkte Karte von swisstopo.
            </li>
          </ul>
        </More>
      </section>

      <section>
        <h2 id="schiessen">Militärisches Schiessen</h2>
        <p>
          Führt eine Tour durch die Gefahrenzone eines Schiessplatzes der Schweizer Armee, zeigt ihre Seite, ob dort am
          gewählten Tag geschossen wird, mit den Zeiten und der Schiessanzeige. An Tagen mit Schiessen steht ein
          Fadenkreuz neben dem Titel, und die Zone ist auf der Karte rot. Auch das zählt nicht für die Bewertung und
          blendet keine Tour aus: Wann und wo du passieren kannst, etwa in Schiesspausen, steht in der Schiessanzeige.
        </p>
        <More>
          <ul>
            <li>
              <strong>Welche Touren:</strong> alle, deren Route auch nur ein kurzes Stück durch eine Gefahrenzone führt
              oder die einen Wegpunkt darin haben. Fehlt die Route, zählen nur die Wegpunkte.
            </li>
            <li>
              <strong>Welche Tage:</strong> Die Armee publiziert die Schiessanzeigen für etwa die nächsten 10 Tage.
            </li>
          </ul>
        </More>
      </section>

      <section>
        <h2 id="wildruhezonen">Wildruhezonen und Jagdbanngebiete</h2>
        <p>
          Bei {where(isOnSnow)} zeigt die Seite der Tour, durch welche Wildruhezonen und eidgenössischen Jagdbanngebiete
          die Route führt, mit Bestimmung und Schutzzeit im Wortlaut der Quelle. In der Schutzzeit sind sie auf der
          Karte orange. Sie zählen nicht für die Bewertung und blenden keine Tour aus. Ob du durch eine Zone darfst,
          sagt Gipfelfenster nicht: Die eingezeichneten Wege stehen auf der verlinkten Karte des Bundes, und geräumte
          Strassen und Winterwanderwege fehlen in den Daten.
        </p>
        <More>
          <ul>
            <li>
              <strong>Welche Zonen:</strong> alle, durch welche die Route auch nur ein kurzes Stück führt oder in denen
              ein Wegpunkt liegt. Fehlt die Route, zählen nur die Wegpunkte.
            </li>
            <li>
              <strong>Welche Tage:</strong> Ausserhalb der Schutzzeit steht nur eine Zeile. Beschreibt die Quelle die
              Schutzzeit in Worten, etwa «16.12. bis Ende Skisaison», erscheint die Zone immer.
            </li>
            <li>
              <strong>Welche Kantone:</strong> Nicht enthalten sind die Wildruhezonen der Kantone{" "}
              {MISSING_CANTONS.join(", ")}, weil Daten fehlen oder nicht weitergegeben werden dürfen. Eine Tour kann
              dort also durch eine Zone führen, ohne dass es auf ihrer Seite steht.
            </li>
          </ul>
        </More>
      </section>
    </>
  );
}
