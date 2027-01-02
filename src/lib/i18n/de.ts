/**
 * Swiss Standard German UI text (de-CH: "ss", never "ß"). The source of truth for the
 * shape of every dictionary: `en.ts` must match `Messages`, so a missing string fails
 * the type check.
 */
export const de = {
  locale: "de" as "de" | "en" | "fr" | "it",
  intlLocale: "de-CH",
  meta: {
    title: "Bergtouren in der Schweiz mit dem ÖV — Gipfelfenster",
    description:
      "Du setzt die Grenzen, Gipfelfenster findet die Tour: Wanderungen, Ski-, Hoch- und Velotouren in der Schweiz nach Reisezeit mit dem ÖV, Wetter und Schnee.",
  },
  common: {
    skipToContent: "Zum Inhalt springen",
    opensInNewTab: "(öffnet neuen Tab)",
    unknown: "Unbekannt",
    close: "Schliessen",
    scrollToTop: "Nach oben",
  },
  header: {
    tagline: "Du setzt die Grenzen, Gipfelfenster findet die Tour.",
    homeLinkLabel: "Gipfelfenster, zur Startseite",
    backToHome: "Zurück zu Gipfelfenster",
    signIn: "Anmelden",
    account: "Konto",
  },
  /** The menu in the header, before the name of the page's language. */
  languageMenu: { label: "Sprache" },
  /** The bar that offers this language on the pages in another. */
  languageSuggestion: {
    label: "Sprache",
    text: "Diese Seite gibt es auch auf Deutsch.",
    switch: "Auf Deutsch anzeigen",
    dismiss: "Nicht mehr anzeigen",
  },
  /** On the pages in German only, for visitors from another language. */
  germanOnly: {
    note: "Diese Seite gibt es nur auf Deutsch.",
  },
  /** Names of the tour types' pages, also in the footer. */
  tourTypes: {
    skitouring: "Skitouren",
    snowshoeing: "Schneeschuhtouren",
    winter_hiking: "Winterwanderungen",
    cross_country_skiing: "Langlaufloipen",
    hiking: "Wanderungen",
    via_ferrata: "Klettersteige",
    mountaineering: "Hochtouren",
    rock_climbing: "Kletterrouten",
    ice_climbing: "Eisklettereien",
    cycling: "Velotouren",
    mountain_biking: "Mountainbiketouren",
  },
  footer: {
    tourTypes: "Tourenarten",
    privacy: "Datenschutz",
    legal: "Impressum",
    calculations: "So rechnet Gipfelfenster",
    mcp: "MCP-Schnittstelle",
    github: "GitHub",
    releaseNotes: "Versionshinweise",
  },
  /** The sign-in page. */
  auth: {
    title: "Anmelden",
    metaDescription: "Bei Gipfelfenster mit einem Passkey oder mit Google anmelden.",
    intro:
      "Mit einem Konto speicherst du deine Favoriten, blendest Touren aus und hast beides auf allen deinen Geräten.",
    passkeySignIn: "Mit Passkey anmelden",
    passkeyHint:
      "Ein Passkey ersetzt das Passwort: Du meldest dich mit Gesichtserkennung, Fingerabdruck oder der PIN deines Geräts an.",
    newHere: "Noch kein Konto?",
    passkeyCreate: "Konto mit Passkey erstellen",
    or: "oder",
    google: "Mit Google anmelden",
    googleHint: "Google teilt uns nur eine Kennnummer mit, nicht deinen Namen und nicht deine E-Mail-Adresse.",
    whatIsPasskey: "Was ist ein Passkey?",
    whatIsPasskeyText: [
      "Ein Passkey ist ein Schlüssel, den dein Gerät für Gipfelfenster erstellt und sicher aufbewahrt. Dein iCloud-Schlüsselbund, der Google Passwortmanager oder dein Passwortmanager übertragen ihn auf deine anderen Geräte.",
      "Auf einem Computer ohne deinen Passkey zeigt der Browser einen QR-Code: Scanne ihn mit dem Handy, auf dem der Passkey ist.",
      "Wir erhalten nur einen öffentlichen Schlüssel, nie deine Gesichts- oder Fingerabdruckdaten.",
    ],
    noPasskeySupport: "Dieser Browser unterstützt keine Passkeys. Du kannst dich mit Google anmelden.",
    working: "Einen Moment…",
    canceled: "Abgebrochen. Versuche es noch einmal, wenn du möchtest.",
    failed: "Die Anmeldung hat nicht funktioniert. Versuche es noch einmal.",
    googleFailed: "Die Anmeldung mit Google hat nicht funktioniert. Versuche es noch einmal.",
    googleInUse:
      "Dieses Google-Konto gehört bereits zu einem anderen Gipfelfenster-Konto. Melde dich ab und mit Google an, um jenes Konto zu nutzen.",
    tooMany: "Zu viele Versuche. Warte eine Minute und versuche es dann noch einmal.",
    signedIn: "Du bist angemeldet.",
    toAccount: "Zum Konto",
  },
  /** The account's page. */
  account: {
    title: "Konto",
    metaDescription: "Dein Gipfelfenster-Konto: Passkeys, Google-Verknüpfung, Abmelden und Löschen.",
    loading: "Konto wird geladen…",
    passkeysHeading: "Passkeys",
    passkey: "Passkey vom {date}",
    remove: "Entfernen",
    removePasskey: "Passkey vom {date} entfernen",
    noPasskeys: "Du hast noch keinen Passkey.",
    addPasskey: "Passkey auf diesem Gerät hinzufügen",
    addPasskeyHint: "Dann meldest du dich auf diesem Gerät ohne QR-Code an.",
    googleLinked: "Dein Konto ist mit Google verknüpft.",
    googleNotLinked: "Dein Konto ist nicht mit Google verknüpft.",
    linkGoogle: "Google verknüpfen",
    unlinkGoogle: "Google trennen",
    lastMethod: "Deine einzige Anmeldemethode kannst du nicht entfernen. Füge zuerst eine andere hinzu.",
    signOut: "Abmelden",
    deleteHeading: "Konto löschen",
    deleteText:
      "Löscht dein Konto mit allem, was dazu gespeichert ist, und meldet dich auf allen Geräten ab. Den Passkey auf deinen Geräten kannst du danach in deinem Passwortmanager löschen.",
    deleteButton: "Konto löschen",
    deleteConfirm: "Wirklich löschen? Das lässt sich nicht rückgängig machen.",
    deleteConfirmButton: "Endgültig löschen",
    cancel: "Abbrechen",
    passkeyAdded: "Passkey hinzugefügt.",
    passkeyExists: "Auf diesem Gerät gibt es bereits einen Passkey für dein Konto.",
    passkeyRemoved: "Passkey entfernt.",
    googleUnlinked: "Google getrennt.",
    failed: "Das hat nicht funktioniert. Versuche es noch einmal.",
  },
  favorites: {
    title: "Favoriten",
    metaDescription: "Deine Favoriten an allen Tagen mit Prognose.",
    empty: "Du hast noch keine Favoriten. Suche eine Tour und markiere sie mit dem Stern.",
    search: "Suchen",
    unavailable: "Deine Favoriten konnten nicht geladen werden. Versuche es später noch einmal.",
    sorts: { day: "Nächster guter Tag", name: "Name" },
    noStop: "Keine Haltestelle",
    noTravel: "Keine Reisezeit",
    onDay: "{day}: {title}",
    dangerUnknown: "Lawinengefahr noch nicht bekannt",
    gone: "Nicht mehr bei der Quelle.",
    label: "Favorit",
    /** The star's name; pressed or not tells whether the tour is one. */
    toggle: "Favorit: {title}",
    removed: "«{title}» aus den Favoriten entfernt.",
    saveFailed: "Der Favorit konnte nicht gespeichert werden. Versuche es noch einmal.",
    full: "Du hast bereits {count} Favoriten. Entferne zuerst einen davon.",
    loadFailed:
      "Deine Favoriten und ausgeblendeten Touren konnten nicht geladen werden. Die Liste berücksichtigt sie nicht.",
  },
  /** Tours the visitor leaves out of the list. */
  hidden: {
    heading: "Ausgeblendete Touren",
    metaDescription: "Die Touren, die du ausgeblendet hast.",
    empty: "Du hast keine Touren ausgeblendet.",
    label: "Ausblenden",
    toggle: "Ausblenden: {title}",
    done: "«{title}» ausgeblendet.",
    doneFavorite: "«{title}» ausgeblendet und aus den Favoriten entfernt.",
    undo: "Rückgängig",
    count: "{count} ausgeblendete Touren",
    countOne: "1 ausgeblendete Tour",
    showAgain: "Wieder anzeigen",
    showAgainNamed: "Wieder anzeigen: {title}",
    saveFailed: "Das hat nicht funktioniert. Versuche es noch einmal.",
    full: "Du hast bereits {count} Touren ausgeblendet. Zeige zuerst eine davon wieder an.",
  },
  notFound: {
    title: "Seite nicht gefunden",
    text: "Diese Seite gibt es nicht oder nicht mehr.",
  },
  serverError: {
    title: "Es ist ein Fehler aufgetreten",
    text: "Die Seite konnte nicht geladen werden.",
    retry: "Noch einmal versuchen",
  },
  theme: {
    legend: "Darstellung",
    system: "Automatisch",
    light: "Hell",
    dark: "Dunkel",
  },
  disclaimer: {
    title: "Hinweis",
    text: "Die Bewertungen helfen, Touren einzugrenzen. Sie sagen nicht, ob eine Tour sicher ist: Prüfe die aktuellen Verhältnisse selbst und entscheide vor Ort.",
  },
  /** What a first visit to the tours opens with; the button in the note above them opens it again. */
  intro: {
    title: "Willkommen bei Gipfelfenster",
    open: "So funktioniert es",
    steps: [
      {
        title: "Grenzen setzen",
        text: "Wähle Startort, Tag, Aktivität, Reisezeit und Schwierigkeit. Auf- und Abstieg, Wetter und Verhältnisse sind unter «Erweiterte Filter».",
      },
      {
        title: "Touren vergleichen",
        text: "Du siehst die passenden Touren als Liste oder auf der Karte, zuerst nur solche mit gutem Wetter, guten Verhältnissen und ÖV-Verbindung. Passt keine, erweitere die Filter.",
      },
      {
        title: "Tour ansehen",
        text: "Auf ihrer Seite findest du Route, Verbindungen und die Prognose an den Wegpunkten, mit Links zu den Quellen.",
      },
      {
        title: "Selbst entscheiden",
        text: "Die Bewertungen sagen nicht, ob eine Tour sicher ist: Prüfe die aktuellen Verhältnisse selbst und entscheide vor Ort.",
      },
    ],
    start: "Starten",
  },
  filters: {
    title: "Filter",
    activeCount: "{count} aktiv",
    search: "Tour oder Ziel suchen",
    searchClear: "Suche löschen",
    /** Before links to other activities with tours of that name. */
    otherActivities: "Auch bei:",
    date: "Datum",
    station: "Start",
    stationLabel: "Haltestelle, ab der du reist",
    stationClear: "Eingabe löschen",
    stationNone: "Keine Haltestelle gefunden",
    stationFailed: "Die Haltestellen konnten nicht geladen werden. Ändere die Eingabe, um es noch einmal zu versuchen.",
    stationNote: "Ab hier zählt die Reisezeit. Gib den Namen ein und wähle aus der Liste.",
    today: "Heute",
    tomorrow: "Morgen",
    travel: "Reisezeit",
    travelLimit: "Reisezeit höchstens",
    travelAny: "Beliebig",
    travelNote: "Hin- und Rückfahrt mit dem ÖV zusammen, mit den kürzesten Verbindungen des Tages.",
    advanced: "Erweiterte Filter",
    remove: "{label} entfernen",
    advancedCount: "{count} gesetzt",
    activity: "Aktivität",
    activities: {
      skitouring: "Skitour",
      snowshoeing: "Schneeschuhtour",
      winter_hiking: "Winterwandern",
      cross_country_skiing: "Langlaufen",
      hiking: "Wandern",
      via_ferrata: "Klettersteigtour",
      mountaineering: "Hochtour",
      rock_climbing: "Klettern",
      ice_climbing: "Eisklettern",
      cycling: "Velotour",
      mountain_biking: "Mountainbiketour",
    },
    grade: "Schwierigkeit",
    /** Only for hikes. */
    barrierFree: "Hindernisfrei",
    onlyBarrierFree: "Nur hindernisfreie Wege",
    barrierFreeLevel: "Schwierigkeit im Rollstuhl",
    barrierFreeLevels: { easy: "Leicht", medium: "Mittel", difficult: "Schwer" },
    barrierFreeNote:
      "Wege, die Wanderland Schweiz als hindernisfrei führt. Die Stufe gilt für den Rollstuhl. Ob Haltestellen und Verbindungen hindernisfrei sind, prüft Gipfelfenster nicht.",
    /** Only for cross-country trails. */
    skiStyle: "Stil",
    ascent: "Aufstieg",
    descent: "Abstieg",
    distance: "Distanz",
    rangeFrom: "{label} von",
    rangeTo: "{label} bis",
    any: "Beliebig",
    atLeast: "Ab {value}",
    atMost: "Bis {value}",
    between: "{min} – {max}",
    hoursUnit: "{value} h",
    metersUnit: "{value} m",
    kilometersUnit: "{value} km",
    withoutConnection: "Auch Touren ohne ÖV-Verbindung",
    withReports: "Nur mit Bericht der letzten 14 Tage",
    withClosed: "Auch gesperrte Touren ohne Umleitung",
    weather: "Wetter",
    conditions: "Verhältnisse",
    minRatings: { any: "Beliebig", fair: "Mittel", good: "Gut" },
    weatherNote:
      "Nur Touren mit mindestens dieser Stufe. Je nach Tourenart zählen Gewitter, Niederschlag, Böen, Kälte, Wärme und Nebel.",
    conditionsNote:
      "Nur Touren mit mindestens dieser Stufe. Je nach Tourenart zählen Schneehöhe, Lawinengefahr (Stufe des SLF), nasser Untergrund und die Kälteperiode.",
    moreInfo: "Mehr dazu",
    chip: "{label}: {value}",
    apply: "Anwenden",
    reset: "Zurücksetzen",
  },
  results: {
    heading: "Touren",
    noTravel: "Noch keine Verbindungen für den {date}: Touren ohne Reisezeit.",
    shownLong: "{shown} von {total} Touren angezeigt",
    shownShort: "{shown} / {total} Touren",
    none: "Keine Tour passt zu diesen Filtern.",
    noneNamed: "Keine Tour mit diesem Namen.",
    /** Heads the tours found by name that the filters leave out. */
    leftOut: "Ausserhalb deiner Filter",
    /** Why, where the filter's name doesn't say it. */
    leftOutBy: {
      connection: "Keine Verbindung",
      reports: "Kein Bericht der letzten 14 Tage",
      closed: "Gesperrt ohne Umleitung",
      hidden: "Ausgeblendet",
    },
    showMore: "Mehr anzeigen ({shown} von {total})",
    loading: "Lädt…",
    loaded: "{count} weitere Touren geladen, {shown} von {total} angezeigt.",
    loadedOne: "1 weitere Tour geladen, {shown} von {total} angezeigt.",
    loadedNone: "Keine weiteren Touren geladen, {shown} von {total} angezeigt.",
    loadError: "Weitere Touren konnten nicht geladen werden. Versuche es noch einmal.",
  },
  /** The section on the page of a hike, cycling or mountain bike tour. */
  surface: {
    heading: "Belag",
    /** A single trail is a part of its own, whatever its surface. */
    names: { paved: "Hartbelag", unpaved: "Naturbelag", singleTrail: "Singletrail", unknown: "Unbekannt" },
    share: "{percent} %",
    calculated: "Berechnet aus den Daten des ASTRA.",
  },
  closures: {
    /** The section on a tour's page, and the note of the sign beside its title. */
    heading: "Sperrungen",
    reason: "Grund: {reason}",
    withDetour: "Mit Umleitung.",
    withoutDetour: "Keine Umleitung gemeldet.",
    onRoute: "Auf der Route {parts} (aus den Linien berechnet, auf der Karte gestrichelt).",
    stretch: "von Kilometer {from} bis {to}",
    place: "bei Kilometer {at}",
    atWaypoints: "Beim Wegpunkt {names}.",
    document: "Mehr dazu",
    documentOf: "Mehr zur Sperrung: {title}",
    onMap: "map.geo.admin.ch",
    onMapOf: "Sperrung auf map.geo.admin.ch: {title}",
    none: "Keine Sperrung gemeldet. Die Meldungen können unvollständig sein.",
    waypointsOnly: "Route fehlt: Geprüft sind nur die Wegpunkte.",
    asOf: "Sperrungen im Ausland sind nicht erfasst. Stand {time}.",
  },
  firing: {
    heading: "Militärisches Schiessen",
    /** The note of a tour that also has a closure. */
    both: "Sperrungen und militärisches Schiessen",
    range: "Schiessplatz {name}",
    times: "{times} Uhr",
    onRoute: "Auf der Route {parts} (aus den Linien berechnet, die Gefahrenzone ist auf der Karte rot).",
    none: "Die Route führt durch seine Gefahrenzonen. Für diesen Tag ist kein Schiessen angekündigt.",
    notPublished:
      "Die Route führt durch seine Gefahrenzonen. Die Schiessanzeigen für diesen Tag sind noch nicht publiziert.",
    notice: "Schiessanzeige (PDF)",
    noticeOf: "Schiessanzeige (PDF): {name}",
    page: "Alle Schiessanzeigen",
    pageOf: "Alle Schiessanzeigen: {name}",
    asOf: "Stand {time}.",
  },
  wildlife: {
    heading: "Wildruhezonen und Jagdbanngebiete",
    reserve: "Eidg. Jagdbanngebiet {name}",
    binding: "Rechtsverbindlich",
    recommended: "Empfohlen",
    season: "Schutzzeit",
    onRoute: "Auf der Route {parts} (aus den Linien berechnet, die Zone ist auf der Karte orange).",
    page: "Mehr dazu",
    pageOf: "Mehr dazu: {name}",
    /** `zones`: each with its season, e.g. "Ganter (01.12. - 30.04.)". */
    outOfSeason: "An diesem Tag ausserhalb der Schutzzeit: {zones}",
    map: "Zonen mit eingezeichneten Wegen und Routen auf map.geo.admin.ch",
    missing: "Nicht enthalten sind die Wildruhezonen der Kantone {cantons}.",
    asOf: "Stand {time}.",
  },
  map: {
    /** The switch between the list and the map. */
    view: "Ansicht",
    views: { list: "Liste", map: "Karte" },
    /** The map's name for screen readers. */
    title: "Karte mit den passenden Touren",
    zoomIn: "Vergrössern",
    zoomOut: "Verkleinern",
    /** A tour's marker: the worse of its two ratings. */
    marker: "{title}, Bewertung: {rating}",
    markerLeftOut: "{title}, Bewertung: {rating}, ausserhalb deiner Filter",
    unrated: "keine",
    group: "{count} Touren, Karte vergrössern",
    /** Added to a group's name. */
    withFavorite: "mit Favorit",
    samePlace: "{count} Touren an diesem Ort",
    card: "Gewählte Tour",
    /** On the map, where the chosen tour starts and ends. */
    ends: { start: "Start", end: "Ende", both: "Start / Ende" },
    /** A route's number, a button. */
    number: {
      variant: "Variante {number}",
      previous: "Vorherige Etappe {number}",
      next: "Nächste Etappe {number}",
    },
    noLine: "Route fehlt bei {source}: Eingezeichnet sind nur die Wegpunkte.",
    shown: "{count} Touren auf der Karte.",
    loadError: "Die Touren konnten nicht geladen werden. Lade die Seite neu oder wechsle zur Liste.",
    tourError: "Die Angaben zur Tour konnten nicht geladen werden.",
    routeError: "Die Route konnte nicht geladen werden.",
    /** geo.admin.ch's layers to switch on; the legends in the order of `OVERLAYS`. */
    layers: {
      title: "Kartenebenen",
      slopes: {
        name: "Hänge über 30°",
        legend: ["30–35°", "35–40°", "40–45°", "45–50°", "Über 50°"],
        note: "Von swisstopo aus Höhenmodellen berechnet, Auflösung 10 m.",
      },
      trails: {
        name: "Wanderwege",
        legend: ["Wanderweg", "Bergwanderweg", "Alpinwanderweg"],
        note: "Signalisiertes Wegnetz von swisstopo, ohne Sperrungen.",
      },
      skiRoutes: {
        name: "Skirouten",
        legend: ["Skiroute", "Erhöhte Vorsicht", "Nur zu Fuss"],
        note: "Routen ohne Tour haben weder Namen noch Schwierigkeit.",
      },
      snowshoeRoutes: {
        name: "Schneeschuhrouten",
        legend: [
          "Schneeschuhroute",
          "Erhöhte Vorsicht",
          "Signalisierter Schneeschuhwanderweg",
          "Kanton mit weiteren Wegen (herausgezoomt)",
        ],
        note: "Routen ohne Tour haben weder Namen noch Schwierigkeit. In den übrigen Kantonen nur die Wege von SchweizMobil.",
      },
      winterTrails: {
        name: "Winterwanderwege",
        legend: ["Signalisierter Winterwanderweg", "Kanton mit weiteren Wegen (herausgezoomt)"],
        note: "In den übrigen Kantonen nur die Wege von SchweizMobil.",
      },
      wildlife: {
        name: "Wildruhezonen",
        legend: [
          "Rechtsverbindliche Zone, eidg. Jagdbanngebiet",
          "Empfohlene Zone",
          "Erlaubter Weg",
          "Weg mit Einschränkung",
          "Skilift, Luftseilbahn",
        ],
        note: "In rechtsverbindlichen Zonen sind nur die eingezeichneten Wege erlaubt. Nicht alle Kantone liefern Daten.",
        /** The site's address in this language, linked. */
        link: "wildruhezonen.ch",
      },
      forecast: "Prognose",
      noForecast: "Keine",
      avalanche: {
        name: "Lawinengefahr",
        notRated: "Nicht bewertet",
        note: "Höchste Stufe des Tages für die ganze Region. Vor Ort zählen Hangneigung, Exposition und Höhe.",
      },
      precipitation: {
        name: "Niederschlag",
        legend: ["0,1–0,5 mm/h", "0,5–1 mm/h", "1–2 mm/h", "2–5 mm/h", "Ab 5 mm/h"],
        note: "Nasseste Stunde der Tageshälfte, Regen oder Schnee.",
      },
      clouds: {
        name: "Bewölkung",
        legend: ["20–50 %", "50–80 %", "Über 80 %"],
        note: "Durchschnitt der Tageshälfte.",
      },
      thunderstorm: {
        name: "Gewitter",
        legend: ["Möglich", "Wahrscheinlich"],
        note: "Aus dem Blitzpotenzial, dem höchsten im Umkreis von 5 km.",
      },
      gusts: {
        name: "Böen",
        legend: ["20–30 km/h", "30–40 km/h", "40–50 km/h", "50–60 km/h", "Ab 60 km/h"],
        note: "Stärkste Böe der Tageshälfte. Auf Gipfeln und Graten kann es windiger sein.",
      },
      fog: {
        name: "Nebel",
        legend: ["Sicht unter 1 km"],
        note: "In mindestens einer Stunde der Tageshälfte, ohne Niederschlag.",
      },
      freshSnow: {
        name: "Neuschnee",
        legend: ["1–10 cm", "10–20 cm", "20–30 cm", "30–50 cm", "Ab 50 cm"],
        note: "In den 24 Stunden vor 8 Uhr.",
      },
      snowDepth: {
        name: "Schneehöhe",
        legend: ["1–10 cm", "10–25 cm", "25–50 cm", "50–100 cm", "100–200 cm", "Ab 200 cm"],
        note: "Um 8 Uhr laut Prognose, nicht gemessen. Für die Wegpunkte einer Tour zählt der Wert auf ihrer Seite.",
      },
      /** The choice between morning and afternoon for the weather layers. */
      half: "Tageshälfte",
      halfHours: "{half}, {from}–{to} Uhr",
      areasError: "Die Karte konnte nicht geladen werden. Lade die Seite neu.",
    },
    unsupported: "Dein Browser kann die Karte nicht anzeigen. In der Liste findest du dieselben Touren.",
    needsJavaScript: "Die Karte braucht JavaScript. In der Liste findest du dieselben Touren.",
  },
  tourPage: {
    back: "Zurück zu den Touren",
    noTravel: "Noch keine Verbindungen für diesen Tag.",
    /** The map's name for screen readers. */
    map: "Karte mit der Route",
    mapUnsupported: "Dein Browser kann die Karte nicht anzeigen.",
    gpx: "GPX herunterladen",
    mapNeedsJavaScript: "Die Karte braucht JavaScript.",
  },
  share: {
    title: "Teilen",
    copied: "Link kopiert",
    copyFailed: "Das Kopieren hat nicht funktioniert. Kopiere die Adresse aus dem Browser.",
  },
  tour: {
    title: "Tour",
    grade: "Schwierigkeit",
    ascent: "Aufstieg",
    descent: "Abstieg",
    target: "Ziel",
    /** In the choice of what to sort by. */
    targetElevation: "Ziel (Höhe)",
    noTarget: "Kein einzelnes Ziel bekannt.",
    noTargetHighest: "Kein einzelnes Ziel bekannt. Höchster Punkt: {elevation}",
    /** A row's details on phones. */
    expand: "Angaben zu {title} anzeigen",
    /** Where a start or end has no stop near it, or isn't known. */
    ends: {
      remote: "{name}: keine Haltestelle in der Nähe",
      /** The stop, mostly a lift, is in the official list, but not in the timetable data: whether it runs isn't known. */
      untimed: "Haltestelle {stop}: keine Fahrplandaten, Betrieb selbst prüfen",
      /** The same beside the lift's website. */
      untimedLinked: "Haltestelle {stop}: keine Fahrplandaten",
      start: "Start nicht bekannt",
      end: "Ende nicht bekannt",
      descent: "Abfahrt nicht eingezeichnet",
    },
    travel: "Reisezeit",
    outbound: "Kürzeste Hinfahrt",
    return: "Kürzeste Rückfahrt",
    /** At a waypoint: the times of the journey, or a reason or a link in its place. */
    ways: { out: "Hinfahrt", back: "Rückfahrt" },
    wayTimes: "{way} {from}–{to}",
    wayWith: "{way}: {value}",
    /** Below a journey, where the stop is not right at the tour. */
    walk: {
      onFoot: "Fussweg: {way}",
      ascent: "{climb} Aufstieg",
      descent: "{climb} Abstieg",
      straight: "Haltestelle {km} km entfernt (Luftlinie)",
    },
    /** At the start and the end, the names of the icons before the times. */
    sunrise: "Sonnenaufgang",
    sunset: "Sonnenuntergang",
    journeyTitle: "{label} ({duration}, {others})",
    onSbb: "sbb.ch",
    onSbbLabel: "{label} auf sbb.ch",
    /** Where no source describes the tour, and before the link to a map that is a source of its values. */
    noDescription: "Keine Tourenbeschreibung.",
    mapSource: "Quelle:",
    /** To the tour's page at its source, where no travel time is known. */
    gettingThere: "Anreise: {site}",
    via: "Gerechnet mit Umstieg in {hub}.",
    /** The way from the list and the map to a tour's own page. */
    allDetails: "Alle Angaben",
    allDetailsOf: "Alle Angaben: {title}",
    showAll: "Alle anzeigen ({count})",
    /** Which of many stages the map shows: "1–5", "6–10". */
    onMap: "Auf der Karte",
    sections: {
      waypoints: "Wegpunkte",
      reports: "Tourenberichte",
      sources: "Tourenbeschreibungen",
      moreRoutes: "Weitere Varianten",
      moreClimbs: "Weitere Routen",
      previousStages: "Vorherige Etappen",
      nextStages: "Nächste Etappen",
      approach: "Zustieg",
    },
    /** A climb's link to the way to its crag. */
    approach: "Camptocamp",
    reports: {
      none: "Keine Tourenberichte.",
      reportLabel: "Bericht vom {date} auf Camptocamp",
      date: "Datum",
      ratings: {
        excellent: "Ausgezeichnet",
        good: "Gut",
        average: "Mittel",
        poor: "Schlecht",
        awful: "Sehr schlecht",
      },
      showAll: "Alle Berichte anzeigen",
      loadError: "Die Berichte konnten nicht geladen werden. Lade die Seite neu.",
    },
    /** After a tour's title, for screen readers: the site it links to. */
    onSource: "{source}: {title}",
    weather: "Wetter",
    conditions: "Verhältnisse",
    earliest: "früheste",
    earlier: "noch {count} frühere",
    latest: "späteste",
    later: "noch {count} spätere",
    missing: "Keine Angabe",
    /** On a tour's page, as its source states them, never calculated here. */
    distance: "Distanz",
    /** On the page of a cross-country trail: what it is groomed for. */
    skiStyle: "Stil",
    skiStyles: { classic: "Klassisch", skating: "Skating" },
    walkingTime: "Gehzeit",
    bothWays: "{time}, Gegenrichtung {back}",
    eachWay: "{time} je Richtung",
    noSourceValue: "Die Quelle ({source}) gibt diesen Wert nicht an.",
    /** Next to an ascent or descent that Camptocamp counts from higher up than the start, such as a hut or a lift. */
    climbNote: {
      from: {
        ascent: "Vermutlich ab {from} gezählt, nicht ab {start}.",
        descent: "Vermutlich bis {from} gezählt, nicht bis {start}.",
      },
      unknown: {
        ascent: "Weniger als von {start} bis zum höchsten Punkt: {source} gibt nicht an, ab wo gezählt ist.",
        descent: "Weniger als vom höchsten Punkt bis {start}: {source} gibt nicht an, bis wo gezählt ist.",
      },
      withLift: "Laut {source} mit Bahn.",
    },
    /** Next to the grade of a via ferrata that its own source doesn't grade. */
    gradeFrom: "Von {source}, dort als «{grade}» angegeben.",
    /** Next to a grade on another scale than its source's, with the source's step or one of these words. */
    gradeConverted: "{source} gibt «{grade}» an, umgerechnet von Gipfelfenster.",
    levels: { easy: "Leicht", medium: "Mittel", difficult: "Schwer" },
    /** Next to the T1 of a barrier-free trail. */
    gradeBarrierFree: "Hindernisfreier Weg: {source} gibt «{grade}» für den Rollstuhl an. Zu Fuss gilt T1.",
    /** Next to the level of a cross-country trail or a cycling tour. */
    gradeFitness: "Stufe von {source} nach Länge und Aufstieg, nicht nach Technik.",
    /** Below the values of a tour by bike. */
    bike: {
      about:
        "Nur Verbindungen, die Velos mitnehmen. Züge ohne Hinweis im Fahrplan zählen dazu. Regeln und Reservation:",
      /** Below a journey, with one or more of the notes. */
      journey: "Velo: {notes}",
      notes: {
        reservation: "Reservation kann nötig sein",
        notStated: "Mitnahme teils nicht angegeben",
        ifSpace: "teils nur bei freiem Platz",
      },
    },
    noConnection: "Keine passende ÖV-Verbindung an diesem Tag.",
    noForecastDay: "Noch keine Prognose (nur etwa 5 Tage im Voraus).",
    noForecastTour: "Keine Prognose für die Punkte dieser Tour.",
    noSnowDepth: "Keine Schneehöhe für die Punkte dieser Tour.",
    /** Where the avalanche danger alone is rated. */
    noBulletin:
      "Auf Winterwanderwegen zählt nur die Lawinengefahr, aber das Lawinenbulletin fehlt (nur für heute und morgen, nicht überall).",
    /** Where nothing is rated. */
    notRated: "Loipen bewertet Gipfelfenster nicht. Ob sie offen sind, steht auf der Seite der Loipe.",
    /** Before `notRated`, where the snow depth is shown instead of a rating. */
    snowShown: "Naturschnee laut Prognose, am Wegpunkt mit dem wenigsten Schnee.",
    ratings: { good: "Gut", fair: "Mittel", poor: "Schlecht" },
    halves: { morning: "Vormittag", afternoon: "Nachmittag" },
    weatherHalves: { morning: "Wetter Vormittag", afternoon: "Wetter Nachmittag" },
    hours: "{from}–{to} Uhr",
    sky: {
      clear: "Sonnig",
      partly: "Teils bewölkt",
      overcast: "Bedeckt",
      fog: "Nebel",
      rain: "Regen",
      snow: "Schneefall",
      thunderstorm: "Gewitter",
    },
    unrated: {
      wetGround: "Nasser Untergrund nicht bewertet: Niederschlag der Tage davor fehlt.",
      wetGroundEarlier: "Nasser Untergrund nur nach den letzten 24 Stunden bewertet: Niederschlag vom Tag davor fehlt.",
      coldSpell: "Kälteperiode nicht bewertet: Temperatur am Eisfall der Tage davor fehlt.",
      coldSpellNoClimbPoint: "Kälteperiode nicht bewertet: Kein Wasserfall oder Klettergebiet als Wegpunkt.",
    },
    causes: {
      thunderstorm: "Gewitter",
      thunderstormRisk: "Gewitter möglich (Blitzpotenzial {value} J/kg)",
      precipitation: "Niederschlag {value} mm/h",
      gust: "Böen {value} km/h",
      cold: "Windchill {value} °C",
      heat: "Wärme {value} °C",
      fog: "Nebel",
      snow: "Schnee {value} cm",
      avalanche: "Lawinengefahr {value}",
      wetGround: "Regen der letzten 48 Stunden {value} mm (der Tag davor zählt halb)",
      wetGroundDay: "Regen der letzten 24 Stunden {value} mm",
      iceDays: "{value} Eistage in Folge",
    },
    columns: {
      sky: "Wetter",
      precipitation: "Niederschlag in mm pro Stunde (nasseste Stunde)",
      gust: "Böen in km/h",
      chill: "Windchill in °C",
      temperature: "Wärmste Stunde in °C",
      lightning:
        "Blitzpotenzial in J/kg, das höchste im Umkreis von 5 km: über 0 Gewitter möglich, ab 1 wahrscheinlich",
      snowDepth: "Schneehöhe laut Prognose in cm",
      rainBefore: "Regen der letzten 48 Stunden in mm (der Tag davor zählt halb)",
      freshSnow: "Neuschnee der letzten 24 Stunden in cm",
      avalanche: "Lawinengefahr (Stufe)",
      iceDays: "Eistage in Folge vor der Tour: 24 Stunden ganz unter 0 °C, höchstens 7 gezählt",
    },
    at: "{what} ({point})",
    point: "{kind} {name}, {elevation}",
    pointKinds: {
      "access-point": "Start",
      summit: "Gipfel",
      pass: "Pass",
      /** swisstopo files huts and remote inns under one use. */
      hut: "Hütte oder Gasthaus",
      crag: "Klettergebiet",
      waterfall: "Wasserfall",
      lake: "See",
      bisse: "Bisse (Suone)",
      lift: "Bergbahn",
      stop: "Haltestelle",
      place: "Ort",
      top: "Höchster Punkt",
    },
    /** After a start whose page is its village's: «Lokalprognose Andermatt». */
    forecastLink: "Prognose {place}",
    forecastSource: "Prognose MeteoSwiss vom {time}",
    /** Links the station's page, under the waypoint nearest to it. */
    snowStation: "Schneestation {name}",
    /** Under the name of a hut, inn or lift: its own website, or a hut's page at the SAC. */
    hutLink: { own: "Website", sac: "SAC-Hüttenseite" },
    avalanche: {
      levels: { 1: "Gering", 2: "Mässig", 3: "Erheblich", 4: "Gross", 5: "Sehr gross" },
      /** SLF's subdivision of a level, after its number: 3−, 3=, 3+. */
      subdivisions: { minus: "−", neutral: "=", plus: "+" },
      /** The level in a table cell, read out. */
      level: "{word} ({level})",
      link: "Lawinenbulletin {region} (PDF)",
      source: "Lawinenbulletin SLF vom {time}",
      noBulletin: "Kein Lawinenbulletin: nur für heute und morgen, nicht für Regionen ohne Schnee.",
    },
  },
  sort: {
    label: "Sortieren nach",
    ascending: "aufsteigend",
    descending: "absteigend",
    toggle: "Reihenfolge umkehren, jetzt {order}",
    apply: "Sortieren",
  },
};

export type Messages = typeof de;
