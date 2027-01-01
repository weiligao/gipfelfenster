import type { TourTypeTexts } from "./texts";

export const it: TourTypeTexts = {
  title: "{name} in Svizzera con i mezzi pubblici",
  search: "Cerca gite per domani",
  gradesTitle: "Gite per difficoltà",
  countTitle: "Numero di gite",
  total: "Gipfelfenster conosce {tours} di questo tipo.",
  tours: "{count} gite",
  tour: "{count} gita",
  ungraded: "Senza indicazione",
  checksTitle: "Che cosa vedi per ogni gita",
  checksIntro: "I valori sono quelli del giorno scelto. Ogni punto porta alla sua spiegazione:",
  checks: {
    travel: "Tempo di viaggio con i mezzi pubblici",
    thunderstorm: "Temporali",
    precipitation: "Precipitazioni",
    gusts: "Raffiche",
    windChill: "Windchill",
    heat: "Caldo",
    fog: "Nebbia",
    snowDepth: "Altezza della neve",
    wetGround: "Terreno bagnato",
    coldSpell: "Periodo di freddo",
    avalanche: "Pericolo di valanghe",
    closures: "Chiusure",
    firing: "Tiri militari",
    wildlife: "Zone di tranquillità e bandite di caccia",
  },
  types: {
    skitouring: {
      intro:
        "Gite scialpinistiche dal portale del CAS e da Camptocamp, con viaggio con i mezzi pubblici, neve, meteo e pericolo di valanghe.",
      more: "Una gita scialpinistica richiede abbastanza neve, anche più in basso. Per questo vedi l'altezza della neve a ogni punto del percorso e, accanto, il grado di pericolo del bollettino delle valanghe dell'SLF. Puoi restringere la lista per difficoltà, salita e tempo di viaggio dalla tua fermata.",
    },
    snowshoeing: {
      intro:
        "Gite con le racchette del CAS e di Camptocamp e sentieri segnalati, con viaggio con i mezzi pubblici, neve e pericolo di valanghe.",
      more: "La scelta va dal breve percorso circolare segnalato alla vetta impegnativa. Se una gita attraversa una zona di tranquillità o una bandita di caccia, la sua pagina lo indica con le regole in vigore.",
    },
    winter_hiking: {
      intro:
        "Sentieri escursionistici invernali segnalati in tutta la Svizzera, con lunghezza, tempo di cammino, viaggio, meteo e pericolo di valanghe.",
      more: "I sentieri invernali sono preparati e non hanno una scala di difficoltà. Sceglili in base a lunghezza, salita e tempo di viaggio. Se un sentiero è aperto lo indica il gestore: Gipfelfenster mostra solo le chiusure segnalate.",
    },
    cross_country_skiing: {
      intro:
        "Le piste di sci di fondo segnalate di SvizzeraMobile, con stile, lunghezza, viaggio con i mezzi pubblici, meteo e altezza della neve.",
      more: "Puoi filtrare per stile classico o skating e per lunghezza. La difficoltà descrive la condizione fisica necessaria, non la tecnica. Lo stato della pista si trova sul sito del gestore, collegato per molte piste.",
    },
    hiking: {
      intro: "Escursioni da T1 a T6, con viaggio con i mezzi pubblici, meteo, neve e chiusure per i prossimi giorni.",
      more: "Le gite provengono da La Svizzera a piedi e da Camptocamp. Molte iniziano a una fermata e finiscono a un'altra: il tempo di viaggio conta l'andata fino alla partenza e il ritorno dall'arrivo. I percorsi senza barriere hanno un filtro proprio.",
    },
    via_ferrata: {
      intro:
        "Vie ferrate da K1 a K6, con viaggio con i mezzi pubblici e previsioni di temporali, pioggia e vento per i prossimi giorni.",
      more: "Su una via ferrata non puoi allontanarti in fretta da un temporale, e la roccia bagnata è scivolosa. Per questo i limiti per temporali, pioggia e raffiche sono più severi che per le escursioni. Le vie ferrate provengono da Camptocamp e dalle carte di swisstopo.",
    },
    mountaineering: {
      intro:
        "Gite di alta montagna su ghiacciaio, nevaio e roccia, con viaggio con i mezzi pubblici, meteo in quota e pericolo di valanghe.",
      more: "Queste gite iniziano spesso di notte. Per questo qui il meteo conta già dalle 4 e non solo dalle 8. Le gite provengono da Camptocamp. Molte passano da una capanna, e la pagina della gita porta alla tappa precedente o successiva.",
    },
    rock_climbing: {
      intro:
        "Vie di arrampicata in tutta la Svizzera, con viaggio con i mezzi pubblici e previsioni di pioggia, vento e freddo.",
      more: "Per arrampicare la roccia deve essere asciutta. Per questo conta anche la pioggia dei due giorni precedenti. La difficoltà è indicata nella scala francese. Le vie provengono da Camptocamp, e per ognuna vedi anche le altre vie nello stesso luogo.",
    },
    ice_climbing: {
      intro:
        "Cascate di ghiaccio, con viaggio con i mezzi pubblici, pericolo di valanghe e numero di giorni di gelo continuo prima della gita.",
      more: "Una cascata di ghiaccio richiede più giorni di gelo, e il disgelo rende fragile il ghiaccio. Per questo Gipfelfenster conta da quanti giorni gela senza interruzione alla cascata. La difficoltà è indicata nella scala WI. Le vie provengono da Camptocamp.",
    },
    cycling: {
      intro:
        "I percorsi segnalati de La Svizzera in bici in tappe di un giorno, con collegamenti che trasportano le bici, meteo e chiusure.",
      more: "Per ogni tour vedi lunghezza, salita e fondo. Per il viaggio contano solo i collegamenti che trasportano una bici, con un avviso se può essere necessaria una prenotazione. Sono segnalati anche i passi chiusi in inverno.",
    },
    mountain_biking: {
      intro:
        "I percorsi segnalati de La Svizzera in mountain bike, con scala dei singletrail, meteo e collegamenti che trasportano le bici.",
      more: "Per ogni tour vedi lunghezza, salita, discesa e la quota di singletrail. Dopo molta pioggia i sentieri sono scivolosi e si rovinano sotto le ruote. Per questo conta anche la pioggia dei due giorni precedenti. I sentieri chiusi sono segnalati.",
    },
  },
};
