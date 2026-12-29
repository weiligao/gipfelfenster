/**
 * The websites of lift companies that neither OpenStreetMap nor the timetable has, or only an outdated one, by the
 * company's number at the Federal Office of Transport (`TransportunternehmenOeV.csv` of `ch.bav.haltestellen-oev`).
 * Kept by hand: the company's own site, or else the page about the lift of the place, region or group it belongs to.
 * The links run checks them like the others.
 */
export const LIFT_COMPANY_WEBSITES: Readonly<Record<string, string>> = {
  /** Wengernalpbahn, of the Jungfrau Railways */
  "219": "https://www.jungfrau.ch/",
  /** Sportbahnen Braunwald */
  "406": "https://sportbahnen-braunwald.ch/",
  /** Berghotel Schatzalp */
  "417": "https://www.schatzalp.ch/",
  /** Gemeinde Embd */
  "584": "https://www.embd.ch/",
  /** Luftseilbahn Illgau */
  "590": "https://www.seilbahn-illgau.ch/",
  /** Bergbahnen Meiringen-Hasliberg */
  "591": "https://meiringen-hasliberg.ch/",
  /** Téléphérique Chalais-Vercorin */
  "593": "https://www.vercorin.ch/fr/Z15238/telepherique-chalais-vercorin",
  /** Gemeinde Unterbäch */
  "595": "https://unterbaech.ch/planen-buchen/mobilitaet/luftseilbahn-raron-unterbaech/",
  /** Aletsch Bahnen */
  "596": "https://www.aletscharena.ch/",
  /** Luftseilbahn Meiringen-Reuti */
  "690": "https://meiringen-hasliberg.ch/",
  /** Toggenburg Bergbahnen */
  "1005": "https://www.chaeserrugg.ch/",
  /** Luftseilbahn Reigoldswil-Wasserfallen */
  "1011": "https://www.region-wasserfallen.ch/",
  /** Bergbahnen Rinerhorn */
  "1020": "https://www.rinerhorn.ch/",
  /** Tschentenbahnen */
  "1021": "https://tschentenalp.ch/",
  /** Sportbahnen Eischoll */
  "1027": "https://www.eischoll.ch/sportbahnen-eischoll/",
  /** Engadin St. Moritz Mountains */
  "1029": "https://www.mountains.ch/",
  /** Bergbahnen Chur-Dreibündenstein */
  "1035": "https://www.churbergbahnen.ch/",
  /** Diavolezza Lagalb */
  "1036": "https://www.corvatsch-diavolezza.ch/",
  /** Weisse Arena Bergbahnen */
  "1037": "https://www.laax.com/",
  /** Elsigenalpbahnen */
  "1049": "https://elsigen-metsch.ch/",
  /** Sportbahnen Axalp Windegg */
  "1066": "https://www.axalp.ch/",
  /** Sportbahnen Gampel-Jeizinen */
  "1071": "https://sportbahnen-gampel-jeizinen-ag.ch/",
  /** GIW Visperterminen */
  "1072": "https://www.heidadorf.ch/",
  /** Gondelbahn Kandersteg-Oeschinensee */
  "1082": "https://www.oeschinensee.ch/",
  /** Wolzenalp */
  "1089": "https://wolzenalp.ch/",
  /** Luftseilbahn Leukerbad-Gemmipass */
  "1097": "https://www.gemmi.ch/",
  /** Corvatsch */
  "1099": "https://www.corvatsch-diavolezza.ch/",
  /** Officine idroelettriche della Maggia, for Robiei */
  "1118": "https://www.robiei.ch/",
  /** Bergbahnen Scuol */
  "1120": "https://www.bergbahnen-scuol.ch/",
  /** Bergbahnen Piz Mundaun */
  "1123": "https://www.obersaxen-mundaun.ch/",
  /** Remontées mécaniques de la Berra */
  "1128": "https://www.laberra.ch/",
  /** Bergbahnen Tschiertschen */
  "1143": "https://www.bbtschiertschen.ch/",
  /** San Bernardino Impianti Turistici */
  "1147": "https://sanbernardino-swissalps.com/",
  /** Bergün Filisur Tourismus */
  "1148": "https://www.berguen-filisur.ch/",
  /** Bergbahnen Obersaxen */
  "1154": "https://www.obersaxen-mundaun.ch/",
  /** Sportbahnen Amden */
  "1155": "https://www.amden-weesen.ch/",
  /** Sesselbahn und Skilifte Feldis */
  "1157": "https://www.bergbahnen-feldis.ch/",
  /** Bergbahnen Wildhaus */
  "1158": "https://wildhaus.ch/",
  /** Sportbahnen Hochwang */
  "1166": "https://www.hochwang.ch/",
  /** Bergbahnen Brigels */
  "1167": "https://www.brigels-bergbahnen.ch/",
  /** Sattel-Hochstuckli */
  "1168": "https://www.sattel-hochstuckli.ch/",
  /** Bergbahnen Splügen-Tambo */
  "1174": "https://www.spluegen.ch/",
  /** Sportbahnen Atzmännig */
  "1175": "https://www.atzmaennig.ch/",
  /** Sportbahnen Elm */
  "1177": "https://sportbahnenelm.ch/",
  /** Sportbahnen Pischa */
  "1181": "https://www.pischa.ch/",
  /** Heinzenberg Skilifte und Sesselbahn */
  "1184": "https://www.sarn-heinzenberg.ch/",
  /** Télé-Evolène */
  "1192": "https://www.teleevolene.ch/",
  /** Télé Mont-Noble */
  "1193": "https://nax-region.ch/",
  /** Télé-Thyon */
  "1200": "https://thyon4vallees.ch/",
  /** Télé-Torgon */
  "1201": "https://www.torgon.ch/",
  /** Télés Vichères-Liddes */
  "1205": "https://www.vicheres.ch/",
  /** Sportbahnen Unterbäch */
  "1210": "https://unterbaech.ch/sportbahnen/",
  /** Gamplüt Koller */
  "1219": "https://www.gampluet.ch/",
  /** Lauchernalp Bergbahnen */
  "1220": "https://www.lauchernalp.ch/",
  /** Wiriehornbahnen */
  "1222": "https://www.wiriehorn.ch/",
  /** Coopérative des Pléiades */
  "1233": "https://www.lespleiades.ch/",
  /** Bergbahnen Sörenberg */
  "1234": "https://www.soerenberg.ch/",
  /** Sessel- und Skilifte Zuoz */
  "1238": "https://www.zuozski.ch/",
  /** Grimmialpbergbahnen */
  "1239": "https://www.grimmialp.ch/",
  /** Comune di Acquarossa, for Nara */
  "1240": "https://nara.ch/",
  /** Télé-Dôle */
  "1245": "https://teledole.ch/",
  /** Jaun-Gastlosen Bergbahnen */
  "1249": "https://jaun-gastlosen.ch/",
  /** Andermatt-Sedrun Sport */
  "1250": "https://www.andermatt-sedrun-disentis.ch/",
  /** Pizolbahnen */
  "1252": "https://pizol.com/",
  /** Bosco Gurin */
  "1263": "https://www.bosco-gurin.ch/",
  /** Luftseilbahn Gitschenen */
  "1288": "https://skiliftgitschenen.ch/",
  /** Elektrizitätswerk der Stadt Zürich, for Albigna */
  "1290": "https://www.ewz.ch/de/ueber-ewz/standorte-fuehrungen/kraftwerk-albigna.html",
  /** Comunità del Tremorgio */
  "1291": "https://www.regionetremorgio.ch/",
  /** ebs Energie, for the Glattalp */
  "1292": "https://www.glattalp.ch/",
  /** Luftseilbahn Obergschwend-Rigi-Burggeist */
  "1295": "https://www.rigi-burggeist.ch/",
  /** Nuova Carì */
  "1297": "https://cari.swiss/",
  /** Pradaschier */
  "1316": "https://pradaschier.ch/",
  /** Sportbahnen Kiental-Ramslauenen */
  "1361": "https://www.kiental-sesselbahn.ch/",
  /** Holzegg */
  "1377": "https://holzegg.ch/",
  /** Moosalp Bergbahnen */
  "1913": "https://www.moosalpregion.ch/",
};
