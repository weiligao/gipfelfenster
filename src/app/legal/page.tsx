import Link from "next/link";
import { ContentPage } from "@/app/components/ContentPage";
import { ExternalLink } from "@/app/components/ExternalLink";
import { CALCULATIONS_PATH } from "@/app/components/WeatherDetails";
import { pageMetadata } from "@/app/seo";
import { getMessages } from "@/lib/i18n";

// A legal text in German only, like UtoTouren's: written here, not in the UI dictionary.

export const metadata = pageMetadata({
  path: "/legal",
  title: "Impressum",
  description: "Impressum für Gipfelfenster. Ein unabhängiges, nicht-kommerzielles Projekt.",
  noindex: true,
});

const REPO = "https://github.com/weiligao/gipfelfenster";

export default function LegalPage() {
  const messages = getMessages("de");
  return (
    <ContentPage messages={messages} title="Impressum" updated="Stand: Dezember 2026">
      <section>
        <h2>Über diese Anwendung</h2>
        <p>
          Gipfelfenster ist eine kostenlose, quelloffene, nicht-kommerzielle Webanwendung, die Ski- und
          Schneeschuhtouren in der Schweiz nach selbst gesetzten Grenzen filtert. Der Quellcode ist öffentlich verfügbar
          unter <ExternalLink href={REPO}>github.com/weiligao/gipfelfenster</ExternalLink>.
        </p>
      </section>

      <section>
        <h2>Keine Sicherheitsbeurteilung</h2>
        <p>
          Gipfelfenster macht Vorschläge und sagt nie, dass eine Tour sicher ist. Die Stufen gut, mittel und schlecht
          für Wetter und Verhältnisse sind berechnet: Gipfelfenster vergleicht Werte aus Prognosen und dem
          Lawinenbulletin mit Grenzwerten, die Faustregeln sind und nicht wissenschaftlich überprüft. Prognosen können
          falsch sein, und die Stufen kennen weder das Gelände noch die Steilheit der Hänge, die Schwierigkeit der Route
          oder deine Erfahrung. Wie Gipfelfenster rechnet, steht unter{" "}
          <Link
            href={CALCULATIONS_PATH}
            className="text-glacier-600 underline underline-offset-2 hover:text-glacier-800"
          >
            So rechnet Gipfelfenster
          </Link>
          .
        </p>
        <p>
          Gipfelfenster schätzt nicht, wie lange eine Tour dauert; Zeiten auf der Seite einer Tour sind die ihrer
          Quelle. Reisezeiten und Fahrplanzeiten sind aus dem Fahrplan berechnet, ohne Verspätungen, und können von der
          Wirklichkeit abweichen. Prüfe Lawinenbulletin, Wetter und Verhältnisse selbst, plane mit offiziellen Quellen
          und entscheide vor Ort.
        </p>
      </section>

      <section>
        <h2>Keine Verbindung zu Datenquellen</h2>
        <p>
          Gipfelfenster ist ein unabhängiges Projekt. Es ist <strong>nicht</strong> mit Camptocamp, dem ASTRA,
          SchweizMobil, dem SAC, opentransportdata.swiss, MeteoSchweiz, dem SLF, swisstopo oder anderen verwendeten
          Datenquellen verbunden, von diesen unterstützt oder offiziell anerkannt.
        </p>
      </section>

      <section>
        <h2>Datenquellen und Lizenzen</h2>
        <ul>
          <li>
            <strong>
              <ExternalLink href="https://www.camptocamp.org">Camptocamp</ExternalLink>:
            </strong>{" "}
            Touren und Websites von Hütten, Lizenz{" "}
            <ExternalLink href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</ExternalLink>; jede Tour
            verlinkt ihre Quelle. Tourenberichte, Lizenz{" "}
            <ExternalLink href="https://creativecommons.org/licenses/by-nc-nd/3.0/">CC BY-NC-ND 3.0</ExternalLink>:
            gezeigt werden nur Datum, Schwierigkeit und Bewertung der Verhältnisse; jeder Bericht ist verlinkt, dort
            stehen auch die Verfassenden.
          </li>
          <li>
            <strong>
              <ExternalLink href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</ExternalLink>:
            </strong>{" "}
            Websites von Hütten, Gasthäusern und Bergbahnen, Lizenz{" "}
            <ExternalLink href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL 1.0</ExternalLink>. Für diese
            Websites sind ihre Betreiber verantwortlich.
          </li>
          <li>
            <strong>
              Bundesamt für Strassen <ExternalLink href="https://www.astra.admin.ch">ASTRA</ExternalLink>:
            </strong>{" "}
            <ExternalLink href="https://www.geocat.ch/geonetwork/srv/ger/catalog.search#/metadata/d4f1ebde-f999-4c56-b4a5-7ec8720a4052">
              Mountainbikeland Schweiz
            </ExternalLink>
            ,{" "}
            <ExternalLink href="https://www.geocat.ch/geonetwork/srv/ger/catalog.search#/metadata/95638869-ef86-4e95-ae60-20e84e8dca8c">
              Wanderland Schweiz
            </ExternalLink>
            ,{" "}
            <ExternalLink href="https://www.geocat.ch/geonetwork/srv/ger/catalog.search#/metadata/90eafb62-2eb1-4739-a42e-8c5c68f8cd8b">
              Schneeschuhwandern
            </ExternalLink>{" "}
            und{" "}
            <ExternalLink href="https://www.geocat.ch/geonetwork/srv/ger/catalog.search#/metadata/474c22a1-ad98-4c65-a9b5-b64ae64c3a97">
              Winterwandern
            </ExternalLink>
            , die signalisierten Mountainbike-, Wander-, Schneeschuh- und Winterwanderrouten (Daten von ASTRA und
            Kantonen); Open Government Data,{" "}
            <ExternalLink href="https://opendata.swiss/de/terms-of-use#terms_by">
              freie Nutzung mit Quellenangabe
            </ExternalLink>
            . Jede Tour verlinkt ihre Seite bei SchweizMobil oder, wo es keine gibt, die Karte von swisstopo. Dazu die{" "}
            <ExternalLink href="https://www.geocat.ch/geonetwork/srv/ger/catalog.search#/metadata/b440815a-07e5-48db-959d-cb2ca4458f3a">
              Sperrungen auf Wanderwegen
            </ExternalLink>{" "}
            und{" "}
            <ExternalLink href="https://www.geocat.ch/geonetwork/srv/ger/catalog.search#/metadata/fa5f0dfb-162f-4b83-828c-7b880ad5e972">
              auf Mountainbikerouten
            </ExternalLink>{" "}
            (Daten von ASTRA und Kantonen, gleiche Bedingungen).
          </li>
          <li>
            <strong>
              <ExternalLink href="https://www.armee.ch">Schweizer Armee</ExternalLink>:
            </strong>{" "}
            <ExternalLink href="https://www.geocat.ch/geonetwork/srv/ger/catalog.search#/metadata/49b2cd7e-8513-4c8f-b3e6-ca8cd922b1cc">
              Schiessanzeigen und Gefahrenzonen
            </ExternalLink>
            ; Open Government Data,{" "}
            <ExternalLink href="https://opendata.swiss/de/terms-of-use#terms_by">
              freie Nutzung mit Quellenangabe
            </ExternalLink>
            .
          </li>
          <li>
            <strong>
              <ExternalLink href="https://www.meteoswiss.admin.ch">MeteoSchweiz</ExternalLink>:
            </strong>{" "}
            Wetterprognose (Modelle ICON-CH1 und ICON-CH2), gemessene Schneehöhe und die Lokalprognose-Punkte für
            Gipfel, Pässe und Hütten; Open Government Data, Lizenz{" "}
            <ExternalLink href="https://opendatadocs.meteoswiss.ch/general/terms-of-use">CC BY 4.0</ExternalLink>.
          </li>
          <li>
            <strong>
              WSL-Institut für Schnee- und Lawinenforschung <ExternalLink href="https://www.slf.ch">SLF</ExternalLink>:
            </strong>{" "}
            Lawinenbulletin und gemessene Schneehöhe, Lizenz{" "}
            <ExternalLink href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</ExternalLink>.
          </li>
          <li>
            <strong>
              <ExternalLink href="https://opentransportdata.swiss">opentransportdata.swiss</ExternalLink>:
            </strong>{" "}
            Fahrplan, Haltestellen und Websites von Bergbahnen (
            <ExternalLink href="https://opentransportdata.swiss/en/terms-of-use/">Nutzungsbedingungen</ExternalLink>).
          </li>
          <li>
            <strong>
              Bundesamt für Verkehr <ExternalLink href="https://www.bav.admin.ch">BAV</ExternalLink>:
            </strong>{" "}
            Haltestellen des öffentlichen Verkehrs, auch solche ohne Fahrplandaten, und die Betreiber der Bergbahnen (
            <ExternalLink href="https://opendata.swiss/terms-of-use/#terms_by">Nutzungsbedingungen</ExternalLink>
            ).
          </li>
          <li>
            <strong>
              Bundesamt für Landestopografie{" "}
              <ExternalLink href="https://www.swisstopo.admin.ch">swisstopo</ExternalLink>:
            </strong>{" "}
            Ski- und Schneeschuhrouten, erarbeitet mit dem Schweizer Alpen-Club SAC (jede Tour verlinkt ihre Seite im
            SAC-Tourenportal), Höhenmodell DHM25, Namen von Gipfeln, Pässen, Hütten, Haltestellen und Fluren
            (swissNAMES3D), Links zu den Hüttenseiten des SAC, Landeskarte (Sommer und Winter), Hangneigungsklassen ab
            30°, Wanderwege (swissTLM3D) und Amtliches Ortschaftenverzeichnis für die Lokalprognose (
            <ExternalLink href="https://www.swisstopo.admin.ch/de/nutzungsbedingungen-kostenlose-geodaten-und-geodienste">
              Nutzungsbedingungen
            </ExternalLink>
            ).
          </li>
          <li>
            <strong>
              Bundesamt für Umwelt <ExternalLink href="https://www.bafu.admin.ch">BAFU</ExternalLink> und Kantone:
            </strong>{" "}
            <ExternalLink href="https://www.geocat.ch/geonetwork/srv/ger/catalog.search#/metadata/4a0c8bc7-89d1-484e-a34a-454a31267c41">
              Wildruhezonen
            </ExternalLink>{" "}
            und{" "}
            <ExternalLink href="https://www.geocat.ch/geonetwork/srv/ger/catalog.search#/metadata/35f25047-ea29-4422-9497-3dac46e00eb9">
              eidgenössische Jagdbanngebiete
            </ExternalLink>{" "}
            als Kartenebene und auf den Seiten der Touren, dort ohne die Wildruhezonen einiger Kantone, über die
            Geodienste des Bundes (
            <ExternalLink href="https://www.geo.admin.ch/de/allgemeine-nutzungsbedingungen-bgdi">
              Nutzungsbedingungen
            </ExternalLink>
            ).
          </li>
        </ul>
        <p>Gipfelfenster übernimmt keine Gewähr für die Richtigkeit, Vollständigkeit oder Aktualität der Daten.</p>
      </section>

      <section>
        <h2>Nicht-kommerzielle Nutzung</h2>
        <p>
          Diese Anwendung ist vollständig nicht-kommerziell. Sie erzielt keine Einnahmen, verkauft keine Daten an Dritte
          und enthält keine Werbung.
        </p>
      </section>

      <section>
        <h2>Haftungsausschluss</h2>
        <p>
          Gipfelfenster wird «wie besehen» ohne jegliche Gewährleistung bereitgestellt. Der Autor übernimmt, soweit
          gesetzlich zulässig, keine Haftung für Verluste, Schäden oder Unannehmlichkeiten, die aus der Nutzung dieser
          Anwendung oder dem Vertrauen auf die darin angezeigten Informationen entstehen. Bergtouren sind mit Risiken
          verbunden.
        </p>
      </section>

      <section>
        <h2>Open-Source-Lizenz</h2>
        <p>
          Gipfelfenster steht unter der <ExternalLink href={`${REPO}/blob/main/LICENSE`}>MIT-Lizenz</ExternalLink>.
        </p>
      </section>

      <section>
        <h2>Anwendbares Recht und Gerichtsstand</h2>
        <p>
          Diese Bedingungen und allfällige Streitigkeiten aus der Nutzung dieser Anwendung unterliegen ausschliesslich
          Schweizer Recht unter Ausschluss der Kollisionsnormen. Ausschliesslicher Gerichtsstand ist, soweit gesetzlich
          zulässig, Zürich, Schweiz.
        </p>
      </section>

      <section>
        <h2>Kontakt</h2>
        <p>
          Für rechtliche Anfragen oder zur Meldung von Problemen eröffne bitte ein Issue im{" "}
          <ExternalLink href={`${REPO}/issues`}>GitHub-Repository</ExternalLink>.
        </p>
      </section>
    </ContentPage>
  );
}
