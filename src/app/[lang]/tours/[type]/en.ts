import type { TourTypeTexts } from "./texts";

export const en: TourTypeTexts = {
  title: "{name} in Switzerland by public transport",
  search: "Find tours for tomorrow",
  gradesTitle: "Tours by grade",
  countTitle: "Number of tours",
  total: "Gipfelfenster has {tours} of this type.",
  tours: "{count} tours",
  tour: "{count} tour",
  ungraded: "Not stated",
  checksTitle: "What you see for each tour",
  checksIntro: "The values are for the day you choose. Each item leads to its explanation:",
  checks: {
    travel: "Travel time by public transport",
    thunderstorm: "Thunderstorms",
    precipitation: "Precipitation",
    gusts: "Gusts",
    windChill: "Wind chill",
    heat: "Heat",
    fog: "Fog",
    snowDepth: "Snow depth",
    wetGround: "Wet ground",
    coldSpell: "Cold spell",
    avalanche: "Avalanche danger",
    closures: "Closures",
    firing: "Military firing",
    wildlife: "Wildlife rest zones and game reserves",
  },
  types: {
    skitouring: {
      intro:
        "Ski tours from the SAC's route portal and Camptocamp, with travel by public transport, snow depth, weather and avalanche danger.",
      more: "A ski tour needs enough snow, lower down too. So you see the snow depth at every waypoint, next to the danger level of SLF's avalanche bulletin. You can narrow the list down by grade, ascent and travel time from your own stop.",
    },
    snowshoeing: {
      intro:
        "Snowshoe tours from the SAC and Camptocamp and signposted trails, with travel by public transport, snow depth and avalanche danger.",
      more: "The choice runs from a short signposted loop to a demanding summit. If a tour crosses a wildlife rest zone or a game reserve, its page says so, with the rules that apply.",
    },
    winter_hiking: {
      intro:
        "Signposted winter hiking trails all over Switzerland, with length, walking time, travel by public transport, weather and avalanche danger.",
      more: "Winter hiking trails are prepared and have no grades. Choose them by length, ascent and travel time. The operator says whether a trail is open: Gipfelfenster shows only the closures that were reported.",
    },
    cross_country_skiing: {
      intro:
        "SwitzerlandMobility's signposted cross-country trails, with style, length, travel by public transport, weather and snow depth.",
      more: "You can filter by classic style or skating and by length. The grade describes the fitness you need, not the technique. Whether a trail is groomed is on the operator's website, which is linked for many trails.",
    },
    hiking: {
      intro:
        "Hikes from T1 to T6 in Switzerland, with travel by public transport, weather, snow and closures for the next days.",
      more: "The tours come from Hiking in Switzerland (Wanderland) and Camptocamp. Many start at one stop and end at another: the travel time counts the way to the start and the way back from the end. Obstacle-free trails have a filter of their own.",
    },
    via_ferrata: {
      intro:
        "Via ferratas from K1 to K6, with travel by public transport and the forecast of thunderstorms, rain and wind for the next days.",
      more: "On a via ferrata you can't get away quickly from a thunderstorm, and wet rock is slippery. So the limits for thunderstorms, rain and gusts are stricter than for hikes. The via ferratas come from Camptocamp and swisstopo's maps.",
    },
    mountaineering: {
      intro:
        "High alpine tours on glaciers, firn and rock, with travel by public transport, weather at elevation and avalanche danger.",
      more: "High alpine tours often start at night. So the weather counts from 4 in the morning here, not from 8. The tours come from Camptocamp. Many lead over a hut, and a tour's page links to the stage before or after it.",
    },
    rock_climbing: {
      intro:
        "Rock climbs all over Switzerland, with travel by public transport and the forecast of rain, wind and cold for the next days.",
      more: "Climbing needs dry rock. So the rain of the two days before counts too. Grades are on the French scale. The climbs come from Camptocamp, and with each you also see the others at the same crag.",
    },
    ice_climbing: {
      intro:
        "Icefalls and ice routes, with travel by public transport, avalanche danger and the number of days of frost in a row before the tour.",
      more: "An icefall needs several days of frost, and a thaw makes the ice brittle. So Gipfelfenster counts for how many days in a row it has been below freezing at the icefall. Grades are on the WI scale. The routes come from Camptocamp.",
    },
    cycling: {
      intro:
        "The signposted routes of Cycling in Switzerland (Veloland) as day tours, with connections that take bikes, weather and closures.",
      more: "For each tour you see the length, the ascent and the surface. Only connections that take a bike count, with a note if a reservation may be required. Pass roads closed for winter are marked too.",
    },
    mountain_biking: {
      intro:
        "The signposted routes of Mountain biking in Switzerland, with singletrail grades, weather and connections that take bikes.",
      more: "For each tour you see the length, the ascent, the descent and the share of singletrail. After a lot of rain, trails are slippery and suffer from tires. So the rain of the two days before counts too. Closed trails are marked.",
    },
  },
};
