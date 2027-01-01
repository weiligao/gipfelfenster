import type { TourTypeTexts } from "./texts";

export const fr: TourTypeTexts = {
  title: "{name} en Suisse en transports publics",
  search: "Chercher des courses pour demain",
  gradesTitle: "Courses par difficulté",
  countTitle: "Nombre de courses",
  total: "Gipfelfenster connaît {tours} de ce type.",
  tours: "{count} courses",
  tour: "{count} course",
  ungraded: "Sans indication",
  checksTitle: "Ce que tu vois pour chaque course",
  checksIntro: "Les valeurs sont celles du jour choisi. Chaque point mène à son explication :",
  checks: {
    travel: "Temps de trajet en transports publics",
    thunderstorm: "Orages",
    precipitation: "Précipitations",
    gusts: "Rafales",
    windChill: "Refroidissement éolien",
    heat: "Chaleur",
    fog: "Brouillard",
    snowDepth: "Hauteur de neige",
    wetGround: "Terrain mouillé",
    coldSpell: "Période de froid",
    avalanche: "Danger d'avalanches",
    closures: "Fermetures",
    firing: "Tirs militaires",
    wildlife: "Zones de tranquillité et districts francs",
  },
  types: {
    skitouring: {
      intro:
        "Randonnées à ski du portail des courses du CAS et de Camptocamp, avec trajet en transports publics, neige, météo et danger d'avalanches.",
      more: "Une randonnée à ski demande assez de neige, aussi plus bas. C'est pourquoi tu vois la hauteur de neige à chaque point de passage et, à côté, le degré de danger du bulletin d'avalanches du SLF. La liste se limite par difficulté, montée et temps de trajet depuis ton arrêt.",
    },
    snowshoeing: {
      intro:
        "Randonnées en raquettes du CAS, de Camptocamp et sentiers balisés, avec trajet en transports publics, neige et danger d'avalanches.",
      more: "Le choix va de la courte boucle balisée au sommet exigeant. Si une course traverse une zone de tranquillité ou un district franc, sa page l'indique avec les règles en vigueur.",
    },
    winter_hiking: {
      intro:
        "Chemins de randonnée hivernale balisés dans toute la Suisse, avec longueur, temps de marche, trajet, météo et danger d'avalanches.",
      more: "Les chemins de randonnée hivernale sont préparés et n'ont pas d'échelle de difficulté. Choisis-les d'après la longueur, la montée et le temps de trajet. L'exploitant indique si un chemin est ouvert : Gipfelfenster ne montre que les fermetures annoncées.",
    },
    cross_country_skiing: {
      intro:
        "Les pistes de ski de fond balisées de SuisseMobile, avec style, longueur, trajet en transports publics, météo et hauteur de neige.",
      more: "Tu peux filtrer par style classique ou skating et par longueur. La difficulté décrit la condition physique nécessaire, pas la technique. L'état de la piste se trouve sur le site de l'exploitant, lié pour beaucoup de pistes.",
    },
    hiking: {
      intro:
        "Randonnées pédestres et de montagne de T1 à T6, avec trajet en transports publics, météo, neige et fermetures pour les prochains jours.",
      more: "Les courses viennent de La Suisse à pied et de Camptocamp. Beaucoup commencent à un arrêt et se terminent à un autre : le temps de trajet compte l'aller jusqu'au départ et le retour depuis l'arrivée. Les chemins sans obstacles ont leur propre filtre.",
    },
    via_ferrata: {
      intro:
        "Via ferrata de K1 à K6, avec trajet en transports publics et prévisions d'orages, de pluie et de vent pour les prochains jours.",
      more: "Sur une via ferrata, tu ne peux pas t'échapper vite en cas d'orage, et le rocher mouillé glisse. C'est pourquoi les limites pour les orages, la pluie et les rafales sont plus strictes que pour la randonnée. Les via ferrata viennent de Camptocamp et des cartes de swisstopo.",
    },
    mountaineering: {
      intro:
        "Courses en haute montagne sur glacier, névé et rocher, avec trajet en transports publics, météo en altitude et danger d'avalanches.",
      more: "Ces courses commencent souvent de nuit. C'est pourquoi la météo compte ici dès 4 heures et non dès 8 heures. Les courses viennent de Camptocamp. Beaucoup passent par une cabane, et la page de la course mène à l'étape précédente ou suivante.",
    },
    rock_climbing: {
      intro:
        "Voies d'escalade dans toute la Suisse, avec trajet en transports publics et prévisions de pluie, de vent et de froid.",
      more: "Pour grimper, il faut un rocher sec. C'est pourquoi la pluie des deux jours précédents compte aussi. La difficulté est donnée dans l'échelle française. Les voies viennent de Camptocamp, et pour chacune tu vois aussi les autres voies au même endroit.",
    },
    ice_climbing: {
      intro:
        "Cascades de glace, avec trajet en transports publics, danger d'avalanches et nombre de jours de gel continu avant la course.",
      more: "Une cascade de glace demande plusieurs jours de gel, et le redoux fragilise la glace. C'est pourquoi Gipfelfenster compte depuis combien de jours il gèle sans interruption à la cascade. La difficulté est donnée dans l'échelle WI. Les voies viennent de Camptocamp.",
    },
    cycling: {
      intro:
        "Les itinéraires balisés de La Suisse à vélo en étapes d'un jour, avec des liaisons qui prennent les vélos, la météo et les fermetures.",
      more: "Pour chaque tour, tu vois la longueur, la montée et le revêtement. Pour le trajet, seules comptent les liaisons qui prennent un vélo, avec une remarque si une réservation peut être nécessaire. Les cols fermés en hiver sont aussi signalés.",
    },
    mountain_biking: {
      intro:
        "Les itinéraires balisés de La Suisse à VTT, avec échelle des singletrails, météo et liaisons en transports publics qui prennent les vélos.",
      more: "Pour chaque tour, tu vois la longueur, la montée, la descente et la part de singletrails. Après beaucoup de pluie, les chemins glissent et souffrent du passage des pneus. C'est pourquoi la pluie des deux jours précédents compte aussi. Les chemins fermés sont signalés.",
    },
  },
};
