import type { TourTypeTexts } from "./texts";

// The pages in German. Same content as the other languages' files here; keep them in step.

export const de: TourTypeTexts = {
  title: "{name} in der Schweiz mit dem ÖV",
  search: "Touren für morgen suchen",
  gradesTitle: "Touren nach Schwierigkeit",
  countTitle: "Anzahl Touren",
  total: "Gipfelfenster kennt {tours} dieser Art.",
  tours: "{count} Touren",
  tour: "{count} Tour",
  ungraded: "Ohne Angabe",
  checksTitle: "Was du zu jeder Tour siehst",
  checksIntro: "Die Werte gelten für den gewählten Tag. Jeder Punkt führt zur Erklärung:",
  checks: {
    travel: "Reisezeit mit dem ÖV",
    thunderstorm: "Gewitter",
    precipitation: "Niederschlag",
    gusts: "Böen",
    windChill: "Windchill",
    heat: "Wärme",
    fog: "Nebel",
    snowDepth: "Schneehöhe",
    wetGround: "Nasser Untergrund",
    coldSpell: "Kälteperiode",
    avalanche: "Lawinengefahr",
    closures: "Sperrungen",
    firing: "Militärisches Schiessen",
    wildlife: "Wildruhezonen und Jagdbanngebiete",
  },
  types: {
    skitouring: {
      intro:
        "Skitouren aus dem Tourenportal des SAC und von Camptocamp, mit Reisezeit im ÖV, Schneehöhe, Wetter und Lawinengefahr für die nächsten Tage.",
      more: "Eine Skitour braucht genug Schnee, auch weiter unten. Darum siehst du die Schneehöhe an jedem Wegpunkt und daneben die Gefahrenstufe aus dem Lawinenbulletin des SLF. Die Liste lässt sich nach Schwierigkeit, Aufstieg und Reisezeit ab deiner Haltestelle eingrenzen.",
    },
    snowshoeing: {
      intro:
        "Schneeschuhtouren des SAC und von Camptocamp sowie signalisierte Schneeschuhwege, mit Reisezeit im ÖV, Schneehöhe und Lawinengefahr.",
      more: "Die Auswahl reicht vom kurzen signalisierten Rundweg bis zur anspruchsvollen Gipfeltour. Führt eine Tour durch eine Wildruhezone oder ein Jagdbanngebiet, steht das mit den geltenden Regeln auf ihrer Seite.",
    },
    winter_hiking: {
      intro:
        "Signalisierte Winterwanderwege in der ganzen Schweiz, mit Länge, Gehzeit, Reisezeit im ÖV, Wetter und Lawinengefahr für die nächsten Tage.",
      more: "Winterwanderwege sind präpariert und haben keine Schwierigkeitsskala. Wähle sie nach Länge, Aufstieg und Reisezeit aus. Ob ein Weg gerade offen ist, steht beim Betreiber: Gipfelfenster zeigt nur gemeldete Sperrungen.",
    },
    cross_country_skiing: {
      intro:
        "Die signalisierten Langlaufloipen von SchweizMobil, mit Stil, Länge, Reisezeit im ÖV, Wetter und Schneehöhe für die nächsten Tage.",
      more: "Du kannst nach klassischem Stil oder Skating und nach der Länge filtern. Die Schwierigkeit beschreibt die nötige Kondition, nicht die Technik. Ob eine Loipe präpariert ist, steht auf der Website der Betreiber, die bei vielen Loipen verlinkt ist.",
    },
    hiking: {
      intro:
        "Wanderungen und Bergwanderungen von T1 bis T6, mit Reisezeit im ÖV, Wetter, Schnee und Sperrungen für die nächsten Tage.",
      more: "Die Touren stammen von Wanderland Schweiz und von Camptocamp. Viele beginnen an einer Haltestelle und enden an einer anderen: Die Reisezeit zählt die Hinfahrt zum Start und die Rückfahrt vom Ende. Hindernisfreie Wege haben einen eigenen Filter.",
    },
    via_ferrata: {
      intro:
        "Klettersteige von K1 bis K6, mit Reisezeit im ÖV und der Vorhersage für Gewitter, Regen und Wind an den nächsten Tagen.",
      more: "Auf einem Klettersteig kommst du bei einem Gewitter nicht schnell weg, und nasser Fels ist rutschig. Darum sind die Grenzen für Gewitter, Regen und Böen hier strenger als beim Wandern. Die Klettersteige stammen von Camptocamp und aus den Karten von swisstopo.",
    },
    mountaineering: {
      intro:
        "Hochtouren auf Gletscher, Firn und Fels, mit Reisezeit im ÖV, Wetter in der Höhe und Lawinengefahr für die nächsten Tage.",
      more: "Hochtouren beginnen oft in der Nacht. Darum zählt das Wetter hier schon ab 4 Uhr und nicht erst ab 8 Uhr. Die Touren stammen von Camptocamp. Viele führen über eine Hütte, und die vorherige oder nächste Etappe ist auf der Seite der Tour verlinkt.",
    },
    rock_climbing: {
      intro:
        "Kletterrouten in der ganzen Schweiz, mit Reisezeit im ÖV und der Vorhersage für Regen, Wind und Kälte an den nächsten Tagen.",
      more: "Zum Klettern muss der Fels trocken sein. Darum zählt auch der Regen der zwei Tage davor. Die Schwierigkeit steht in der französischen Skala. Die Routen stammen von Camptocamp, und zu jeder siehst du auch die anderen Routen am selben Fels.",
    },
    ice_climbing: {
      intro:
        "Eisfälle und Eisrouten, mit Reisezeit im ÖV, Lawinengefahr und der Zahl der Tage mit Dauerfrost bis zur Tour.",
      more: "Ein Eisfall braucht mehrere Tage Frost, und Tauwetter macht das Eis brüchig. Darum zählt Gipfelfenster, wie viele Tage es am Eisfall ohne Unterbruch unter null Grad war. Die Schwierigkeit steht in der WI-Skala. Die Routen stammen von Camptocamp.",
    },
    cycling: {
      intro:
        "Die signalisierten Velorouten von Veloland Schweiz als Tagestouren, mit Verbindungen, die Velos mitnehmen, Wetter und Sperrungen.",
      more: "Zu jeder Tour siehst du Länge, Aufstieg und Belag. Bei der Reise zählen nur Verbindungen, die ein Velo mitnehmen, mit einem Hinweis, wenn eine Reservation nötig sein kann. Auch Passstrassen mit Wintersperre sind markiert.",
    },
    mountain_biking: {
      intro:
        "Die signalisierten Mountainbikerouten von Mountainbikeland Schweiz, mit Singletrail-Skala, Wetter und Verbindungen, die Velos mitnehmen.",
      more: "Zu jeder Tour siehst du Länge, Aufstieg, Abfahrt und den Anteil der Singletrails. Nach viel Regen sind die Wege rutschig und leiden unter den Reifen. Darum zählt auch der Regen der zwei Tage davor. Gesperrte Wege sind markiert.",
    },
  },
};
