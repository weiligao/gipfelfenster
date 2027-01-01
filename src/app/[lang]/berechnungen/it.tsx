import { ExternalLink } from "@/app/components/ExternalLink";
import { isOnSnow, ratesNothing, ratesOnlyAvalanche } from "@/lib/activities";
import { CARRY_M } from "@/lib/conditions/rating";
import { it } from "@/lib/i18n/it";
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

// The page in Italian. Same content as the other languages' files here; keep them in step.

const quoted = (name: string) => `«${name}»`;

const { number, where, Limits, Scale, More } = calculationParts(it, {
  activities: {
    skitouring: "le gite scialpinistiche",
    snowshoeing: "le escursioni con le racchette",
    winter_hiking: "le escursioni invernali",
    cross_country_skiing: "le piste di sci di fondo",
    hiking: "le escursioni",
    via_ferrata: "le vie ferrate",
    mountaineering: "le gite di alta montagna",
    rock_climbing: "le vie di arrampicata",
    ice_climbing: "le cascate di ghiaccio",
    cycling: "i tour in bicicletta",
    mountain_biking: "i tour in mountain bike",
  },
  more: "Maggiori informazioni",
  table: {
    limits: "Limiti",
    activity: "Attività",
    fair: "medio",
    poor: "cattivo",
    noLimit: "nessun limite",
    notRated: (activities) => `Non valutato per ${activities}.`,
    meaning: "Che cosa significano i valori",
    onTour: "Durante la gita",
  },
  moreThan: (value) => `più di ${value}`,
  from: (value) => `da ${value}`,
  under: (value) => `meno di ${value}`,
  andColder: (value) => `${value} e più freddo`,
  anyPrecipitation: "da 0.1 mm/h",
  possibleThunderstorm: "sopra 0 J/kg",
  fog: "visibilità sotto 1 km",
  iceDays: (from, to) => `da ${from} a ${to} giorni di ghiaccio`,
  fewerIceDays: (value) => `meno di ${value} giorni di ghiaccio`,
  level: (value) => `grado ${value}`,
  fromLevel: (value) => `dal grado ${value}`,
});

export const title = "I calcoli di Gipfelfenster";
export const description =
  "Come Gipfelfenster calcola il tempo di viaggio con i mezzi pubblici e valuta meteo, neve e pericolo di valanghe di ogni gita: che cosa significano i valori, limiti e fonti.";
export const updated = "Stato: dicembre 2026";

