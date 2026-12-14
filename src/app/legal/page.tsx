import { ContentPage } from "@/app/components/ContentPage";
import { ExternalLink } from "@/app/components/ExternalLink";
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
          Gipfelfenster macht Vorschläge und sagt nie, dass eine Tour sicher ist. Es schätzt nicht, wie lange eine Tour
          dauert. Reisezeiten und Fahrplanzeiten sind aus dem Fahrplan berechnet, ohne Verspätungen, und können von der
          Wirklichkeit abweichen. Prüfen Sie Lawinenbulletin, Wetter und Verhältnisse selbst, planen Sie mit offiziellen
          Quellen und entscheiden Sie vor Ort.
        </p>
      </section>

      <section>
        <h2>Keine Verbindung zu Datenquellen und Verbänden</h2>
        <p>
          Gipfelfenster ist ein unabhängiges Projekt. Es ist <strong>nicht</strong> mit Camptocamp, dem Schweizer
          Alpen-Club (SAC/CAS), opentransportdata.swiss, MeteoSchweiz, Open-Meteo oder swisstopo verbunden, von diesen
          unterstützt oder offiziell anerkannt. Die Schwierigkeitsskalen des SAC werden nur zur Einordnung verwendet.
        </p>
      </section>

      <section>
        <h2>Datenquellen und Lizenzen</h2>
        <ul>
          <li>
            Touren: <ExternalLink href="https://www.camptocamp.org">Camptocamp</ExternalLink>, Lizenz{" "}
            <ExternalLink href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</ExternalLink>. Jede Tour
            verlinkt ihre Quelle.
          </li>
          <li>
            Fahrplan und Haltestellen:{" "}
            <ExternalLink href="https://opentransportdata.swiss">opentransportdata.swiss</ExternalLink> (
            <ExternalLink href="https://opentransportdata.swiss/en/terms-of-use/">Nutzungsbedingungen</ExternalLink>).
          </li>
          <li>
            Wetterprognose: Modelle ICON-CH1 und ICON-CH2 von{" "}
            <ExternalLink href="https://www.meteoswiss.admin.ch">MeteoSchweiz</ExternalLink>, über{" "}
            <ExternalLink href="https://open-meteo.com">Open-Meteo</ExternalLink>, Lizenz{" "}
            <ExternalLink href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</ExternalLink>.
          </li>
          <li>
            Ortschaften für die Lokalprognose: Amtliches Ortschaftenverzeichnis, Quelle: Bundesamt für Landestopografie{" "}
            <ExternalLink href="https://www.swisstopo.admin.ch">swisstopo</ExternalLink> (
            <ExternalLink href="https://www.swisstopo.admin.ch/de/nutzungsbedingungen-kostenlose-geodaten-und-geodienste">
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
          Gipfelfenster wird &quot;wie besehen&quot; ohne jegliche Gewährleistung bereitgestellt. Der Autor übernimmt
          keine Haftung für Verluste, Schäden oder Unannehmlichkeiten, die aus der Nutzung dieser Anwendung oder dem
          Vertrauen auf die darin angezeigten Informationen entstehen. Bergtouren sind mit Risiken verbunden.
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
          Für rechtliche Anfragen oder zur Meldung von Problemen eröffnen Sie bitte ein Issue im{" "}
          <ExternalLink href={`${REPO}/issues`}>GitHub-Repository</ExternalLink>.
        </p>
      </section>
    </ContentPage>
  );
}
