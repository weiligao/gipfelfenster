import Link from "next/link";
import { ContentPage } from "@/app/components/ContentPage";
import { ExternalLink } from "@/app/components/ExternalLink";
import { pageMetadata } from "@/app/seo";
import { getMessages } from "@/lib/i18n";

// A legal text in German only, like UtoTouren's: written here, not in the UI dictionary.
// Update it in the same PR whenever what is collected, stored or sent changes.

export const metadata = pageMetadata({
  path: "/privacy",
  title: "Datenschutz",
  description:
    "Datenschutzerklärung für Gipfelfenster. Keine Nutzerkonten, minimale Datenerhebung. Gehostet auf Vercel mit anonymisierten Analysen.",
  noindex: true,
});

const REPO = "https://github.com/weiligao/gipfelfenster";

export default function PrivacyPage() {
  const messages = getMessages("de");
  return (
    <ContentPage messages={messages} title="Datenschutzerklärung" updated="Stand: Dezember 2026">
      <section>
        <h2>Überblick</h2>
        <p>
          Gipfelfenster ist eine kostenlose, nicht-kommerzielle Webanwendung. Sie kommt ohne Nutzerkonten und Cookies
          aus, erhebt nur anonyme Nutzungsstatistik und speichert keine personenbezogenen Daten über ihre Nutzerinnen
          und Nutzer. Die gewählten Filter stehen nur in der Adresse (URL) der Seite; eine gewählte Darstellung (hell
          oder dunkel) bleibt nur in deinem Browser. Diese Erklärung entspricht den Anforderungen des Schweizer
          Bundesgesetzes über den Datenschutz (nDSG), in Kraft seit 1. September 2023.
        </p>
      </section>

      <section>
        <h2>Verantwortliche Stelle</h2>
        <p>
          Verantwortlich für die Datenverarbeitung im Zusammenhang mit Gipfelfenster ist die Person, die diese Anwendung
          unter dem GitHub-Konto <ExternalLink href="https://github.com/weiligao">github.com/weiligao</ExternalLink>{" "}
          betreibt. Für alle datenschutzrelevanten Anfragen verwende bitte den{" "}
          <ExternalLink href={`${REPO}/issues`}>GitHub Issue Tracker</ExternalLink>.
        </p>
      </section>

      <section>
        <h2>Von uns selbst erhobene Daten</h2>
        <p>Gipfelfenster selbst erhebt, speichert oder verarbeitet keine der folgenden Daten:</p>
        <ul>
          <li>Namen, E-Mail-Adressen oder sonstige Kontoinformationen</li>
          <li>Deine Suchen oder Filter auf unseren Servern</li>
          <li>Cookies zur Verfolgung oder Identifizierung</li>
        </ul>
        <p>
          Die Filter (Datum, Starthaltestelle, Aktivität, Reisezeit, Schwierigkeit, Aufstieg, Abstieg, Sortierung) und
          der Text, nach dem du Touren durchsuchst, werden als Teil der Seitenadresse übertragen, und beim Laden
          weiterer Touren oder der Karte an unseren Server, damit die passenden Touren angezeigt werden können.
          Gipfelfenster speichert sie nicht. Eine gewählte Starthaltestelle verrät ungefähr, wo du wohnst: Der Server
          braucht sie nur, um die Reisezeiten ab ihr zu berechnen. Zwischenergebnisse dazu bleiben im Arbeitsspeicher,
          ohne Bezug zu dir, bis die Reisezeiten der übernächsten Nacht gelten. Während du eine Haltestelle eintippst,
          schickt dein Browser die getippten Buchstaben an unseren Server, der passende Haltestellen vorschlägt. Die
          Vorschläge zu denselben Buchstaben speichert Vercel bis zu einem Tag zwischen, ohne Bezug zu dir. Zoomst du in
          die Karte, lädt dein Browser die Routen der Gegend in Kacheln von rund 27 km Breite von unserem Server. Auch
          diese speichert Vercel bis zu einem Tag zwischen, ohne Bezug zu dir.
        </p>
        <p>
          Damit deine Filter beim nächsten Besuch wieder gelten, speichert dein Browser sie lokal (localStorage, Eintrag
          «filters»), ohne den Tag und den Suchtext. Der Eintrag wird nie an uns oder Dritte übertragen und wird
          gelöscht, sobald du die Website-Daten in deinem Browser löschst.
        </p>
        <p>
          Wählst du in der Fusszeile unter «Darstellung» die Einstellung «Hell» oder «Dunkel», speichert dein Browser
          diese Wahl lokal (localStorage, Eintrag «theme»), damit sie beim nächsten Besuch gilt. Der Eintrag enthält nur
          «light» oder «dark», wird nie an uns oder Dritte übertragen und wird gelöscht, sobald du «Automatisch» wählst
          oder die Website-Daten in deinem Browser löschst. Ohne deine Wahl wird nichts gespeichert.
        </p>
      </section>

      <section>
        <h2>MCP-Schnittstelle für KI-Assistenten</h2>
        <p>
          Über die{" "}
          <Link href="/mcp" className="text-glacier-600 underline underline-offset-2 hover:text-glacier-800">
            MCP-Schnittstelle
          </Link>{" "}
          kann ein KI-Assistent Touren suchen, wenn du ihn damit verbindest. Er schickt dabei nur die Suchangaben an
          unseren Server, zum Beispiel Tag, Tourenart, Starthaltestelle und Suchtext, nicht dein Gespräch. Gipfelfenster
          behandelt sie wie die Filter der Website und speichert sie nicht. Anders als bei der Website stehen sie nicht
          in der aufgerufenen Adresse und damit nicht in den Server-Logs. Die Anfrage kommt je nach Assistent von dessen
          Anbieter oder von deinem Gerät. Für das, was du dem Assistenten schreibst, gilt die Datenschutzerklärung
          seines Anbieters.
        </p>
      </section>

      <section>
        <h2>Hosting und Server-Logs (Vercel)</h2>
        <p>
          Diese Anwendung wird von <ExternalLink href="https://vercel.com">Vercel Inc.</ExternalLink> (650 California
          Street, San Francisco, CA 94108, USA) gehostet. Wie jeder Webhoster erfasst Vercel beim Abruf einer Seite
          automatisch Standard-Server-Logdaten. Dazu gehören IP-Adresse, Browsertyp, verweisende URL, die aufgerufene
          Adresse (mit den gewählten Filtern und dem Suchtext) sowie Datum und Uhrzeit des Zugriffs. Diese Verarbeitung
          stützt sich auf unser berechtigtes Interesse am Betrieb eines funktionalen und sicheren Dienstes (Art. 31
          nDSG). Logdaten werden von Vercel gemäss deren eigenen Richtlinien aufbewahrt und unterliegen der{" "}
          <ExternalLink href="https://vercel.com/legal/privacy-policy">Datenschutzerklärung von Vercel</ExternalLink>.
        </p>
        <p>
          Der Tourenkatalog liegt in einer Datenbank bei <ExternalLink href="https://neon.com">Neon</ExternalLink>. Sie
          enthält nur Tourendaten und Haltestellen, keine Daten über Besucherinnen und Besucher.
        </p>
        <p>
          Gipfelfenster verwendet ausserdem <strong>Vercel Analytics</strong> und <strong>Vercel Speed Insights</strong>
          , um aggregierte, anonymisierte Nutzungsdaten zu erheben, darunter Seitenaufrufe, allgemeine geografische
          Regionen sowie Core-Web-Vitals-Metriken zur Leistungsüberwachung. Dein Suchtext wird nicht mitgeschickt. Diese
          Dienste verwenden keine Cookies, erheben keine personenbezogenen Daten und ermöglichen keine Identifizierung
          einzelner Nutzer.
        </p>
      </section>

      <section>
        <h2>Internationale Datenübermittlung</h2>
        <p>
          Da Gipfelfenster auf Vercel gehostet wird, werden Server-Logdaten in den USA verarbeitet. Vercel ist nach dem
          Swiss-U.S. Data Privacy Framework zertifiziert; die Schweiz anerkennt für Unternehmen mit dieser
          Zertifizierung seit dem 15. September 2024 einen angemessenen Datenschutz. Ergänzend setzt Vercel
          Standardvertragsklauseln (SCC) ein.
        </p>
      </section>

      <section>
        <h2>Karte (swisstopo)</h2>
        <p>
          Wenn du die Ansicht «Karte» oder die Seite einer Tour öffnest, lädt dein Browser die Kartenbilder direkt vom
          Bundesamt für Landestopografie <ExternalLink href="https://www.swisstopo.admin.ch">swisstopo</ExternalLink>.
          Swisstopo erfährt dabei wie bei jedem Abruf einer Website deine IP-Adresse, deinen Browsertyp und dass die
          Anfrage von Gipfelfenster kommt, und zusätzlich, welchen Kartenausschnitt du anschaust und welche Kartenebenen
          (Hangneigung, Wander- und Winterwanderwege, Ski- und Schneeschuhrouten, Wildruhezonen) du einblendest. Deine
          Filter und deine Starthaltestelle erfährt swisstopo nicht. In der Liste findet kein solcher Abruf statt. Es
          gilt die{" "}
          <ExternalLink href="https://www.swisstopo.admin.ch/de/rechtliches">
            Datenschutzerklärung von swisstopo
          </ExternalLink>
          .
        </p>
      </section>

      <section>
        <h2>Datenquellen und Links</h2>
        <p>
          Die Touren stammen von <ExternalLink href="https://www.camptocamp.org">Camptocamp</ExternalLink>, vom
          Bundesamt für Strassen (ASTRA, Mountainbikeland und Wanderland Schweiz, Schneeschuh- und Winterwanderrouten)
          sowie von swisstopo und dem SAC, die Haltestellen von{" "}
          <ExternalLink href="https://opentransportdata.swiss">opentransportdata.swiss</ExternalLink> und vom Bundesamt
          für Verkehr, die Links zu Hütten, Gasthäusern und Bergbahnen von OpenStreetMap, Camptocamp, swisstopo,
          opentransportdata.swiss und dem Bundesamt für Verkehr, die Wetterprognose von MeteoSchweiz, das
          Lawinenbulletin vom SLF und die gemessene Schneehöhe von Messstationen des SLF und von MeteoSchweiz. Vom ASTRA
          stammen auch die Sperrungen auf Wanderwegen und Mountainbikerouten; Telefonnummern und E-Mail-Adressen in
          deren Texten lässt Gipfelfenster weg. Von der Schweizer Armee stammen die Schiessanzeigen, ohne die
          Kontaktangaben, vom Bundesamt für Umwelt und den Kantonen die Wildruhezonen und Jagdbanngebiete. Gipfelfenster
          lädt diese Daten regelmässig auf eigenen Servern; dein Browser verbindet sich dafür nicht mit diesen Diensten,
          und sie erhalten nichts über dich. Erst wenn du einem Link folgst, etwa zu Camptocamp, zu SchweizMobil, zur
          Karte von swisstopo, zum SAC-Tourenportal, zur Prognose von MeteoSchweiz, zum Lawinenbulletin des SLF, zur
          Website einer Hütte oder zu einer Messstation, gelten deren Datenschutzbestimmungen. Mit «Teilen» gibst du
          einen Link zur Seite weiter, der den Tag und deine gewählte Starthaltestelle enthält. Eine App erhält ihn
          erst, wenn du sie im Dialog deines Geräts auswählst. Von Camptocamp übernimmt Gipfelfenster Angaben zu den
          Routen und aus den Tourenberichten nur Datum, Schwierigkeit und Bewertung der Verhältnisse; keine Namen oder
          Konten von Autorinnen und Autoren, keine Texte und keine Bilder.
        </p>
      </section>

      <section>
        <h2>Deine Rechte</h2>
        <p>
          Das Schweizer Bundesgesetz über den Datenschutz gewährt dir insbesondere das Recht auf Auskunft, Berichtigung
          und Löschung deiner Daten sowie das Recht, einer Verarbeitung zu widersprechen. Da Gipfelfenster selbst keine
          personenbezogenen Daten speichert, sind diese Rechte für Server-Logdaten direkt bei Vercel geltend zu machen.
          Um uns zu kontaktieren, nutze den <ExternalLink href={`${REPO}/issues`}>GitHub Issue Tracker</ExternalLink>.
          Du hast ausserdem das Recht, beim{" "}
          <ExternalLink href="https://www.edoeb.admin.ch">
            Eidgenössischen Datenschutz- und Öffentlichkeitsbeauftragten (EDÖB)
          </ExternalLink>{" "}
          Beschwerde einzureichen.
        </p>
      </section>
    </ContentPage>
  );
}