export function Content() {
  const { travel, weather, avalanche } = SKI;
  return (
    <>
      <section>
        <h2>In breve</h2>
        <p>
          Per ogni gita e ogni giorno Gipfelfenster valuta il meteo e le condizioni: buono, medio o cattivo. Confronta i
          valori delle previsioni e del bollettino delle valanghe con limiti che dipendono dall&apos;attività e sono
          indicati più sotto. Puoi filtrare in base a queste valutazioni.
        </p>
        <ul>
          <li>
            <strong>Buono:</strong> Nessun valore è medio o cattivo. Per una persona esperta i valori non fanno
            prevedere difficoltà.
          </li>
          <li>
            <strong>Medio:</strong> Almeno un valore è medio, nessuno è cattivo. I valori non sono ideali, ma di regola
            una persona esperta può ancora fare bene la gita.
          </li>
          <li>
            <strong>Cattivo:</strong> Almeno un valore è cattivo.
          </li>
        </ul>
        <p>
          Conta il valore peggiore di tutti i punti di passaggio, la mattina e il pomeriggio. La fonte e lo stato dei
          valori sono indicati sotto la tabella della gita.
        </p>
        <p>
          Il simbolo sulla carta mostra la peggiore delle due valutazioni o, se una manca, l&apos;altra. Scegliendo una
          gita le vedi entrambe.
        </p>
        <p>
          I limiti sono regole empiriche basate sulle indicazioni di servizi meteorologici, dell&apos;SLF e di fonti
          specializzate negli sport di montagna. Non sono verificati scientificamente e non vanno bene per ogni gita,
          ogni persona e ogni giorno.
        </p>
        <p>
          <strong>Buono non significa sicuro.</strong> La valutazione non considera né il terreno, la ripidezza dei
          pendii e la difficoltà del percorso, né la tua esperienza e le condizioni sul posto. Le previsioni possono
          essere sbagliate. La valutazione non sostituisce la tua pianificazione né il tuo giudizio sul posto: decidi tu
          se e come fare una gita.
        </p>
      </section>

      <section>
        <h2>Quali gite vedi</h2>
        <p>
          Senza altre scelte vedi le gite che soddisfano entrambi i punti; le altre le trovi sotto{" "}
          {quoted(it.filters.advanced)}:
        </p>
        <ul>
          <li>
            <strong>Fermata:</strong> La partenza e l&apos;arrivo hanno una fermata a non più di {MAX_STOP_WALK_MIN}{" "}
            minuti a piedi, o a non più di {number(MAX_STOP_DISTANCE_M / 1000)} km in linea d&apos;aria. Oltre i{" "}
            {number(STOP_THERE_M)} m in linea d&apos;aria deve allora essere al massimo {number(MAX_STOP_CLIMB_M)} m più
            in alto o più in basso; il tragitto a piedi non deve superare {MAX_NEAREST_STOP_WALK_MIN} minuti. Conta la
            fermata più vicina, a meno che un&apos;altra sia più rapida a piedi di oltre {MIN_WALK_SAVED_MIN} minuti.
            Questo tempo di cammino serve solo per la scelta, con {number(PACE.km)} km, {PACE.upM} m di salita o{" "}
            {PACE.downM} m di discesa all&apos;ora. Il giorno non ha importanza.
          </li>
          <li>
            <strong>Collegamento:</strong> In questo giorno c&apos;è un collegamento di andata e ritorno.
          </li>
        </ul>
        <p>
          Con {quoted(it.tour.ends.descent)} la fonte descrive un&apos;altra discesa, ma non la disegna: l&apos;arrivo
          non è conosciuto. È valutato solo il giorno scelto, anche se secondo la fonte una gita ne dura diversi.
        </p>
        <p>
          Se a una gita manca un valore, la vedi solo senza il filtro corrispondente. Eccezione:{" "}
          {where(ratesOnlyAvalanche)} senza <a href="#lawinengefahr">bollettino delle valanghe</a> e, per il filtro{" "}
          {quoted(it.filters.conditions)}, {where(ratesNothing)}.
        </p>
      </section>

      <section>
        <h2 id="reisezeit">Tempo di viaggio</h2>
        <p>
          Il tempo di viaggio è la somma dell&apos;andata più breve e del ritorno più breve con i mezzi pubblici dalla
          fermata scelta, o da {ORIGINS[0].name} se non ne scegli nessuna, secondo l&apos;orario e senza ritardi:
        </p>
        <ul>
          <li>
            <strong>Andata:</strong> il collegamento più breve fino alla fermata alla partenza, con arrivo al più tardi
            alle {clockTime(travel.arriveBy)}.
          </li>
          <li>
            <strong>Ritorno:</strong> il collegamento più breve dalla fermata all&apos;arrivo, con partenza tra le{" "}
            {clockTime(travel.leaveFrom)} e {travel.leaveByAfterSunset} minuti dopo il tramonto sul posto.
          </li>
          <li>
            <strong>Fermata:</strong> scelta come sopra. Se in questo giorno non ha un collegamento adatto, conta la
            successiva entro {number(MAX_NEXT_STOP_DISTANCE_M / 1000)} km in linea d&apos;aria.
          </li>
          <li>
            <strong>Tragitto a piedi:</strong> non è compreso. Se la fermata dista più di {number(STOP_THERE_M)} m a
            piedi, la pagina della gita indica distanza, salita e discesa del percorso più rapido, calcolate sulle
            strade e sui sentieri di swissTLM3D (swisstopo), d&apos;estate come d&apos;inverno. I percorsi su ghiacciaio
            e le chiusure vi mancano. Senza un percorso conosciuto vale la linea d&apos;aria.
          </li>
          <li>
            <strong>Alba e tramonto:</strong> alla partenza e all&apos;arrivo, calcolati con le formule della{" "}
            <ExternalLink href={SUN_SOURCE.url}>NOAA</ExternalLink> per un orizzonte piatto, con una precisione di circa
            un minuto. Dietro le montagne il sole arriva più tardi e se ne va prima.
          </li>
        </ul>
        <p>
          Se una gita porta in un altro luogo, vale la direzione in cui sono elencati i suoi punti di passaggio. Non
          c&apos;è un tempo di viaggio se la partenza o l&apos;arrivo non è conosciuto o non ha una fermata nelle
          vicinanze, o se la fermata manca nei dati dell&apos;orario, per lo più con seggiovie e autobus stagionali.
          Gipfelfenster non stima quanto dura la gita: decidi tu se il tempo nel mezzo basta. I tempi e la distanza
          della fonte sono indicati invariati sulla pagina della gita; la distanza anche nella lista e nei filtri. Le
          valutazioni non usano né gli uni né l&apos;altra.
        </p>
        <p>
          Per {where((profile) => profile.withBike === true)} contano solo i collegamenti che trasportano biciclette,
          secondo le indicazioni dell&apos;orario. Senza indicazione contano i treni, e gli autopostali se c&apos;è
          posto; per gli altri autobus, i tram, le funivie e i battelli, la pagina del tour dice che non è indicato. Per
          le linee InterCity, l&apos;indicazione di una prenotazione segue la regola delle FFS per la data; altrimenti
          segue l&apos;orario, che non distingue i giorni.
        </p>
        <p>
          <strong>{it.surface.heading}:</strong> per i percorsi escursionistici, ciclistici e di mountain bike
          dell&apos;USTRA, Gipfelfenster calcola dalla sua rete di sentieri quanti chilometri si trovano su quale fondo.
          I tragitti in battello, autobus o impianto di risalita non contano. I singletrail sono indicati solo per i
          tour in mountain bike e non contano come fondo naturale.
        </p>
        <More>
          <p>Se più collegamenti sono ugualmente brevi, conta l&apos;ultimo.</p>
          <p>
            Ogni notte Gipfelfenster calcola i collegamenti da {HUBS.length} grandi stazioni. Se parti da un&apos;altra
            fermata, compone il viaggio in due parti: dalla tua fermata a una delle {HUBS_PER_STOP} di queste stazioni
            che raggiungi più in fretta e, dopo un cambio, fino alla gita. Per il ritorno vale l&apos;inverso. Il tempo
            di viaggio può quindi essere più lungo che con il collegamento più rapido, ma mai più breve. I link
            all&apos;orario delle FFS mostrano i collegamenti effettivi.
          </p>
        </More>
      </section>

      <section>
        <h2>Difficoltà</h2>
        <p>
          La difficoltà viene dalla fonte della gita. Le gite scialpinistiche, le escursioni con le racchette da neve e
          le escursioni (da T1 a T6) usano le scale del CAS, i tour in mountain bike la scala Singletrail (da S0 a S5).
          Gipfelfenster converte le altre scale. Le gite più difficili possono superare il grado convertito:
        </p>
        <ul>
          <li>
            <strong>La Svizzera a piedi:</strong> facile = T1, medio = T2. I percorsi senza barriere sono sempre T1,
            perché la loro difficoltà è pensata per le sedie a rotelle. Puoi filtrare in base a questa nei filtri
            avanzati.
          </li>
          <li>
            <strong>La Svizzera in mountain bike:</strong> facile = S0, medio = S1, difficile = S2.
          </li>
          <li>
            <strong>Percorsi con le racchette segnalati:</strong> facile = WT1, medio = WT2, difficile = WT3.
          </li>
          <li>
            <strong>Camptocamp, gite con le racchette:</strong> da R1 a R5 = da WT1 a WT5.
          </li>
          <li>
            <strong>Camptocamp, tour in mountain bike:</strong> da V1 a V5 = da S0 a S4.
          </li>
        </ul>
        <p>
          Le piste di sci di fondo hanno il livello di SchweizMobil: facile fino a 8 km e 100 m di salita, medio fino a
          16 km e 200 m, altrimenti difficile. Non dice nulla sulla tecnica e non è il colore dei cartelli.
        </p>
        <p>
          Anche i tour in bicicletta hanno il livello di condizione fisica di SchweizMobil, secondo lunghezza e salita.
          Per la tecnica non ce n&apos;è uno.
        </p>
        <p>Se la fonte non indica una difficoltà:</p>
        <ul>
          <li>
            <strong>Sentieri escursionistici invernali segnalati:</strong> Per questi non c&apos;è un filtro.
          </li>
          <li>
            <strong>Vie ferrate (da K1 a K6):</strong> Vale la difficoltà di OpenStreetMap, senza «+» e «-». Se una via
            ferrata ha più parti, di solito conta la più difficile.
          </li>
        </ul>
        <More>
          <p>
            Per la scala mountain bike di Camptocamp non esiste una conversione ufficiale. Gipfelfenster si basa sulle
            descrizioni delle due scale. V5 comprende S4 e S5; Gipfelfenster prende S4. Camptocamp valuta il percorso
            nel suo insieme; brevi passaggi possono essere più difficili.
          </p>
          <p>
            La conversione per La Svizzera a piedi e La Svizzera in mountain bike segue il manuale di SvizzeraMobile{" "}
            <span lang="de">«Schwierigkeitsgrade Langsamverkehr»</span> (2020). Per La Svizzera a piedi, «medio»
            comprende T2 e T3; Gipfelfenster prende T2. I percorsi difficili de La Svizzera in mountain bike possono
            avere eccezionalmente passaggi con S3.
          </p>
          <p>
            Per i percorsi con le racchette segnalati il manuale non indica gradi del CAS. Gipfelfenster si basa sulle
            sue descrizioni: facile non è ripido e di regola non è pericoloso, medio è moderatamente ripido e in parte
            esposto, difficile è spesso ripido ed esposto. WT1 e WT2 sono ugualmente ripidi, ma secondo il CAS solo WT1
            è senza pericolo di valanghe. «Facile» non dice nulla in proposito, perciò un percorso del genere può essere
            anche WT2.
          </p>
          <p>
            Neanche per la scala delle racchette di Camptocamp esiste una conversione ufficiale. Secondo le descrizioni,
            R2 arriva a circa 20° e non è segnalato, R3 è più ripido, R4 parte da 30° e R5 da circa 35°. Per R2, le gite
            del CAS alle stesse cime sono WT2 circa tanto spesso quanto WT3.
          </p>
        </More>
      </section>

      <section>
        <h2>Gite da più fonti</h2>
        <p>
          Una gita da più fonti figura una sola volta nella lista, con i valori e i punti di passaggio della fonte
          ufficiale (swisstopo e CAS o SvizzeraMobile) e i resoconti di Camptocamp. I link a tutte le fonti si trovano
          sulla sua pagina sotto {quoted(it.tour.sections.sources)}.
        </p>
        <More>
          <p>
            Gipfelfenster calcola dai percorsi disegnati se due voci sono la stessa gita: per almeno il{" "}
            {ON_PATHS.share * 100}% della loro lunghezza, i due devono distare al massimo {ON_PATHS.km * 1000} m. Se la
            gita finisce in un luogo diverso dalla partenza, anche le due partenze e i due arrivi devono distare al
            massimo {number(MAX_ENDS_KM)} km. Le gite senza percorso disegnato possono quindi comparire due volte.
          </p>
          <p>
            Per le gite scialpinistiche e con le racchette, entrambe le voci devono portare alla stessa vetta. Poiché le
            tracce nella neve differiscono di più, lì basta che i percorsi distino al massimo {ON_SNOW.km * 1000} m per
            almeno il {ON_SNOW.share * 100}% della loro lunghezza.
          </p>
          <p>
            Alcuni percorsi segnalati con le racchette e sentieri invernali condividono lunghi tratti. Due di essi
            contano come la stessa gita solo se coincidono per almeno il {SAME_TRAIL_SHARE * 100}% della loro lunghezza.
          </p>
          <p>
            Se più gite portano alla stessa meta, le loro pagine rimandano l&apos;una all&apos;altra sotto{" "}
            {quoted(it.tour.sections.moreRoutes)}, anche se partono da luoghi diversi o vengono da fonti diverse. La
            meta è il punto di passaggio nominato nel titolo, altrimenti la vetta, il passo o la capanna più in alto.
            Sono numerate per difficoltà, la più facile per prima, e a pari difficoltà da ovest a est secondo la
            partenza. All&apos;inizio ne sono mostrate al massimo {MAX_ON_MAP}, le stesse della carta; le altre
            compaiono con «Mostra tutto». Per le vie di arrampicata e le cascate di ghiaccio, le altre nello stesso
            luogo si trovano sotto {quoted(it.tour.sections.moreClimbs)}.
          </p>
          <p>
            Sotto {quoted(it.tour.sections.previousStages)} la pagina di una gita elenca le gite della stessa attività
            che finiscono dove la gita comincia, e sotto {quoted(it.tour.sections.nextStages)} quelle che cominciano
            dove finisce. Una gita di andata e ritorno può anche finire alla sua meta, o da lì solo scendere; una gita
            che finisce altrove conta solo nella direzione descritta. Questo vale a una capanna, a una vetta o a un
            passo senza fermata entro {number(STOP_THERE_M)} m e alla meta della gita, non in un paese o a una stazione,
            perché vi cominciano troppe gite. Si aggiungono sempre le tappe vicine di un percorso segnalato. Le varianti
            della gita e le arrampicate non ci sono. La carta ne mostra al massimo {MAX_ON_MAP} per tipo; se sono di
            più, scegli quali sotto la tabella. Decidi tu se è fattibile in un giorno.
          </p>
          <p>
            Le escursioni, le escursioni invernali e i tour in bicicletta e in mountain bike segnalati hanno una meta di
            questo tipo solo se non sono una tappa e se il loro titolo nomina una vetta, un passo o una capanna.
            Altrimenti sono varianti se condividono gran parte del percorso, per esempio se uno parte a valle e
            l&apos;altro dalla stazione a monte: l&apos;uno deve seguire l&apos;altro per almeno il{" "}
            {VARIANT_SHARE.shorter * 100}% della sua lunghezza, e l&apos;altro l&apos;uno per almeno il{" "}
            {VARIANT_SHARE.longer * 100}%. Lo stesso percorso in direzione opposta non ne fa parte.
          </p>
        </More>
      </section>

      <section>
        <h2>Tabella dei punti di passaggio</h2>
        <p>
          Per ogni punto di passaggio la tabella mostra il meteo della mattina e del pomeriggio e le condizioni del
          giorno, con i valori che contano per l&apos;attività. I valori medi e cattivi sono colorati e in grassetto.
        </p>
        <More>
          <p>
            I punti di passaggio sono nell&apos;ordine in cui fai la gita: lungo il percorso, se la fonte lo ha
            disegnato. Altrimenti l&apos;ordine è stimato: la via più breve dalla partenza per tutti i punti di
            passaggio, fino all&apos;altra estremità se la gita finisce altrove, e di nuovo alla partenza per un giro ad
            anello. Un punto di passaggio dietro una cresta può quindi essere nel posto sbagliato.
          </p>
          <p>
            I punti di passaggio vengono dai nomi della carta nazionale di swisstopo, con le stesse regole per tutte le
            fonti:
          </p>
          <ul>
            <li>
              <strong>Partenza e arrivo:</strong> il nome di swisstopo, se è lo stesso luogo: una capanna, una vetta o
              un passo entro {END_KM * 1000} m, una fermata o un impianto di risalita entro {END_STOP_KM * 1000} m. Se
              lì il luogo ha più nomi, vale quello usato dalla fonte, altrimenti quello ufficiale. Se swisstopo non
              conosce il luogo, vale il nome della fonte. Se questa non ne indica nessuno, vale il nome della capanna,
              della fermata o della località in quel punto.
            </li>
            <li>
              <strong>Lungo il percorso:</strong> vette, passi, capanne, locande (da {number(MIN_HUT_M)} m di
              altitudine) e impianti di risalita, al massimo {ON_ROUTE_KM * 1000} m a lato del percorso e a circa la sua
              altitudine. Le capanne oltre confine che swisstopo non conosce vengono da OpenStreetMap, le loro
              altitudini dal modello altimetrico di swisstopo.
            </li>
            <li>
              <strong>Punto più alto:</strong> se il percorso sale più di {TOP_ABOVE_M} m sopra tutti gli altri punti di
              passaggio, se possibile con un nome locale entro {LOCAL_NAME_KM * 1000} m.
            </li>
            <li>
              <strong>Lacune:</strong> Se il percorso dista più di {MAX_GAP_KM} km da ogni punto di passaggio, vi è
              aggiunta una fermata o un nome locale.
            </li>
          </ul>
          <p>
            Camptocamp nomina punti di passaggio propri, tra cui zone di arrampicata, cascate, laghi, bisse (canali
            d&apos;irrigazione) e nomi locali. Se swisstopo conosce la stessa vetta, lo stesso passo o la stessa
            capanna, valgono il suo nome e la sua altitudine. Anche le mete delle gite del CAS sono nominate così. Le
            gite senza percorso disegnato hanno solo i punti di passaggio di Camptocamp.
          </p>
          <p>
            Gipfelfenster calcola il punto più alto delle gite di La Svizzera a piedi, La Svizzera in bici e La Svizzera
            in mountain bike dal profilo altimetrico.
          </p>
          <p>
            A volte Camptocamp non conta la salita dalla partenza che mostra Gipfelfenster, ma da una capanna, una
            stazione a monte o la fine di una strada. Se è inferiore di oltre 150 m e di oltre il 20% al dislivello tra
            la partenza e il punto più alto, una nota accanto al valore dice da dove è probabilmente contata.
            Gipfelfenster lo deduce dal punto più basso del percorso, dalle capanne collegate e dai nomi di luogo di
            swisstopo. Il valore indicato resta invariato, anche per i filtri e l&apos;ordinamento.
          </p>
          <p>
            Per le gite scialpinistiche e con le racchette di swisstopo e del CAS è indicata solo la meta con la sua
            altitudine. Si trova dove uno dei percorsi che vi portano passa dal luogo ufficiale con questo nome,
            altrimenti dove l&apos;altitudine corrisponde. Il titolo nomina spesso la partenza e l&apos;arrivo, come{" "}
            <span lang="de">«Von Schwarzsee nach Jaun»</span>: il luogo conta se il percorso comincia lì o se la sua
            altitudine corrisponde alla salita indicata. Altrimenti è l&apos;estremità del percorso disegnato che
            corrisponde meglio al dislivello indicato. Se nessuna corrisponde, la partenza resta sconosciuta. Le
            altitudini lungo il percorso vengono dal modello altimetrico swissALTIRegio di swisstopo. Salita e discesa
            sono sempre quelle indicate.
          </p>
          <p>
            Per {where(isOnSnow)} la tabella mostra anche la neve fresca e le altezze della neve misurate, senza
            valutarle (vedi <a href="#gemessene-schneehoehe">Altezza della neve misurata e neve fresca</a>).
          </p>
        </More>
      </section>

      <section>
        <h2>Meteo</h2>
        <p>
          È valutato il meteo durante il giorno, dalle {hour(weather.from)} alle {hour(weather.to)}, per le gite di alta
          montagna dalle {hour(ALPINE.weather.from)}, perché cominciano di notte: la mattina (fino alle{" "}
          {hour(weather.split)}) e il pomeriggio, a ogni punto di passaggio della gita. Le sole nuvole non contano.
        </p>
        <More>
          <p>
            Le previsioni vengono dai modelli meteorologici ICON-CH1 e ICON-CH2 di MeteoSvizzera, per ogni punto dalla
            cella più vicina di altitudine simile, con la temperatura riportata all&apos;altitudine del punto. Non
            conoscono le singole creste e i canaloni: sul posto può esserci più vento, più freddo o più pioggia.
          </p>
        </More>

        <h3 id="gewitter">Temporale</h3>
        <p>
          Gipfelfenster riconosce i temporali dal potenziale di fulmini del modello, il più alto entro{" "}
          {LIGHTNING_RADIUS_KM} km dal punto. Per {where((profile) => profile.weatherLimits.thunderstorm === "fair")}{" "}
          puoi tornare indietro prima di un temporale; per{" "}
          {where((profile) => profile.weatherLimits.thunderstorm === "poor")} non si va via in fretta da un cavo
          metallico, da una parete o da una cresta.
        </p>
        <Scale
          value="Potenziale di fulmini"
          rows={[
            ["0 J/kg", "Il modello non vede temporali."],
            ["sopra 0 J/kg", "Un temporale è possibile, nel punto o nelle vicinanze."],
            [
              `da ${number(THUNDERSTORM_LPI)} J/kg`,
              "Un temporale è probabile, con fulmini, grandine e raffiche tempestose.",
            ],
          ]}
        />
        <Limits of="thunderstorm" />
        <More>
          <p>
            Il potenziale di fulmini (in J/kg) misura quanta energia ha una nube temporalesca per separare le cariche
            elettriche: dalla corrente ascensionale e da ghiaccio, neve pallottolare e acqua nella nube. Conta il valore
            più alto nei dintorni, perché il modello colloca spesso le celle temporalesche a qualche chilometro di
            distanza e perché già un temporale vicino è pericoloso. Da {number(THUNDERSTORM_LPI)} J/kg un temporale è
            probabile e il meteo è cattivo per ogni attività che valuta i temporali. Per{" "}
            {where((profile) => profile.weatherLimits.thunderstorm === null)} i temporali non contano: in inverno sono
            rari, e le loro precipitazioni contano comunque.
          </p>
        </More>

        <h3 id="niederschlag">Precipitazioni</h3>
        <p>
          Conta l&apos;ora più bagnata, pioggia o neve. Qualsiasi precipitazione rende il meteo al massimo medio; per{" "}
          {where((profile) => profile.weatherLimits.rainMmH?.poor === 0)} lo rende cattivo: roccia, ghiaccio e cavi
          metallici bagnati sono scivolosi, e la neve copre appigli e crepacci.
        </p>
        <Scale
          value="ora più bagnata"
          rows={[
            ["0.1 mm/h", "Poche gocce o pioviggine; come neve, pochi fiocchi."],
            ["0.5 mm/h", "Pioggia debole: dopo un'ora la giacca è bagnata. Come neve riempie la traccia."],
            ["1 mm/h", "Pioggia moderata: senza protezione sei fradicio in un'ora."],
            ["2 mm/h", "Pioggia forte: i sentieri diventano ruscelli."],
            ["da 5 mm/h", "Pioggia torrenziale, per lo più in un rovescio o temporale."],
          ]}
        />
        <Limits of="precipitation" />
        <More>
          <p>Le precipitazioni contano da 0.1 mm in un&apos;ora, anche un breve rovescio.</p>
        </More>

        <h3 id="boeen">Raffiche</h3>
        <p>
          Conta la raffica più forte. Su un cavo metallico, sulla roccia e sul ghiaccio le raffiche danno fastidio prima
          che a piedi.
        </p>
        <Scale
          value="raffica più forte"
          rows={[
            ["da 20 a 30 km/h", "Ben percepibile, il cappuccio sbatte."],
            ["da 30 a 40 km/h", "Sgradevole sulle creste."],
            ["da 40 a 50 km/h", "Le raffiche fanno perdere l'equilibrio."],
            ["da 50 a 60 km/h", "Camminare è faticoso, pericoloso sulle creste."],
            ["oltre 60 km/h", "Le raffiche possono farti cadere."],
          ]}
        />
        <Limits of="gusts" />

        <h3 id="windchill">Windchill</h3>
        <p>Il windchill indica quanto freddo si sente sulla pelle nel vento. Conta il valore più freddo.</p>
        <Scale
          value="Windchill"
          rows={[
            ["da 5 a 0 °C", "Sulla roccia fredda le dita si intorpidiscono."],
            ["da 0 a −10 °C", "Freddo: sgradevole senza berretto e guanti."],
            [
              "da −10 a −20 °C",
              "Molto freddo: le pause si accorciano, rischio di congelamenti se resti fuori a lungo.",
            ],
            ["da −20 a −28 °C", "Viso e dita hanno bisogno di protezione."],
            ["sotto −28 °C", "La pelle non protetta può congelare in 10–30 minuti."],
          ]}
        />
        <Limits of="windChill" />
        <More>
          <p>
            Gipfelfenster calcola l&apos;indice windchill usato anche da MeteoSvizzera e dal servizio meteorologico
            canadese, dalla temperatura e dal vento a 10 m di altezza. Le indicazioni sui congelamenti vengono dal
            servizio meteorologico canadese.
          </p>
        </More>

        <h3 id="waerme">Caldo</h3>
        <p>Conta l&apos;ora più calda, tranne che per le gite di alta montagna: lassù raramente fa così caldo.</p>
        <Scale
          value="ora più calda"
          rows={[
            ["da 26 °C", "Faticoso in salita, serve molta acqua."],
            [
              "da 30 °C",
              "Un giorno tropicale secondo MeteoSvizzera: nelle lunghe salite c'è il rischio di spossatezza da calore.",
            ],
            ["da 35 °C", "C'è il rischio di un colpo di calore."],
          ]}
        />
        <Limits of="heat" />

        <h3 id="nebel">Nebbia</h3>
        <p>
          Una visibilità sotto 1 km senza precipitazioni conta come nebbia. Disturba dove bisogna trovare la via, non
          sulla roccia o su una cascata di ghiaccio.
        </p>
        <Limits of="fog" />
      </section>

      <section>
        <h2>Condizioni</h2>
        <p>
          A seconda dell&apos;attività contano la neve, il terreno bagnato, il freddo dei giorni precedenti e il
          pericolo di valanghe.
        </p>

        <h3 id="schneehoehe">Altezza della neve</h3>
        <p>
          Conta l&apos;altezza della neve prevista la mattina ({hour(weather.from)}) a ogni punto della gita. Per{" "}
          {where((profile) => profile.snow?.kind === "need")} serve la neve: conta il punto con meno neve, in basso
          nella gita al peggio come medio. Per {where((profile) => profile.snow?.kind === "hazard")} la neve è un
          ostacolo: conta il punto con più neve.
        </p>
        <Scale
          value="Altezza della neve"
          rows={[
            ["da 1 a 5 cm", "Sentieri e roccia sono spolverati, appigli e gradini coperti."],
            ["10 cm", "Il sentiero è innevato, l'erba ripida diventa insidiosa."],
            ["da 15 a 25 cm", "Faticoso a piedi; appena sufficiente con le racchette, sassoso con gli sci."],
            ["da 25 a 50 cm", "Va bene con gli sci, nei punti spazzati dal vento spuntano sassi."],
            ["da 50 cm", "Neve sufficiente per gli sci, per lo più anche nei punti spazzati dal vento."],
          ]}
        />
        <Limits of="snow" />
        <More>
          <p>
            Il punto con meno neve è spesso una vetta spazzata dal vento. Fino a {CARRY_M} m sopra il punto di passaggio
            più basso, troppo poca neve rende le condizioni al peggio medie, mai cattive: lì spesso si portano gli sci o
            le racchette per un tratto, fino alla neve. Più in alto conta pienamente, anche a una stazione a monte. Se
            non è conosciuta la partenza, conta pienamente ovunque. Per {where((profile) => profile.snow === null)}{" "}
            l&apos;altezza della neve non è valutata: ghiacciai e nevai hanno sempre neve, e le cascate di ghiaccio
            hanno bisogno di freddo, non di neve.
          </p>
          <p>
            Per {where((profile) => profile.snow?.kind === "shown")} la tabella mostra l&apos;altezza della neve, ma non
            la valuta: i sentieri sono battuti, e le previsioni non dicono nulla sul loro stato.
          </p>
        </More>

        <h3 id="nasser-untergrund">Terreno bagnato</h3>
        <p>
          Conta quanto è piovuto prima delle {hour(weather.from)}: la pioggia delle ultime 24 ore e metà di quella delle
          24 ore precedenti, nel punto più piovoso. La neve conta solo per l&apos;altezza della neve.
        </p>
        <Scale
          value="Pioggia prima"
          rows={[
            ["1 mm", "Un rovescio: la roccia è umida a tratti, asciutta dopo qualche ora di sole."],
            ["da 3 a 5 mm", "Qualche ora di pioggia: sentieri fangosi, radici e placche scivolose, fessure bagnate."],
            [
              "da 10 a 15 mm",
              "Un giorno di pioggia: l'erba ripida è scivolosa, le fessure gocciolano per un giorno o più.",
            ],
            ["da 25 mm", "Pioggia torrenziale: i sentieri sono inzuppati, i ruscelli alti."],
          ]}
        />
        <Limits of="wetGround" />
        <More>
          <p>
            Il valore è calcolato dalle previsioni di MeteoSvizzera, a ogni partenza, passo, vetta, capanna e zona di
            arrampicata della gita. La velocità con cui roccia, sentieri e radici asciugano dipende da sole, vento ed
            esposizione. Gipfelfenster non li conosce, perciò i limiti sono prudenti.
          </p>
          <p>
            Gipfelfenster prende la pioggia dei giorni precedenti dal suo calcolo anteriore, perché MeteoSvizzera
            conserva le previsioni solo per 24 ore. Se manca, per esempio per un nuovo punto di passaggio, una nota
            sotto la tabella dice che il terreno bagnato non è valutato, o solo in base alle ultime 24 ore.
          </p>
        </More>

        <h3 id="kaelteperiode">Periodo di freddo</h3>
        <p>
          Una cascata di ghiaccio ha bisogno di freddo: il ghiaccio si forma in circa una settimana di gelo e dura
          quanto il gelo; il disgelo lo rende marcio. Contano i giorni di ghiaccio consecutivi prima della gita, a ogni
          cascata e zona di arrampicata della gita. Un giorno di ghiaccio sono 24 ore in cui la temperatura è rimasta
          ogni ora sotto 0 °C.
        </p>
        <Scale
          value="Giorni di ghiaccio consecutivi"
          rows={[
            ["da 0 a 1", "Ha appena sgelato: il ghiaccio è marcio o manca."],
            ["da 2 a 3", "Il ghiaccio è sottile o si sta solo riprendendo."],
            ["da 4 a 6", "Il ghiaccio cresce."],
            [`${MAX_ICE_DAYS}`, "Una settimana di gelo: il ghiaccio è cresciuto."],
          ]}
        />
        <Limits of="coldSpell" />
        <More>
          <p>
            I giorni di ghiaccio sono contati a ritroso dalle {hour(ICE.weather.from)} del giorno della gita, al massimo{" "}
            {MAX_ICE_DAYS}, secondo le previsioni di MeteoSvizzera per l&apos;altitudine della cascata. Contano solo
            cascate e zone di arrampicata, perché lì si trova il ghiaccio; in vetta fa spesso più freddo e alla partenza
            più caldo. Se una gita non ha né una cascata né una zona di arrampicata come punto di passaggio, per esempio
            un canalone di ghiaccio verso una vetta, il periodo di freddo non è valutato.
          </p>
          <p>
            Anche qui i giorni precedenti vengono dal calcolo anteriore. Se non risale ancora abbastanza indietro, la
            tabella mostra «≥» davanti al numero, e sotto {ICE.coldSpell.goodFromDays} giorni una nota sotto la tabella
            dice che il periodo di freddo non è valutato.
          </p>
          <p>
            Il valore è approssimativo: Gipfelfenster non conosce il sole, la quantità d&apos;acqua e il freddo nella
            gola.
          </p>
        </More>

        <h3 id="lawinengefahr">Pericolo di valanghe</h3>
        <p>
          Per oggi e domani conta il grado di pericolo del bollettino delle valanghe dell&apos;SLF, così come l&apos;SLF
          lo indica per tutta la regione, a ogni punto della gita e mai più basso. Se la gita si trova in più regioni,
          conta il grado più alto. Per i giorni successivi non c&apos;è un bollettino.
        </p>
        <p>
          Per {where(ratesOnlyAvalanche)} conta solo il pericolo di valanghe per le condizioni. Senza bollettino per il
          giorno o il luogo non sono valutate, e il filtro {quoted(it.filters.conditions)} non nasconde queste gite. Ciò
          non significa che il pericolo di valanghe sia debole.
        </p>
        <p>
          Per {where(ratesNothing)} le condizioni non sono mai valutate: secondo SchweizMobil attraversano terreno
          sicuro dalle valanghe e sono chiuse in caso di pericolo. Se una pista è aperta e battuta lo dice la sua pagina
          su SchweizMobil. Al posto di una valutazione c&apos;è l&apos;altezza della neve prevista nel punto che ne ha
          di meno, senza neve artificiale.
        </p>
        <Scale
          value="Grado di pericolo"
          rows={[
            ["1 debole", "Valanghe per lo più solo su pendii molto ripidi."],
            ["2 moderato", "La maggior parte delle gite è possibile; prudenza sui pendii ripidi nelle zone centrali."],
            [
              "3 marcato",
              "Qui avviene la maggior parte degli incidenti mortali da valanga; servono esperienza e una scelta prudente dei pendii.",
            ],
            ["4 forte, 5 molto forte", "Evitare il terreno da valanghe."],
          ]}
        />
        <Limits of="avalanche" />
        <p className="mt-2">
          Buono non significa sicuro: molti incidenti da valanga avvengono anche con il grado 2. Puoi valutare i pendii
          lungo il tuo percorso con{" "}
          <ExternalLink href="https://www.whiterisk.ch" messages={it}>
            White Risk
          </ExternalLink>{" "}
          dell&apos;SLF e{" "}
          <ExternalLink href="https://www.skitourenguru.ch" messages={it}>
            Skitourenguru
          </ExternalLink>
          .
        </p>
        <More>
          <p>
            L&apos;SLF pubblica il bollettino alle 17:00 per il giorno seguente, con una previsione per il giorno dopo
            ancora, e lo aggiorna alle 8:00.
          </p>
          <ul>
            <li>
              <strong>Regione:</strong> Ogni punto della gita in Svizzera si trova in una delle 149 regioni di allerta
              dell&apos;SLF. Per i punti all&apos;estero l&apos;SLF non indica un grado; lì il pericolo non conta.
            </li>
            <li>
              <strong>Zona centrale:</strong> Il bollettino nomina le altitudini e le esposizioni in cui il pericolo è
              maggiore. Gipfelfenster non verifica se la gita vi passa: la maggior parte delle gite non ha un percorso
              esatto. Le zone centrali sono indicate nel bollettino, il cui link si trova presso i punti di passaggio.
            </li>
            <li>
              <strong>Previsione per dopodomani:</strong> Distingue solo valanghe asciutte e bagnate, senza altitudini
              ed esposizioni. Il suo grado conta.
            </li>
            <li>
              <strong>Mattina e pomeriggio:</strong> Se in primavera il bollettino indica due gradi, conta il più alto.
            </li>
            <li>
              <strong>Perché il grado {avalanche.poorFrom} è cattivo:</strong> Con pericolo marcato la tua sicurezza
              dipende dalla scelta dei pendii, e Gipfelfenster non sa quanto sono ripidi. La valutazione non sostituisce
              un giudizio con il bollettino completo, la carta e sul posto.
            </li>
          </ul>
        </More>

        <h3 id="gemessene-schneehoehe">Altezza della neve misurata e neve fresca</h3>
        <p>
          Per {where(isOnSnow)} la tabella rimanda, sotto i punti di passaggio, alle stazioni di misura dell&apos;SLF e
          di MeteoSvizzera nelle vicinanze. Lì trovi l&apos;altezza della neve misurata. La tabella mostra anche la neve
          fresca delle ultime 24 ore. Nessuna delle due è valutata; ti servono per verificare le previsioni.
        </p>
        <More>
          <p>
            Ogni punto di passaggio indica la stazione più vicina che si trova al massimo a {MAX_KM} km in linea
            d&apos;aria e al massimo {MAX_ELEVATION_M} m più in alto o più in basso. Se una stazione corrisponde a più
            punti di passaggio, figura presso il più vicino. Le misure più vecchie di {MAX_AGE_DAYS} giorni non contano.
            La pagina collegata della stazione dice quando è stata fatta la misura.
          </p>
          <p>
            Le stazioni automatiche misurano di continuo, le osservatrici e gli osservatori delle stazioni manuali una
            volta la mattina; MeteoSvizzera pubblica questi valori da uno a due giorni dopo. La misura vale per un luogo
            piano e riparato presso la stazione, non per il giorno che cerchi. La neve fresca aumenta il pericolo di
            valanghe.
          </p>
        </More>

        <h3 id="tourenberichte">Resoconti</h3>
        <p>
          Sotto {quoted(it.tour.sections.reports)} si trovano gli ultimi {MAX_REPORTS} resoconti sul percorso su
          Camptocamp, anche se sono vecchi di anni; se il percorso ne ha di più, {quoted(it.tour.reports.showAll)} li
          mostra. Nulla di tutto ciò è valutato.
        </p>
        <More>
          <p>
            Per ciascuno vedi la data, la difficoltà indicata, convertita nella scala della gita, e, se c&apos;è, la
            valutazione delle condizioni. Vale per il giorno del resoconto, non per oggi. Sotto{" "}
            {quoted(it.filters.advanced)} puoi mostrare solo le gite con un resoconto degli ultimi {REPORT_DAYS} giorni.
          </p>
        </More>
      </section>

      <section>
        <h2 id="sperrungen">Chiusure</h2>
        <p>
          Per {where((profile) => profile.closuresOn.length > 0)} Gipfelfenster mostra le chiusure che l&apos;USTRA
          (Ufficio federale delle strade) e i cantoni segnalano sui sentieri escursionistici e sui percorsi per
          bicicletta e mountain bike: con una barriera come simbolo accanto al titolo, con il testo dell&apos;avviso
          sulla pagina della gita e con una linea tratteggiata sulla carta. Non contano per la valutazione. Le gite
          chiuse lungo il loro percorso senza deviazione segnalata compaiono solo se le mostri (filtri avanzati). Gli
          avvisi possono essere incompleti; vale la segnaletica sul posto.
        </p>
        <More>
          <ul>
            <li>
              <strong>Quali gite:</strong> Una chiusura riguarda una gita se il percorso della gita segue il tratto
              chiuso per almeno {number(MIN_SHARED_KM * 1000)} m, al massimo {number(NEAR_KM * 1000)} m a lato; se il
              tratto è più breve, per la maggior parte. Se il percorso lo incrocia soltanto, non conta. Se manca il
              percorso, Gipfelfenster verifica solo i punti di passaggio. Le chiusure sui percorsi per mountain bike
              contano solo per i tour in mountain bike, quelle sui percorsi ciclistici, passi chiusi compresi, per i
              tour in bicicletta e in mountain bike.
            </li>
            <li>
              <strong>Quali giorni:</strong> Se l&apos;avviso indica un primo e un ultimo giorno, compare solo in questo
              periodo, altrimenti sempre, per esempio con «fino a nuovo avviso». Se un tratto è chiuso solo nei giorni
              feriali lo dice solo il testo dell&apos;avviso.
            </li>
            <li>
              <strong>Deviazione:</strong> {quoted(it.closures.withDetour)} compare se l&apos;avviso ne contiene una. La
              carta collegata di swisstopo mostra dove passa.
            </li>
          </ul>
        </More>
      </section>

      <section>
        <h2 id="schiessen">Tiri militari</h2>
        <p>
          Se una gita attraversa la zona di pericolo di una piazza di tiro dell&apos;Esercito svizzero, la sua pagina
          mostra se nel giorno scelto ci sono tiri, con gli orari e l&apos;avviso di tiro. Nei giorni di tiro c&apos;è
          un mirino accanto al titolo, e la zona è in rosso sulla carta. Anche questo non conta per la valutazione e non
          nasconde nessuna gita: quando e dove puoi passare, per esempio durante le pause, è scritto nell&apos;avviso di
          tiro.
        </p>
        <More>
          <ul>
            <li>
              <strong>Quali gite:</strong> tutte quelle il cui percorso attraversa una zona di pericolo, anche per poco,
              o che vi hanno un punto di passaggio. Se manca il percorso, contano solo i punti di passaggio.
            </li>
            <li>
              <strong>Quali giorni:</strong> L&apos;esercito pubblica gli avvisi di tiro per circa i prossimi 10 giorni.
            </li>
          </ul>
        </More>
      </section>

      <section>
        <h2 id="wildruhezonen">Zone di tranquillità e bandite di caccia</h2>
        <p>
          Per {where(isOnSnow)} la pagina della gita mostra quali zone di tranquillità per la fauna selvatica e quali
          bandite federali di caccia attraversa il percorso, con la regola e il periodo di protezione nelle parole della
          fonte. Durante il periodo di protezione sono in arancione sulla carta. Non contano per la valutazione e non
          nascondono nessuna gita. Gipfelfenster non dice se puoi attraversare una zona: i sentieri segnati si trovano
          sulla carta federale collegata, e nei dati mancano le strade sgomberate e i sentieri invernali.
        </p>
        <More>
          <ul>
            <li>
              <strong>Quali zone:</strong> tutte quelle che il percorso attraversa, anche per poco, o in cui si trova un
              punto di passaggio. Se manca il percorso, contano solo i punti di passaggio.
            </li>
            <li>
              <strong>Quali giorni:</strong> Fuori dal periodo di protezione c&apos;è solo una riga. Se la fonte
              descrive il periodo a parole, per esempio <span lang="de">«16.12. bis Ende Skisaison»</span> (fino alla
              fine della stagione sciistica), la zona compare sempre.
            </li>
            <li>
              <strong>Quali cantoni:</strong> Le zone di tranquillità dei cantoni {MISSING_CANTONS.join(", ")} non sono
              incluse, perché mancano dati o non possono essere trasmessi. Una gita può quindi attraversare lì una zona
              senza che la sua pagina lo dica.
            </li>
          </ul>
        </More>
      </section>
    </>
  );
}
