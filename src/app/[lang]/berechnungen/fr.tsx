/* eslint no-irregular-whitespace: ["error", { "skipJSXText": true, "skipTemplates": true }] -- French has no-break spaces inside « » and before : ; ? ! */
import { ExternalLink } from "@/app/components/ExternalLink";
import { isOnSnow, ratesNothing, ratesOnlyAvalanche } from "@/lib/activities";
import { CARRY_M } from "@/lib/conditions/rating";
import { fr } from "@/lib/i18n/fr";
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

// The page in French. Same content as the other languages' files here; keep them in step.

const quoted = (name: string) => `« ${name} »`;

const { number, where, Limits, Scale, More } = calculationParts(fr, {
  activities: {
    skitouring: "les randonnées à ski",
    snowshoeing: "les randonnées en raquettes",
    winter_hiking: "les randonnées hivernales",
    cross_country_skiing: "les pistes de ski de fond",
    hiking: "les randonnées",
    via_ferrata: "les via ferrata",
    mountaineering: "les courses en haute montagne",
    rock_climbing: "les voies d'escalade",
    ice_climbing: "les cascades de glace",
    cycling: "les tours à vélo",
    mountain_biking: "les tours à VTT",
  },
  more: "En savoir plus",
  table: {
    limits: "Limites",
    activity: "Activité",
    fair: "moyen",
    poor: "mauvais",
    noLimit: "aucune limite",
    notRated: (activities) => `Non évalué pour ${activities}.`,
    meaning: "Ce que signifient les valeurs",
    onTour: "Pendant la course",
  },
  moreThan: (value) => `plus de ${value}`,
  from: (value) => `dès ${value}`,
  under: (value) => `moins de ${value}`,
  andColder: (value) => `${value} et plus froid`,
  anyPrecipitation: "dès 0,1 mm/h",
  possibleThunderstorm: "au-dessus de 0 J/kg",
  fog: "visibilité inférieure à 1 km",
  iceDays: (from, to) => `${from} à ${to} jours de glace`,
  fewerIceDays: (value) => `moins de ${value} jours de glace`,
  level: (value) => `degré ${value}`,
  fromLevel: (value) => `dès le degré ${value}`,
});

export const title = "Les calculs de Gipfelfenster";
export const description =
  "Comment Gipfelfenster calcule le temps de trajet en transports publics et évalue la météo, la neige et le danger d'avalanches de chaque course : ce que signifient les valeurs, limites et sources.";
export const updated = "État : décembre 2026";

