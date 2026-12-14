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
    "Datenschutzerklärung für Gipfelfenster. Keine Nutzerkonten, keine Cookies, nur anonyme Nutzungsstatistik.",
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
          oder dunkel) bleibt nur in Ihrem Browser. Diese Erklärung entspricht den Anforderungen des Schweizer
          Bundesgesetzes über den Datenschutz (nDSG), in Kraft seit 1. September 2023.
        </p>
      </section>

      <section>
        <h2>Verantwortliche Stelle</h2>
        <p>
          Verantwortlich für die Datenverarbeitung im Zusammenhang mit Gipfelfenster ist die Person, die diese Anwendung
          unter dem GitHub-Konto <ExternalLink href="https://github.com/weiligao">github.com/weiligao</ExternalLink>{" "}
          betreibt. Für alle datenschutzrelevanten Anfragen verwenden Sie bitte den{" "}
          <ExternalLink href={`${REPO}/issues`}>GitHub Issue Tracker</ExternalLink>.
        </p>
      </section>

      <section>
        <h2>Von uns selbst erhobene Daten</h2>
        <p>Gipfelfenster selbst erhebt, speichert oder verarbeitet keine der folgenden Daten:</p>
        <ul>
          <li>Namen, E-Mail-Adressen oder sonstige Kontoinformationen</li>
          <li>Ihre Suchen oder Filter auf unseren Servern</li>
          <li>Cookies zur Verfolgung oder Identifizierung</li>
        </ul>
        <p>
          Die Filter (Tag, Aktivität, Reisezeit, Schwierigkeit, Aufstieg, Dauer, Puffer, Abfahrts- und Ankunftszeit)
          werden als Teil der Seitenadresse übertragen, damit die passenden Touren angezeigt werden können.
          Gipfelfenster speichert sie nicht.
        </p>
        <p>
          Damit Ihre Filter beim nächsten Besuch wieder gelten, speichert Ihr Browser sie lokal (localStorage, Eintrag
          «filters»), ohne den Tag. Der Eintrag wird nie an uns oder Dritte übertragen und wird gelöscht, sobald Sie die
          Website-Daten in Ihrem Browser löschen.
        </p>
        <p>
          Wählen Sie in der Fusszeile unter «Darstellung» die Einstellung «Hell» oder «Dunkel», speichert Ihr Browser
          diese Wahl lokal (localStorage, Eintrag «theme»), damit sie beim nächsten Besuch gilt. Der Eintrag enthält nur
          «light» oder «dark», wird nie an uns oder Dritte übertragen und wird gelöscht, sobald Sie «Automatisch» wählen
          oder die Website-Daten in Ihrem Browser löschen. Ohne Ihre Wahl wird nichts gespeichert.
        </p>
      </section>

      <section>
        <h2>Hosting und Server-Logs (Vercel)</h2>
        <p>
          Diese Anwendung wird von <ExternalLink href="https://vercel.com">Vercel Inc.</ExternalLink> (650 California
          Street, San Francisco, CA 94108, USA) gehostet. Wie jeder Webhoster erfasst Vercel beim Abruf einer Seite
          automatisch Standard-Server-Logdaten. Dazu gehören IP-Adresse, Browsertyp, verweisende URL, die aufgerufene
          Adresse (mit den gewählten Filtern) sowie Datum und Uhrzeit des Zugriffs. Diese Verarbeitung stützt sich auf
          unser berechtigtes Interesse am Betrieb eines funktionalen und sicheren Dienstes (Art. 31 nDSG). Logdaten
          werden von Vercel gemäss deren eigenen Richtlinien aufbewahrt und unterliegen der{" "}
          <ExternalLink href="https://vercel.com/legal/privacy-policy">Datenschutzerklärung von Vercel</ExternalLink>.
        </p>
        <p>
          Der Tourenkatalog liegt in einer Datenbank bei <ExternalLink href="https://neon.com">Neon</ExternalLink>. Sie
          enthält nur Tourendaten und Haltestellen, keine Daten über Besucherinnen und Besucher.
        </p>
        <p>
          Gipfelfenster verwendet ausserdem <strong>Vercel Analytics</strong> und <strong>Vercel Speed Insights</strong>{" "}
          für Statistiken über Seitenaufrufe und Ladezeiten (Core Web Vitals). Übertragen werden die aufgerufene Seite
          ohne den Teil nach dem «?», also ohne Ihre Filter, dazu die verweisende Seite, Browser, Betriebssystem,
          Gerätetyp und das Land. Nach Vercels eigenen Angaben verwenden beide Dienste keine Cookies, speichern keine
          IP-Adressen und erkennen Besucherinnen und Besucher nur über einen Hashwert, der täglich wechselt (
          <ExternalLink href="https://vercel.com/docs/analytics/privacy-policy">Vercel Analytics</ExternalLink>,{" "}
          <ExternalLink href="https://vercel.com/docs/speed-insights/privacy-policy">
            Vercel Speed Insights
          </ExternalLink>
          ).
        </p>
      </section>

      <section>
        <h2>Internationale Datenübermittlung</h2>
        <p>
          Da Gipfelfenster auf Vercel gehostet wird, werden Server-Logdaten und die Daten von Vercel Analytics und Speed
          Insights in den USA verarbeitet. Vercel ist nach dem Swiss-U.S. Data Privacy Framework zertifiziert; die
          Schweiz anerkennt für Unternehmen mit dieser Zertifizierung seit dem 15. September 2024 einen angemessenen
          Datenschutz. Ergänzend setzt Vercel Standardvertragsklauseln (SCC) ein.
        </p>
      </section>

      <section>
        <h2>Datenquellen und Links</h2>
        <p>
          Die Touren stammen von <ExternalLink href="https://www.camptocamp.org">Camptocamp</ExternalLink>, die
          Haltestellen von <ExternalLink href="https://opentransportdata.swiss">opentransportdata.swiss</ExternalLink>.
          Gipfelfenster lädt diese Daten regelmässig auf eigenen Servern; Ihr Browser verbindet sich dafür nicht mit
          diesen Diensten. Erst wenn Sie einem Link zu Camptocamp folgen, gelten deren Datenschutzbestimmungen. Von
          Camptocamp übernimmt Gipfelfenster nur Angaben zu den Routen, keine Namen oder Konten von Autorinnen und
          Autoren und keine Tourenberichte.
        </p>
      </section>

      <section>
        <h2>Ihre Rechte</h2>
        <p>
          Das Schweizer Bundesgesetz über den Datenschutz gewährt Ihnen insbesondere das Recht auf Auskunft,
          Berichtigung und Löschung Ihrer Daten sowie das Recht, einer Verarbeitung zu widersprechen. Da Gipfelfenster
          selbst keine personenbezogenen Daten speichert, sind diese Rechte für Server-Logdaten und die Daten von Vercel
          Analytics und Speed Insights direkt bei Vercel geltend zu machen. Um uns zu kontaktieren, nutzen Sie den{" "}
          <ExternalLink href={`${REPO}/issues`}>GitHub Issue Tracker</ExternalLink>. Sie haben ausserdem das Recht, beim{" "}
          <ExternalLink href="https://www.edoeb.admin.ch">
            Eidgenössischen Datenschutz- und Öffentlichkeitsbeauftragten (EDÖB)
          </ExternalLink>{" "}
          Beschwerde einzureichen.
        </p>
      </section>
    </ContentPage>
  );
}