export function Content() {
  const { travel, weather, avalanche } = SKI;
  return (
    <>
      <section>
        <h2>En bref</h2>
        <p>
          Pour chaque course et chaque jour, Gipfelfenster évalue la météo et les conditions : bon, moyen ou mauvais. Il
          compare pour cela les valeurs des prévisions et du bulletin d&apos;avalanches avec des limites qui dépendent
          de l&apos;activité et figurent plus bas. Tu peux filtrer selon ces évaluations.
        </p>
        <ul>
          <li>
            <strong>Bon :</strong> Aucune valeur n&apos;est moyenne ou mauvaise. Pour une personne expérimentée, les
            valeurs ne laissent pas attendre de difficultés.
          </li>
          <li>
            <strong>Moyen :</strong> Au moins une valeur est moyenne, aucune n&apos;est mauvaise. Les valeurs ne sont
            pas idéales, mais une personne expérimentée peut en général encore bien faire la course.
          </li>
          <li>
            <strong>Mauvais :</strong> Au moins une valeur est mauvaise.
          </li>
        </ul>
        <p>
          C&apos;est la plus mauvaise valeur de tous les points de passage qui compte, le matin et l&apos;après-midi. La
          source et l&apos;état des valeurs figurent sous le tableau de la course.
        </p>
        <p>
          Le symbole sur la carte montre la plus mauvaise des deux évaluations ou, si l&apos;une manque, l&apos;autre.
          En choisissant une course, tu vois les deux.
        </p>
        <p>
          Les limites sont des règles empiriques fondées sur les indications de services météorologiques, du SLF et de
          sources spécialisées dans les sports de montagne. Elles ne sont pas vérifiées scientifiquement et ne
          conviennent pas à chaque course, chaque personne et chaque jour.
        </p>
        <p>
          <strong>Bon ne veut pas dire sûr.</strong> L&apos;évaluation ne tient compte ni du terrain, de la raideur des
          pentes et de la difficulté de l&apos;itinéraire, ni de ton expérience et des conditions sur place. Les
          prévisions peuvent être fausses. L&apos;évaluation ne remplace ni ta propre planification ni ton jugement sur
          place : c&apos;est toi qui décides si et comment tu fais une course.
        </p>
      </section>

      <section>
        <h2>Quelles courses tu vois</h2>
        <p>
          Sans autre choix, tu vois les courses qui remplissent les deux points suivants ; tu trouves les autres sous{" "}
          {quoted(fr.filters.advanced)} :
        </p>
        <ul>
          <li>
            <strong>Arrêt :</strong> Le départ et l&apos;arrivée ont un arrêt à {MAX_STOP_WALK_MIN} minutes à pied au
            plus, ou à {number(MAX_STOP_DISTANCE_M / 1000)} km au plus à vol d&apos;oiseau. À plus de{" "}
            {number(STOP_THERE_M)} m à vol d&apos;oiseau, il doit alors être au maximum {number(MAX_STOP_CLIMB_M)} m
            plus haut ou plus bas ; le chemin à pied ne doit pas dépasser {MAX_NEAREST_STOP_WALK_MIN} minutes.
            C&apos;est l&apos;arrêt le plus proche qui compte, sauf si un autre est plus rapide à pied de plus de{" "}
            {MIN_WALK_SAVED_MIN} minutes. Ce temps de marche ne sert qu&apos;à choisir, avec {number(PACE.km)} km,{" "}
            {PACE.upM} m de montée ou {PACE.downM} m de descente par heure. Le jour ne joue aucun rôle.
          </li>
          <li>
            <strong>Liaison :</strong> Ce jour-là, il existe une liaison à l&apos;aller et au retour.
          </li>
        </ul>
        <p>
          Avec {quoted(fr.tour.ends.descent)}, la source décrit une autre descente, mais ne la dessine pas :
          l&apos;arrivée n&apos;est pas connue. Seul le jour choisi est évalué, même si une course en dure plusieurs
          selon la source.
        </p>
        <p>
          S&apos;il manque une valeur à une course, tu ne la vois que sans le filtre correspondant. Exception :{" "}
          {where(ratesOnlyAvalanche)} sans <a href="#lawinengefahr">bulletin d&apos;avalanches</a>, et pour le filtre{" "}
          {quoted(fr.filters.conditions)} {where(ratesNothing)}.
        </p>
      </section>

      <section>
        <h2 id="reisezeit">Temps de trajet</h2>
        <p>
          Le temps de trajet est la somme de l&apos;aller le plus court et du retour le plus court en transports publics
          depuis l&apos;arrêt choisi, ou depuis {ORIGINS[0].name} si tu n&apos;en choisis aucun, selon l&apos;horaire et
          sans retards :
        </p>
        <ul>
          <li>
            <strong>Aller :</strong> la liaison la plus courte jusqu&apos;à l&apos;arrêt au départ, avec arrivée à{" "}
            {clockTime(travel.arriveBy)} au plus tard.
          </li>
          <li>
            <strong>Retour :</strong> la liaison la plus courte depuis l&apos;arrêt à l&apos;arrivée, avec départ entre{" "}
            {clockTime(travel.leaveFrom)} et {travel.leaveByAfterSunset} minutes après le coucher du soleil sur place.
          </li>
          <li>
            <strong>Arrêt :</strong> choisi comme ci-dessus. S&apos;il n&apos;a pas de liaison adaptée ce jour-là,
            c&apos;est le suivant dans un rayon de {number(MAX_NEXT_STOP_DISTANCE_M / 1000)} km à vol d&apos;oiseau qui
            compte.
          </li>
          <li>
            <strong>Chemin à pied :</strong> il n&apos;est pas compris. Si l&apos;arrêt est à plus de{" "}
            {number(STOP_THERE_M)} m à pied, la page de la course indique la distance, la montée et la descente du
            chemin le plus rapide, calculées sur les routes et les chemins de swissTLM3D (swisstopo), été comme hiver.
            Les passages sur glacier et les fermetures y manquent. Sans chemin connu, c&apos;est la distance à vol
            d&apos;oiseau.
          </li>
          <li>
            <strong>Lever et coucher du soleil :</strong> au départ et à l&apos;arrivée, calculés avec les formules de
            la <ExternalLink href={SUN_SOURCE.url}>NOAA</ExternalLink> pour un horizon plat, à une minute près environ.
            Derrière les montagnes, le soleil arrive plus tard et part plus tôt.
          </li>
        </ul>
        <p>
          Si une course mène à un autre endroit, c&apos;est le sens dans lequel ses points de passage sont listés qui
          vaut. Il n&apos;y a pas de temps de trajet si le départ ou l&apos;arrivée n&apos;est pas connu ou n&apos;a pas
          d&apos;arrêt à proximité, ou si l&apos;arrêt manque dans les données de l&apos;horaire, le plus souvent pour
          les télésièges et les bus saisonniers. Gipfelfenster n&apos;estime pas la durée de la course : c&apos;est toi
          qui décides si le temps entre les deux suffit. Les temps et la distance de la source figurent tels quels sur
          la page de la course ; la distance aussi dans la liste et les filtres. Les évaluations n&apos;utilisent ni les
          uns ni l&apos;autre.
        </p>
        <p>
          Pour {where((profile) => profile.withBike === true)}, seules comptent les liaisons qui acceptent les vélos,
          selon les indications de l&apos;horaire. Sans indication, les trains comptent, et les cars postaux s&apos;il y
          a de la place ; pour les autres bus, les trams, les remontées mécaniques et les bateaux, la page de la course
          dit que ce n&apos;est pas précisé. Pour les lignes InterCity, l&apos;indication d&apos;une réservation suit la
          règle des CFF pour la date ; sinon, elle suit l&apos;horaire, qui ne distingue pas les jours.
        </p>
        <p>
          <strong>{fr.surface.heading} :</strong> pour les itinéraires de randonnée, de vélo et de VTT de l&apos;OFROU,
          Gipfelfenster calcule à partir de son réseau de chemins combien de kilomètres se trouvent sur quel revêtement.
          Les trajets en bateau, en bus ou en remontée mécanique ne comptent pas. Les singletrails ne sont indiqués que
          pour les tours à VTT et ne comptent pas comme revêtement naturel.
        </p>
        <More>
          <p>Si plusieurs liaisons sont aussi courtes, c&apos;est la plus tardive qui compte.</p>
          <p>
            Chaque nuit, Gipfelfenster calcule les liaisons depuis {HUBS.length} grandes gares. Si tu pars d&apos;un
            autre arrêt, il compose le trajet en deux parties : de ton arrêt à l&apos;une des {HUBS_PER_STOP} de ces
            gares que tu atteins le plus vite, puis, après un changement, jusqu&apos;à la course. Pour le retour,
            c&apos;est l&apos;inverse. Le temps de trajet peut donc être plus long qu&apos;avec la liaison la plus
            rapide, mais jamais plus court. Les liens vers l&apos;horaire des CFF montrent les liaisons réelles.
          </p>
        </More>
      </section>

      <section>
        <h2>Difficulté</h2>
        <p>
          La difficulté vient de la source de la course. Les randonnées à ski, les randonnées en raquettes et les
          randonnées (T1 à T6) utilisent les échelles du CAS, les tours à VTT l&apos;échelle Singletrail (S0 à S5).
          Gipfelfenster convertit les autres échelles. Les courses les plus difficiles peuvent dépasser le degré
          converti :
        </p>
        <ul>
          <li>
            <strong>La Suisse à pied :</strong> facile = T1, moyen = T2. Les chemins sans obstacles sont toujours T1,
            car leur difficulté est prévue pour les fauteuils roulants. Tu peux filtrer selon celle-ci dans les filtres
            avancés.
          </li>
          <li>
            <strong>La Suisse à VTT :</strong> facile = S0, moyen = S1, difficile = S2.
          </li>
          <li>
            <strong>Chemins de randonnée en raquettes balisés :</strong> facile = WT1, moyen = WT2, difficile = WT3.
          </li>
          <li>
            <strong>Camptocamp, courses en raquettes :</strong> R1 à R5 = WT1 à WT5.
          </li>
          <li>
            <strong>Camptocamp, tours à VTT :</strong> V1 à V5 = S0 à S4.
          </li>
        </ul>
        <p>
          Les pistes de ski de fond ont le niveau de SchweizMobil : facile jusqu&apos;à 8 km et 100 m de montée, moyen
          jusqu&apos;à 16 km et 200 m, sinon difficile. Il ne dit rien de la technique et n&apos;est pas la couleur des
          panneaux.
        </p>
        <p>
          Les tours à vélo ont aussi le niveau de condition physique de SchweizMobil, selon la longueur et la montée. Il
          n&apos;y en a pas pour la technique.
        </p>
        <p>Si la source n&apos;indique pas de difficulté :</p>
        <ul>
          <li>
            <strong>Chemins de randonnée hivernale balisés :</strong> Il n&apos;y a pas de filtre pour eux.
          </li>
          <li>
            <strong>Via ferrata (K1 à K6) :</strong> La difficulté d&apos;OpenStreetMap s&apos;applique, sans « + » ni
            « - ». Si une via ferrata a plusieurs parties, c&apos;est le plus souvent la plus difficile qui compte.
          </li>
        </ul>
        <More>
          <p>
            Il n&apos;existe pas de conversion officielle pour l&apos;échelle VTT de Camptocamp. Gipfelfenster se fonde
            sur les descriptions des deux échelles. V5 couvre S4 et S5 ; Gipfelfenster prend S4. Camptocamp cote
            l&apos;itinéraire dans son ensemble ; de courts passages peuvent être plus difficiles.
          </p>
          <p>
            La conversion pour La Suisse à pied et La Suisse à VTT suit le manuel de SuisseMobile{" "}
            <span lang="de">«Schwierigkeitsgrade Langsamverkehr»</span> (2020). Pour La Suisse à pied, « moyen » couvre
            T2 et T3 ; Gipfelfenster prend T2. Les itinéraires difficiles de La Suisse à VTT peuvent exceptionnellement
            avoir des passages en S3.
          </p>
          <p>
            Pour les chemins en raquettes balisés, le manuel n&apos;indique pas de degrés du CAS. Gipfelfenster se fonde
            sur ses descriptions : facile n&apos;est pas raide et en général sans danger, moyen est moyennement raide et
            en partie exposé, difficile est souvent raide et exposé. WT1 et WT2 sont aussi raides l&apos;un que
            l&apos;autre, mais selon le CAS seul WT1 est sans danger d&apos;avalanches. « Facile » n&apos;en dit rien,
            un tel itinéraire peut donc aussi être en WT2.
          </p>
          <p>
            Il n&apos;existe pas non plus de conversion officielle pour l&apos;échelle raquettes de Camptocamp. Selon
            ses descriptions, R2 ne dépasse pas environ 20° et n&apos;est pas balisé, R3 est plus raide, R4 commence à
            30° et R5 à environ 35°. Pour R2, les courses du CAS vers les mêmes sommets sont à peu près aussi souvent
            WT2 que WT3.
          </p>
        </More>
      </section>

      <section>
        <h2>Courses de plusieurs sources</h2>
        <p>
          Une course de plusieurs sources ne figure qu&apos;une fois dans la liste, avec les valeurs et les points de
          passage de la source officielle (swisstopo et CAS ou SuisseMobile) et les comptes rendus de Camptocamp. Les
          liens vers toutes les sources figurent sur sa page sous {quoted(fr.tour.sections.sources)}.
        </p>
        <More>
          <p>
            Gipfelfenster calcule à partir des itinéraires dessinés si deux entrées sont la même course : sur au moins{" "}
            {ON_PATHS.share * 100} % de leur longueur, les deux doivent être distantes de {ON_PATHS.km * 1000} m au
            plus. Si la course se termine ailleurs qu&apos;à son départ, les deux départs et les deux arrivées doivent
            en outre être distants de {number(MAX_ENDS_KM)} km au plus. Les courses sans itinéraire dessiné peuvent donc
            figurer deux fois.
          </p>
          <p>
            Pour les randonnées à ski et en raquettes, les deux entrées doivent mener au même sommet. Comme les traces
            dans la neige diffèrent davantage, il suffit que les itinéraires soient distants de {ON_SNOW.km * 1000} m au
            plus sur au moins {ON_SNOW.share * 100} % de leur longueur.
          </p>
          <p>
            Certains chemins balisés de randonnée en raquettes et de randonnée hivernale partagent de longs tronçons.
            Deux d&apos;entre eux ne comptent comme la même course que s&apos;ils concordent sur au moins{" "}
            {SAME_TRAIL_SHARE * 100} % de leur longueur.
          </p>
          <p>
            Si plusieurs courses mènent au même but, leurs pages renvoient les unes aux autres sous{" "}
            {quoted(fr.tour.sections.moreRoutes)}, même si elles partent d&apos;endroits différents ou viennent de
            sources différentes. Le but est le point de passage que nomme le titre, sinon le sommet, le col ou la cabane
            le plus haut. Elles sont numérotées par difficulté, la plus facile en premier, et à difficulté égale
            d&apos;ouest en est selon leur départ. Au plus {MAX_ON_MAP} d&apos;entre elles s&apos;affichent
            d&apos;abord, les mêmes que sur la carte ; les autres apparaissent avec « Tout afficher ». Pour les voies
            d&apos;escalade et les cascades de glace, les autres au même endroit figurent sous{" "}
            {quoted(fr.tour.sections.moreClimbs)}.
          </p>
          <p>
            Sous {quoted(fr.tour.sections.previousStages)}, la page d&apos;une course liste les courses de la même
            activité qui se terminent là où elle commence, et sous {quoted(fr.tour.sections.nextStages)} celles qui
            commencent là où elle se termine. Une course aller et retour peut aussi se terminer à son but, ou seulement
            en descendre ; une course qui se termine ailleurs ne compte que dans le sens décrit. Cela vaut à une cabane,
            à un sommet ou à un col sans arrêt dans un rayon de {number(STOP_THERE_M)} m et au but de la course, pas
            dans un village ou à une gare, car trop de courses y commencent. S&apos;y ajoutent toujours les étapes
            voisines d&apos;un itinéraire balisé. Les variantes de la course et les escalades n&apos;y figurent pas. La
            carte en montre au plus {MAX_ON_MAP} de chaque ; s&apos;il y en a plus, tu choisis lesquelles sous le
            tableau. C&apos;est à toi de décider si c&apos;est faisable en un jour.
          </p>
          <p>
            Les randonnées, randonnées hivernales, tours à vélo et à VTT balisés n&apos;ont un tel but que s&apos;ils ne
            sont pas une étape et que leur titre nomme un sommet, un col ou une cabane. Sinon, ce sont des variantes
            s&apos;ils partagent une grande partie du parcours, par exemple si l&apos;un part de la vallée et
            l&apos;autre de la station supérieure : l&apos;un doit suivre l&apos;autre sur au moins{" "}
            {VARIANT_SHARE.shorter * 100} % de sa longueur, et l&apos;autre l&apos;un sur au moins{" "}
            {VARIANT_SHARE.longer * 100} %. Le même itinéraire en sens inverse n&apos;en fait pas partie.
          </p>
        </More>
      </section>

      <section>
        <h2>Tableau des points de passage</h2>
        <p>
          Pour chaque point de passage, le tableau montre la météo du matin et de l&apos;après-midi et les conditions du
          jour, avec les valeurs qui comptent pour l&apos;activité. Les valeurs moyennes et mauvaises sont en couleur et
          en gras.
        </p>
        <More>
          <p>
            Les points de passage sont dans l&apos;ordre dans lequel tu fais la course : le long de l&apos;itinéraire,
            si la source l&apos;a dessiné. Sinon, l&apos;ordre est estimé : le chemin le plus court depuis le départ par
            tous les points de passage, jusqu&apos;à l&apos;autre extrémité si la course se termine ailleurs, et retour
            au départ pour une boucle. Un point de passage derrière une arête peut donc être au mauvais endroit.
          </p>
          <p>
            Les points de passage viennent des noms de la carte nationale de swisstopo, selon les mêmes règles pour
            toutes les sources :
          </p>
          <ul>
            <li>
              <strong>Départ et arrivée :</strong> le nom de swisstopo, s&apos;il s&apos;agit du même endroit : une
              cabane, un sommet ou un col dans un rayon de {END_KM * 1000} m, un arrêt ou une remontée mécanique dans un
              rayon de {END_STOP_KM * 1000} m. Si l&apos;endroit y a plusieurs noms, celui qu&apos;utilise la source
              vaut, sinon le nom officiel. Si swisstopo ne connaît pas l&apos;endroit, le nom de la source vaut. Si elle
              n&apos;en donne pas, c&apos;est le nom de la cabane, de l&apos;arrêt ou du lieu-dit à cet endroit.
            </li>
            <li>
              <strong>En chemin :</strong> sommets, cols, cabanes, auberges (dès {number(MIN_HUT_M)} m d&apos;altitude)
              et remontées mécaniques, à {ON_ROUTE_KM * 1000} m au plus de l&apos;itinéraire et à peu près à son
              altitude. Les cabanes au-delà de la frontière que swisstopo ne connaît pas viennent d&apos;OpenStreetMap,
              leur altitude du modèle altimétrique de swisstopo.
            </li>
            <li>
              <strong>Point culminant :</strong> si l&apos;itinéraire monte plus de {TOP_ABOVE_M} m au-dessus de tous
              les autres points de passage, si possible avec un lieu-dit dans un rayon de {LOCAL_NAME_KM * 1000} m.
            </li>
            <li>
              <strong>Lacunes :</strong> Si l&apos;itinéraire est à plus de {MAX_GAP_KM} km de tout point de passage, un
              arrêt ou un lieu-dit y est ajouté.
            </li>
          </ul>
          <p>
            Camptocamp nomme ses propres points de passage, y compris des sites d&apos;escalade, cascades, lacs, bisses
            et lieux-dits. Si swisstopo connaît le même sommet, col ou la même cabane, son nom et son altitude valent.
            Les buts des courses du CAS sont nommés de la même façon. Les courses sans itinéraire dessiné n&apos;ont que
            les points de passage de Camptocamp.
          </p>
          <p>
            Gipfelfenster calcule le point culminant des courses de La Suisse à pied, de La Suisse à vélo et de La
            Suisse à VTT à partir du profil altimétrique.
          </p>
          <p>
            Camptocamp ne compte parfois pas la montée depuis le départ que montre Gipfelfenster, mais depuis une
            cabane, une station supérieure ou la fin d&apos;une route. Si elle est inférieure de plus de 150 m et de
            plus de 20 % à la différence d&apos;altitude entre le départ et le point culminant, une remarque à côté de
            la valeur indique d&apos;où elle est probablement comptée. Gipfelfenster le déduit du point le plus bas de
            l&apos;itinéraire, des cabanes liées et des noms de lieux de swisstopo. La valeur indiquée reste inchangée,
            aussi pour les filtres et le tri.
          </p>
          <p>
            Pour les randonnées à ski et en raquettes de swisstopo et du CAS, seul le but est indiqué avec son altitude.
            Il se trouve là où l&apos;un des itinéraires qui y mènent passe par le lieu officiel de ce nom, sinon là où
            l&apos;altitude correspond. Le titre nomme souvent le départ et l&apos;arrivée, comme{" "}
            <span lang="de">«Von Schwarzsee nach Jaun»</span> : le lieu compte si l&apos;itinéraire y commence ou si son
            altitude correspond à la montée indiquée. Sinon, c&apos;est l&apos;extrémité de l&apos;itinéraire dessiné
            qui correspond le mieux au dénivelé indiqué. Si aucune ne correspond, le départ reste inconnu. Les altitudes
            le long de l&apos;itinéraire viennent du modèle altimétrique swissALTIRegio de swisstopo. La montée et la
            descente sont toujours celles indiquées.
          </p>
          <p>
            Pour {where(isOnSnow)}, le tableau montre aussi la neige fraîche et les hauteurs de neige mesurées, sans les
            évaluer (voir <a href="#gemessene-schneehoehe">Hauteur de neige mesurée et neige fraîche</a>).
          </p>
        </More>
      </section>

      <section>
        <h2>Météo</h2>
        <p>
          C&apos;est la météo de la journée qui est évaluée, de {hour(weather.from)} à {hour(weather.to)}, pour les
          courses en haute montagne dès {hour(ALPINE.weather.from)}, car elles commencent de nuit : le matin
          (jusqu&apos;à {hour(weather.split)}) et l&apos;après-midi, à chaque point de passage de la course. Les nuages
          seuls ne comptent pas.
        </p>
        <More>
          <p>
            Les prévisions viennent des modèles météorologiques ICON-CH1 et ICON-CH2 de MétéoSuisse, pour chaque point
            de la cellule la plus proche d&apos;altitude semblable, avec la température ramenée à l&apos;altitude du
            point. Elles ne connaissent pas les arêtes et couloirs isolés : sur place, il peut y avoir plus de vent, de
            froid ou de pluie.
          </p>
        </More>

        <h3 id="gewitter">Orage</h3>
        <p>
          Gipfelfenster reconnaît les orages au potentiel de foudre du modèle, le plus élevé dans un rayon de{" "}
          {LIGHTNING_RADIUS_KM} km du point. Pour {where((profile) => profile.weatherLimits.thunderstorm === "fair")},
          tu peux faire demi-tour avant un orage ; pour{" "}
          {where((profile) => profile.weatherLimits.thunderstorm === "poor")}, on ne quitte pas vite un câble, une paroi
          ou une arête.
        </p>
        <Scale
          value="Potentiel de foudre"
          rows={[
            ["0 J/kg", "Le modèle ne voit pas d'orage."],
            ["au-dessus de 0 J/kg", "Un orage est possible, au point ou à proximité."],
            [
              `dès ${number(THUNDERSTORM_LPI)} J/kg`,
              "Un orage est probable, avec foudre, grêle et rafales tempétueuses.",
            ],
          ]}
        />
        <Limits of="thunderstorm" />
        <More>
          <p>
            Le potentiel de foudre (en J/kg) mesure l&apos;énergie dont dispose un nuage d&apos;orage pour séparer les
            charges électriques : à partir du courant ascendant ainsi que de la glace, du grésil et de l&apos;eau dans
            le nuage. C&apos;est la valeur la plus élevée des environs qui compte, car le modèle place souvent les
            cellules orageuses quelques kilomètres à côté et qu&apos;un orage à proximité est déjà dangereux. Dès{" "}
            {number(THUNDERSTORM_LPI)} J/kg, un orage est probable et la météo est mauvaise pour toute activité qui
            évalue les orages. Pour {where((profile) => profile.weatherLimits.thunderstorm === null)}, les orages ne
            comptent pas : ils sont rares en hiver, et leurs précipitations comptent de toute façon.
          </p>
        </More>

        <h3 id="niederschlag">Précipitations</h3>
        <p>
          C&apos;est l&apos;heure la plus humide qui compte, pluie ou neige. Toute précipitation rend la météo au mieux
          moyenne ; pour {where((profile) => profile.weatherLimits.rainMmH?.poor === 0)}, elle la rend mauvaise : le
          rocher, la glace et les câbles mouillés sont glissants, et la neige recouvre prises et crevasses.
        </p>
        <Scale
          value="heure la plus humide"
          rows={[
            ["0,1 mm/h", "Quelques gouttes ou de la bruine ; en neige, quelques flocons."],
            ["0,5 mm/h", "Pluie faible : la veste est mouillée après une heure. En neige, la trace se remplit."],
            ["1 mm/h", "Pluie modérée : sans protection, on est trempé en une heure."],
            ["2 mm/h", "Forte pluie : les chemins deviennent des ruisseaux."],
            ["dès 5 mm/h", "Pluie torrentielle, le plus souvent lors d'une averse ou d'un orage."],
          ]}
        />
        <Limits of="precipitation" />
        <More>
          <p>Les précipitations comptent dès 0,1 mm en une heure, même pour une courte averse.</p>
        </More>

        <h3 id="boeen">Rafales</h3>
        <p>
          C&apos;est la rafale la plus forte qui compte. Sur un câble, le rocher et la glace, les rafales gênent plus
          vite qu&apos;à pied.
        </p>
        <Scale
          value="rafale la plus forte"
          rows={[
            ["20 à 30 km/h", "Nettement perceptible, la capuche claque."],
            ["30 à 40 km/h", "Désagréable sur les arêtes."],
            ["40 à 50 km/h", "Les rafales font perdre l'équilibre."],
            ["50 à 60 km/h", "Il est difficile de marcher, dangereux sur les arêtes."],
            ["plus de 60 km/h", "Les rafales peuvent te renverser."],
          ]}
        />
        <Limits of="gusts" />

        <h3 id="windchill">Refroidissement éolien</h3>
        <p>
          Le refroidissement éolien (windchill) indique le froid que ressent la peau dans le vent. C&apos;est la valeur
          la plus froide qui compte.
        </p>
        <Scale
          value="Refroidissement éolien"
          rows={[
            ["5 à 0 °C", "Les doigts s'engourdissent sur le rocher froid."],
            ["0 à −10 °C", "Froid : désagréable sans bonnet ni gants."],
            ["−10 à −20 °C", "Très froid : les pauses raccourcissent, risque de gelures en cas de longue exposition."],
            ["−20 à −28 °C", "Le visage et les doigts ont besoin de protection."],
            ["moins de −28 °C", "La peau non protégée peut geler en 10 à 30 minutes."],
          ]}
        />
        <Limits of="windChill" />
        <More>
          <p>
            Gipfelfenster calcule l&apos;indice de refroidissement éolien qu&apos;utilisent aussi MétéoSuisse et le
            service météorologique canadien, à partir de la température et du vent à 10 m de hauteur. Les indications
            sur les gelures viennent du service météorologique canadien.
          </p>
        </More>

        <h3 id="waerme">Chaleur</h3>
        <p>
          C&apos;est l&apos;heure la plus chaude qui compte, sauf pour les courses en haute montagne : il y fait
          rarement aussi chaud.
        </p>
        <Scale
          value="heure la plus chaude"
          rows={[
            ["dès 26 °C", "Pénible à la montée, il faut beaucoup d'eau."],
            [
              "dès 30 °C",
              "Journée tropicale selon MétéoSuisse : risque d'épuisement dû à la chaleur lors de longues montées.",
            ],
            ["dès 35 °C", "Risque de coup de chaleur."],
          ]}
        />
        <Limits of="heat" />

        <h3 id="nebel">Brouillard</h3>
        <p>
          Une visibilité inférieure à 1 km sans précipitations compte comme brouillard. Il gêne là où il faut trouver
          son chemin, pas sur le rocher ni sur une cascade de glace.
        </p>
        <Limits of="fog" />
      </section>

      <section>
        <h2>Conditions</h2>
        <p>
          Selon l&apos;activité comptent la neige, le terrain mouillé, le froid des jours précédents et le danger
          d&apos;avalanches.
        </p>

        <h3 id="schneehoehe">Hauteur de neige</h3>
        <p>
          C&apos;est la hauteur de neige prévue le matin ({hour(weather.from)}) à chaque point de la course qui compte.
          Pour {where((profile) => profile.snow?.kind === "need")}, il faut de la neige : l&apos;endroit le moins
          enneigé compte, au bas de la course au pire comme moyen. Pour{" "}
          {where((profile) => profile.snow?.kind === "hazard")}, la neige est un obstacle : l&apos;endroit le plus
          enneigé compte.
        </p>
        <Scale
          value="Hauteur de neige"
          rows={[
            ["1 à 5 cm", "Chemins et rocher sont saupoudrés, prises et marches recouvertes."],
            ["10 cm", "Le chemin est enneigé, l'herbe raide devient traître."],
            ["15 à 25 cm", "Pénible à pied ; tout juste assez en raquettes, caillouteux à ski."],
            ["25 à 50 cm", "Bien à ski, des pierres dépassent aux endroits soufflés."],
            ["dès 50 cm", "Assez de neige à ski, le plus souvent aussi aux endroits soufflés."],
          ]}
        />
        <Limits of="snow" />
        <More>
          <p>
            L&apos;endroit le moins enneigé est souvent un sommet soufflé. Jusqu&apos;à {CARRY_M} m au-dessus du point
            de passage le plus bas, trop peu de neige rend les conditions au pire moyennes, jamais mauvaises : on y
            porte souvent les skis ou les raquettes un moment, jusqu&apos;à la neige. Plus haut, elle compte pleinement,
            aussi à une station supérieure. Si aucun départ n&apos;est connu, elle compte pleinement partout. Pour{" "}
            {where((profile) => profile.snow === null)}, la hauteur de neige n&apos;est pas évaluée : les glaciers et
            les névés ont toujours de la neige, et les cascades de glace ont besoin de froid, pas de neige.
          </p>
          <p>
            Pour {where((profile) => profile.snow?.kind === "shown")}, le tableau montre la hauteur de neige, mais ne
            l&apos;évalue pas : les chemins sont damés, et les prévisions ne disent rien de leur état.
          </p>
        </More>

        <h3 id="nasser-untergrund">Terrain mouillé</h3>
        <p>
          Ce qui compte, c&apos;est la pluie tombée avant {hour(weather.from)} : celle des dernières 24 heures et la
          moitié de celle des 24 heures précédentes, à l&apos;endroit le plus arrosé. La neige ne compte que pour la
          hauteur de neige.
        </p>
        <Scale
          value="Pluie avant"
          rows={[
            ["1 mm", "Une averse : le rocher est humide par endroits, sec après quelques heures de soleil."],
            [
              "3 à 5 mm",
              "Quelques heures de pluie : chemins boueux, racines et dalles glissantes, fissures mouillées.",
            ],
            ["10 à 15 mm", "Un jour de pluie : l'herbe raide est glissante, les fissures suintent un jour ou plus."],
            ["dès 25 mm", "Pluie torrentielle : les chemins sont détrempés, les ruisseaux hauts."],
          ]}
        />
        <Limits of="wetGround" />
        <More>
          <p>
            La valeur est calculée à partir des prévisions de MétéoSuisse, à chaque départ, col, sommet, cabane et site
            d&apos;escalade de la course. La vitesse à laquelle le rocher, les chemins et les racines sèchent dépend du
            soleil, du vent et de l&apos;exposition. Gipfelfenster ne les connaît pas, les limites sont donc prudentes.
          </p>
          <p>
            Gipfelfenster reprend la pluie des jours précédents de son calcul antérieur, car MétéoSuisse ne conserve les
            prévisions que 24 heures. Si elle manque, par exemple pour un nouveau point de passage, une remarque sous le
            tableau indique que le terrain mouillé n&apos;est pas évalué, ou seulement d&apos;après les dernières 24
            heures.
          </p>
        </More>

        <h3 id="kaelteperiode">Période de froid</h3>
        <p>
          Une cascade de glace a besoin de froid : la glace se forme en une semaine de gel environ et tient aussi
          longtemps que lui ; un redoux la rend pourrie. Ce sont les jours de glace consécutifs avant la course qui
          comptent, à chaque cascade et site d&apos;escalade de la course. Un jour de glace correspond à 24 heures
          pendant lesquelles il a fait moins de 0 °C chaque heure.
        </p>
        <Scale
          value="Jours de glace consécutifs"
          rows={[
            ["0 à 1", "Il vient de dégeler : la glace est pourrie ou absente."],
            ["2 à 3", "La glace est mince ou se reforme seulement."],
            ["4 à 6", "La glace se développe."],
            [`${MAX_ICE_DAYS}`, "Une semaine de gel : la glace s'est formée."],
          ]}
        />
        <Limits of="coldSpell" />
        <More>
          <p>
            Les jours de glace sont comptés à rebours depuis {hour(ICE.weather.from)} le jour de la course,{" "}
            {MAX_ICE_DAYS} au plus, selon les prévisions de MétéoSuisse pour l&apos;altitude de la cascade. Seuls les
            cascades et les sites d&apos;escalade comptent, car c&apos;est là que se trouve la glace ; il fait souvent
            plus froid au sommet et plus chaud au départ. Si une course n&apos;a ni cascade ni site d&apos;escalade
            comme point de passage, par exemple un couloir de glace vers un sommet, la période de froid n&apos;est pas
            évaluée.
          </p>
          <p>
            Ici aussi, les jours précédents viennent du calcul antérieur. S&apos;il ne remonte pas encore assez loin, le
            tableau affiche « ≥ » devant le nombre, et en dessous de {ICE.coldSpell.goodFromDays} jours, une remarque
            sous le tableau indique que la période de froid n&apos;est pas évaluée.
          </p>
          <p>
            La valeur est approximative : Gipfelfenster ne connaît ni le soleil, ni la quantité d&apos;eau, ni le froid
            dans la gorge.
          </p>
        </More>

        <h3 id="lawinengefahr">Danger d&apos;avalanches</h3>
        <p>
          Pour aujourd&apos;hui et demain, c&apos;est le degré de danger du bulletin d&apos;avalanches du SLF qui
          compte, tel que le SLF l&apos;indique pour toute la région, à chaque point de la course et jamais plus bas. Si
          la course se situe dans plusieurs régions, le degré le plus élevé compte. Il n&apos;y a pas de bulletin pour
          les jours suivants.
        </p>
        <p>
          Pour {where(ratesOnlyAvalanche)}, seul le danger d&apos;avalanches compte pour les conditions. Sans bulletin
          pour le jour ou l&apos;endroit, elles ne sont pas évaluées, et le filtre {quoted(fr.filters.conditions)} ne
          masque pas ces courses. Cela ne veut pas dire que le danger d&apos;avalanches est faible.
        </p>
        <p>
          Pour {where(ratesNothing)}, les conditions ne sont jamais évaluées : selon SchweizMobil, elles traversent un
          terrain à l&apos;abri des avalanches et sont fermées en cas de danger. Sa page sur SchweizMobil indique si une
          piste est ouverte et damée. À la place d&apos;une évaluation figure la hauteur de neige prévue au point de
          passage qui en a le moins, sans neige artificielle.
        </p>
        <Scale
          value="Degré de danger"
          rows={[
            ["1 faible", "Avalanches le plus souvent seulement sur des pentes très raides."],
            ["2 limité", "La plupart des courses sont possibles ; prudence sur les pentes raides des zones centrales."],
            [
              "3 marqué",
              "C'est là que se produisent le plus d'accidents d'avalanche mortels ; il faut de l'expérience et un choix prudent des pentes.",
            ],
            ["4 fort, 5 très fort", "Éviter le terrain avalancheux."],
          ]}
        />
        <Limits of="avalanche" />
        <p className="mt-2">
          Bon ne veut pas dire sûr : beaucoup d&apos;accidents d&apos;avalanche se produisent aussi au degré 2. Tu peux
          évaluer les pentes le long de ton itinéraire avec{" "}
          <ExternalLink href="https://www.whiterisk.ch" messages={fr}>
            White Risk
          </ExternalLink>{" "}
          du SLF et{" "}
          <ExternalLink href="https://www.skitourenguru.ch" messages={fr}>
            Skitourenguru
          </ExternalLink>
          .
        </p>
        <More>
          <p>
            Le SLF publie le bulletin à 17:00 pour le lendemain, avec une prévision pour le surlendemain, et
            l&apos;actualise à 8:00.
          </p>
          <ul>
            <li>
              <strong>Région :</strong> Chaque point de la course en Suisse se situe dans l&apos;une des 149 régions
              d&apos;alerte du SLF. Pour les points à l&apos;étranger, le SLF n&apos;indique pas de degré ; le danger
              n&apos;y compte pas.
            </li>
            <li>
              <strong>Zone centrale :</strong> Le bulletin nomme les altitudes et les expositions où le danger est le
              plus grand. Gipfelfenster ne vérifie pas si la course y passe : la plupart des courses n&apos;ont pas
              d&apos;itinéraire exact. Les zones centrales figurent dans le bulletin, dont le lien se trouve aux points
              de passage.
            </li>
            <li>
              <strong>Prévision pour le surlendemain :</strong> Elle ne distingue que les avalanches sèches et
              mouillées, sans altitudes ni expositions. Son degré compte.
            </li>
            <li>
              <strong>Matin et après-midi :</strong> Si le bulletin indique deux degrés au printemps, le plus élevé
              compte.
            </li>
            <li>
              <strong>Pourquoi le degré {avalanche.poorFrom} est mauvais :</strong> Avec un danger marqué, ta sécurité
              dépend du choix des pentes, et Gipfelfenster ne connaît pas la raideur des pentes. L&apos;évaluation ne
              remplace pas une appréciation avec le bulletin complet, la carte et sur place.
            </li>
          </ul>
        </More>

        <h3 id="gemessene-schneehoehe">Hauteur de neige mesurée et neige fraîche</h3>
        <p>
          Pour {where(isOnSnow)}, le tableau renvoie sous les points de passage aux stations de mesure du SLF et de
          MétéoSuisse à proximité. Tu y trouves la hauteur de neige mesurée. Le tableau montre aussi la neige fraîche
          des dernières 24 heures. Ni l&apos;une ni l&apos;autre n&apos;est évaluée ; elles te permettent de vérifier
          les prévisions.
        </p>
        <More>
          <p>
            Chaque point de passage indique la station la plus proche qui se trouve à {MAX_KM} km au plus à vol
            d&apos;oiseau et à {MAX_ELEVATION_M} m au plus au-dessus ou au-dessous. Si une station convient à plusieurs
            points de passage, elle figure au plus proche. Les mesures de plus de {MAX_AGE_DAYS} jours ne comptent pas.
            La page liée de la station indique quand la mesure a été faite.
          </p>
          <p>
            Les stations automatiques mesurent en continu, les observatrices et observateurs des stations manuelles une
            fois le matin ; MétéoSuisse publie ces valeurs un à deux jours plus tard. La mesure vaut pour un endroit
            plat et abrité près de la station, pas pour le jour que tu cherches. La neige fraîche augmente le danger
            d&apos;avalanches.
          </p>
        </More>

        <h3 id="tourenberichte">Comptes rendus</h3>
        <p>
          Sous {quoted(fr.tour.sections.reports)} figurent les {MAX_REPORTS} derniers comptes rendus sur
          l&apos;itinéraire sur Camptocamp, même s&apos;ils datent de plusieurs années ; si l&apos;itinéraire en a
          davantage, {quoted(fr.tour.reports.showAll)} les montre. Rien de tout cela n&apos;est évalué.
        </p>
        <More>
          <p>
            Pour chacun, tu vois la date, la difficulté indiquée, convertie dans l&apos;échelle de la course, et, si
            elle existe, l&apos;appréciation des conditions. Elle vaut pour le jour du compte rendu, pas pour
            aujourd&apos;hui. Sous {quoted(fr.filters.advanced)}, tu peux n&apos;afficher que les courses avec un compte
            rendu des {REPORT_DAYS} derniers jours.
          </p>
        </More>
      </section>

      <section>
        <h2 id="sperrungen">Fermetures</h2>
        <p>
          Pour {where((profile) => profile.closuresOn.length > 0)}, Gipfelfenster montre les fermetures que l&apos;OFROU
          (Office fédéral des routes) et les cantons signalent sur les chemins de randonnée et les itinéraires vélo et
          VTT : avec une barrière comme symbole à côté du titre, avec le texte de l&apos;avis sur la page de la course
          et en traitillé sur la carte. Elles ne comptent pas dans l&apos;évaluation. Les courses fermées sur leur tracé
          sans déviation signalée n&apos;apparaissent que si tu les affiches (filtres avancés). Les avis peuvent être
          incomplets ; c&apos;est la signalisation sur place qui vaut.
        </p>
        <More>
          <ul>
            <li>
              <strong>Quelles courses :</strong> Une fermeture concerne une course si l&apos;itinéraire de celle-ci suit
              le tronçon fermé sur au moins {number(MIN_SHARED_KM * 1000)} m, à {number(NEAR_KM * 1000)} m au plus de
              distance ; si le tronçon est plus court, sur sa plus grande partie. Si l&apos;itinéraire ne fait que le
              croiser, il ne compte pas. S&apos;il n&apos;y a pas d&apos;itinéraire, Gipfelfenster ne vérifie que les
              points de passage. Les fermetures sur les itinéraires VTT ne comptent que pour les tours à VTT, celles sur
              les itinéraires vélo, y compris les cols fermés, que pour les tours à vélo et à VTT.
            </li>
            <li>
              <strong>Quels jours :</strong> Si l&apos;avis indique un premier et un dernier jour, il n&apos;apparaît
              que pendant cette période, sinon toujours, par exemple avec « jusqu&apos;à nouvel ordre ». Seul le texte
              de l&apos;avis dit si un tronçon n&apos;est fermé que les jours ouvrables.
            </li>
            <li>
              <strong>Déviation :</strong> {quoted(fr.closures.withDetour)} apparaît si l&apos;avis en contient une. La
              carte liée de swisstopo montre où elle passe.
            </li>
          </ul>
        </More>
      </section>

      <section>
        <h2 id="schiessen">Tirs militaires</h2>
        <p>
          Si une course traverse la zone de danger d&apos;une place de tir de l&apos;Armée suisse, sa page indique
          s&apos;il y a des tirs le jour choisi, avec les heures et l&apos;avis de tir. Les jours de tir, un réticule
          figure à côté du titre, et la zone est en rouge sur la carte. Cela non plus ne compte pas dans
          l&apos;évaluation et ne masque aucune course : l&apos;avis de tir indique quand et où tu peux passer, par
          exemple pendant les pauses.
        </p>
        <More>
          <ul>
            <li>
              <strong>Quelles courses :</strong> toutes celles dont l&apos;itinéraire traverse une zone de danger, même
              brièvement, ou qui y ont un point de passage. S&apos;il n&apos;y a pas d&apos;itinéraire, seuls les points
              de passage comptent.
            </li>
            <li>
              <strong>Quels jours :</strong> L&apos;armée publie les avis de tir pour les 10 prochains jours environ.
            </li>
          </ul>
        </More>
      </section>

      <section>
        <h2 id="wildruhezonen">Zones de tranquillité et districts francs</h2>
        <p>
          Pour {where(isOnSnow)}, la page de la course montre quelles zones de tranquillité pour la faune sauvage et
          quels districts francs fédéraux l&apos;itinéraire traverse, avec la règle et la période de protection dans les
          termes de la source. Pendant la période de protection, ils sont en orange sur la carte. Ils ne comptent pas
          dans l&apos;évaluation et ne masquent aucune course. Gipfelfenster ne dit pas si tu peux traverser une zone :
          les chemins indiqués figurent sur la carte fédérale liée, et les routes déneigées et chemins de randonnée
          hivernale manquent dans les données.
        </p>
        <More>
          <ul>
            <li>
              <strong>Quelles zones :</strong> toutes celles que l&apos;itinéraire traverse, même brièvement, ou dans
              lesquelles se trouve un point de passage. S&apos;il n&apos;y a pas d&apos;itinéraire, seuls les points de
              passage comptent.
            </li>
            <li>
              <strong>Quels jours :</strong> Hors de la période de protection, il n&apos;y a qu&apos;une ligne. Si la
              source décrit la période avec des mots, par exemple <span lang="de">«16.12. bis Ende Skisaison»</span>{" "}
              (jusqu&apos;à la fin de la saison de ski), la zone apparaît toujours.
            </li>
            <li>
              <strong>Quels cantons :</strong> Les zones de tranquillité des cantons {MISSING_CANTONS.join(", ")} ne
              sont pas comprises, car des données manquent ou ne peuvent pas être transmises. Une course peut donc y
              traverser une zone sans que sa page l&apos;indique.
            </li>
          </ul>
        </More>
      </section>
    </>
  );
}
