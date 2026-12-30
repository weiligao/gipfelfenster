import Link from "next/link";
import { ContentPage } from "@/app/components/ContentPage";
import { ExternalLink } from "@/app/components/ExternalLink";
import { pageLocale } from "@/app/page-locale";
import { pageMetadata } from "@/app/seo";
import { getMessages } from "@/lib/i18n";
import { DEFAULT_LOCALE, localePath } from "@/lib/i18n/locale";

// A legal text in German only, like UtoTouren's: written here, not in the UI dictionary.
// Update it in the same PR whenever what is collected, stored or sent changes.

export async function generateMetadata() {
  await pageLocale();
  return pageMetadata({
    // The text is the same below every language: the German address is the one to show.
    locale: DEFAULT_LOCALE,
    path: "/privacy",
    title: "Datenschutz",
    description:
      "Datenschutzerklärung für Gipfelfenster. Minimale Datenerhebung, freiwilliges Konto ohne Namen und E-Mail-Adresse. Gehostet auf Vercel mit anonymisierten Analysen.",
    noindex: true,
  });
}

const REPO = "https://github.com/weiligao/gipfelfenster";

export default async function PrivacyPage() {
  const messages = getMessages(await pageLocale());
  return (
    <ContentPage messages={messages} title="Datenschutzerklärung" updated="Stand: Dezember 2026" germanOnly>
      <section>
        <h2>Überblick</h2>
        <p>
          Gipfelfenster ist kostenlos und nicht-kommerziell. Über dich speichern wir nur kurzlebige, pseudonymisierte
          Zähler zur Begrenzung von Anfragen und, wenn du eines anlegst, dein Konto mit deinen Favoriten und
          ausgeblendeten Touren, ohne Namen und E-Mail-Adresse. Es gilt das Schweizer Datenschutzgesetz (nDSG).
        </p>
      </section>

      <section>
        <h2>Verantwortliche Stelle</h2>
        <p>
          Verantwortlich ist die Person, die Gipfelfenster unter dem GitHub-Konto{" "}
          <ExternalLink href="https://github.com/weiligao">github.com/weiligao</ExternalLink> betreibt. Anfragen zum
          Datenschutz nimmt der <ExternalLink href={`${REPO}/issues`}>GitHub Issue Tracker</ExternalLink> entgegen.
        </p>
      </section>

      <section>
        <h2>Von uns selbst erhobene Daten</h2>
        <p>Gipfelfenster erhebt und speichert nicht:</p>
        <ul>
          <li>Namen oder E-Mail-Adressen</li>
          <li>Suchen, Filter oder Nutzungsverlauf auf unseren Servern</li>
          <li>Cookies, die dich verfolgen oder der Werbung dienen</li>
        </ul>
        <p>
          Dein Browser speichert lokal (localStorage), was beim nächsten Besuch noch gelten soll. Es wird nie an uns
          oder Dritte übertragen und verschwindet, wenn du die Website-Daten löschst:
        </p>
        <ul>
          <li>
            <strong>Filter:</strong> «filters», ohne den Tag und den Suchtext.
          </li>
          <li>
            <strong>Darstellung:</strong> «theme» mit «light» oder «dark», wenn du «Hell» oder «Dunkel» wählst.
            «Automatisch» löscht den Eintrag.
          </li>
          <li>
            <strong>Sprachhinweis:</strong> «language-suggestion» mit «dismissed», wenn du den Hinweis auf eine andere
            Sprachversion ausblendest oder die Sprache wechselst. Er richtet sich nach den Sprachen, die dein Browser
            mitteilt; diese werden weder gespeichert noch übertragen.
          </li>
          <li>
            <strong>Einführung:</strong> «intro» mit «seen», sobald du sie geschlossen hast.
          </li>
        </ul>
        <p>
          Filter und Suchtext stehen in der Adresse der Seite. Unser Server braucht sie, um passende Touren zu finden,
          und speichert sie nicht. Ausserdem erhält er:
        </p>
        <ul>
          <li>
            <strong>Starthaltestelle:</strong> Sie verrät ungefähr, wo du wohnst, und dient nur dazu, die Reisezeiten zu
            berechnen. Zwischenergebnisse bleiben ohne Bezug zu dir im Arbeitsspeicher, bis die Reisezeiten der
            übernächsten Nacht gelten.
          </li>
          <li>
            <strong>Haltestellensuche:</strong> die getippten Buchstaben. Vercel speichert die Vorschläge dazu bis zu
            einem Tag, ohne Bezug zu dir.
          </li>
          <li>
            <strong>Karte:</strong> beim Hineinzoomen die Gegend, in Kacheln von rund 27 km Breite. Auch deren Routen
            speichert Vercel bis zu einem Tag, ohne Bezug zu dir.
          </li>
        </ul>
      </section>

      <section>
        <h2>Konto und Anmeldung</h2>
        <p>
          Ein Konto ist freiwillig. Damit hast du deine Favoriten und ausgeblendeten Touren auf allen deinen Geräten. Du
          meldest dich mit einem Passkey oder mit Google an. Wir speichern dafür bei{" "}
          <ExternalLink href="https://upstash.com">Upstash</ExternalLink>:
        </p>
        <ul>
          <li>
            <strong>Konto:</strong> eine zufällige Kennung und den Zeitpunkt der Erstellung.
          </li>
          <li>
            <strong>Passkeys:</strong> je Passkey den öffentlichen Schlüssel, einen Zähler, die vom Gerät gemeldeten
            Verbindungsarten (z. B. «internal») und den Zeitpunkt, zu dem du ihn hinzugefügt hast. Der private Schlüssel
            und deine Gesichts- oder Fingerabdruckdaten bleiben auf deinem Gerät oder in deinem Passwortmanager.
          </li>
          <li>
            <strong>Google:</strong> einen mit einem geheimen Schlüssel gebildeten Hashwert (HMAC-SHA-256) der
            Kennnummer deines Google-Kontos, nie die Kennnummer selbst. Name, E-Mail-Adresse und Profilbild fragen wir
            nicht an.
          </li>
          <li>
            <strong>Favoriten und ausgeblendete Touren:</strong> je Tour unsere Nummer, Quelle, Nummer bei der Quelle,
            Tourenart und Titel.
          </li>
          <li>
            <strong>Sitzungen:</strong> je angemeldetem Browser einen Hashwert (SHA-256) des Sitzungsschlüssels.
          </li>
        </ul>
        <p>
          Die Anmeldung braucht das Cookie «__Host-session» und kurz «__Host-webauthn» (höchstens 5 Minuten) oder
          «__Host-google» (höchstens 10 Minuten). Sie dienen weder der Verfolgung noch der Werbung.
        </p>
        <p>
          Eine Sitzung endet, wenn du dich abmeldest, spätestens 180 Tage nach ihrer letzten Nutzung. Dein Konto löschen
          wir 2 Jahre nach seiner letzten Nutzung. Auf der Seite{" "}
          <Link
            href={localePath(messages.locale, "/account")}
            className="text-glacier-600 underline underline-offset-2 hover:text-glacier-800"
          >
            Konto
          </Link>{" "}
          kannst du es jederzeit selbst löschen: Dann sind alle Angaben sofort gelöscht, und du bist überall abgemeldet.
          Wir bearbeiten diese Angaben nur, um dir das Konto bereitzustellen.
        </p>
        <p>
          Wählst du «Mit Google anmelden», erfährt Google, dass du dich bei Gipfelfenster anmeldest. Es gilt die{" "}
          <ExternalLink href="https://policies.google.com/privacy">Datenschutzerklärung von Google</ExternalLink>.
          Passkeys funktionieren ohne Dritte. Ob dein Gerät nach PIN, Fingerabdruck oder Gesicht fragt, entscheidet es
          selbst; Gipfelfenster verlangt es nicht.
        </p>
      </section>

      <section>
        <h2>Anfragebegrenzung</h2>
        <p>
          Gegen Missbrauch begrenzen wir die Anfragen pro Client an die Anmeldung und dein Konto (z. B. deine
          Favoriten). Dazu speichern wir bei Upstash für höchstens etwa zwei Minuten einen Zähler mit einem Hashwert der
          IP-Adresse (HMAC-SHA-256 mit geheimem Schlüssel), nie die IP-Adresse selbst. Grundlage ist unser berechtigtes
          Interesse am Schutz des Dienstes (Art. 31 nDSG).
        </p>
      </section>

      <section>
        <h2>MCP-Schnittstelle für KI-Assistenten</h2>
        <p>
          Ein KI-Assistent, den du mit der{" "}
          <Link
            href={localePath(messages.locale, "/mcp")}
            className="text-glacier-600 underline underline-offset-2 hover:text-glacier-800"
          >
            MCP-Schnittstelle
          </Link>{" "}
          verbindest, schickt uns nur die Suchangaben, zum Beispiel Tag, Tourenart, Starthaltestelle und Suchtext, nicht
          dein Gespräch. Wir speichern sie nicht, und sie stehen nicht in den Server-Logs. Die Anfrage kommt vom
          Anbieter des Assistenten oder von deinem Gerät. Was du dem Assistenten schreibst, unterliegt den Bestimmungen
          seines Anbieters.
        </p>
      </section>

      <section>
        <h2>Hosting und Server-Logs (Vercel)</h2>
        <p>
          Gipfelfenster läuft bei <ExternalLink href="https://vercel.com">Vercel Inc.</ExternalLink> (650 California
          Street, San Francisco, CA 94108, USA). Vercel erfasst bei jedem Abruf Logdaten: IP-Adresse, Browsertyp,
          verweisende URL, aufgerufene Adresse (mit Filtern und Suchtext), Datum und Uhrzeit. Grundlage ist unser
          berechtigtes Interesse an einem funktionierenden und sicheren Dienst (Art. 31 nDSG). Vercel bewahrt sie nach
          eigenen Richtlinien auf; es gilt die{" "}
          <ExternalLink href="https://vercel.com/legal/privacy-policy">Datenschutzerklärung von Vercel</ExternalLink>.
        </p>
        <p>
          Die Datenbank bei <ExternalLink href="https://neon.com">Neon</ExternalLink> enthält nur Tourendaten und
          Haltestellen, keine Daten über dich.
        </p>
        <p>
          <strong>Vercel Analytics</strong> und <strong>Vercel Speed Insights</strong> erheben zusammengefasste,
          anonymisierte Nutzungsdaten, darunter Seitenaufrufe, ungefähre Region und Ladezeiten (Core Web Vitals). Sie
          verwenden keine Cookies, erheben keine Personendaten und identifizieren niemanden. Dein Suchtext und der
          Filter «Hindernisfrei» werden nicht mitgeschickt.
        </p>
      </section>

      <section>
        <h2>Internationale Datenübermittlung</h2>
        <p>
          Vercel verarbeitet die Logdaten in den USA. Es ist nach dem Swiss-U.S. Data Privacy Framework zertifiziert,
          das die Schweiz seit dem 15. September 2024 als angemessenen Datenschutz anerkennt, und setzt ergänzend
          Standardvertragsklauseln (SCC) ein.
        </p>
        <p>
          Die Datenbank für die Konten und die Anfragebegrenzung betreibt Upstash in Frankfurt am Main. Deutschland
          bietet nach Schweizer Recht einen angemessenen Datenschutz (Anhang 1 der Datenschutzverordnung, DSV). Es gilt
          die <ExternalLink href="https://upstash.com/trust/privacy">Datenschutzerklärung von Upstash</ExternalLink>.
        </p>
        <p>
          Meldest du dich mit Google an, übermittelt Google LLC (USA) die Kennnummer deines Google-Kontos an unseren
          Server bei Vercel. Auch Google LLC ist nach dem Swiss-U.S. Data Privacy Framework zertifiziert.
        </p>
      </section>

      <section>
        <h2>Karte (swisstopo)</h2>
        <p>
          Öffnest du die Karte oder die Seite einer Tour, lädt dein Browser die Kartenbilder direkt vom Bundesamt für
          Landestopografie <ExternalLink href="https://www.swisstopo.admin.ch">swisstopo</ExternalLink>. Swisstopo
          erfährt dabei deine IP-Adresse, deinen Browsertyp, dass die Anfrage von Gipfelfenster kommt, den
          Kartenausschnitt und die eingeblendeten Kartenebenen (Hangneigung, Wander- und Winterwanderwege, Ski- und
          Schneeschuhrouten, Wildruhezonen), aber nicht deine Filter oder deine Starthaltestelle. Die Liste lädt nichts
          von swisstopo. Es gilt die{" "}
          <ExternalLink href="https://www.swisstopo.admin.ch/de/rechtliches">
            Datenschutzerklärung von swisstopo
          </ExternalLink>
          .
        </p>
      </section>

      <section>
        <h2>Datenquellen und Links</h2>
        <p>
          Gipfelfenster lädt die Daten seiner{" "}
          <Link
            href={localePath(messages.locale, "/legal")}
            className="text-glacier-600 underline underline-offset-2 hover:text-glacier-800"
          >
            Quellen
          </Link>{" "}
          auf eigenen Servern. Dein Browser verbindet sich dafür nicht mit ihnen, und sie erfahren nichts über dich.
          Folgst du einem Link, gilt der Datenschutz der verlinkten Seite.
        </p>
        <ul>
          <li>
            <strong>Camptocamp:</strong> Wir übernehmen Angaben zu den Routen und aus Tourenberichten nur Datum,
            Schwierigkeit und Bewertung der Verhältnisse, keine Namen, Konten, Texte oder Bilder.
          </li>
          <li>
            <strong>Sperrungen und Schiessanzeigen:</strong> ohne Telefonnummern, E-Mail-Adressen und andere
            Kontaktangaben.
          </li>
          <li>
            <strong>Teilen:</strong> Der Link enthält den Tag und deine Starthaltestelle. Eine App erhält ihn erst, wenn
            du sie auswählst.
          </li>
        </ul>
      </section>

      <section>
        <h2>Deine Rechte</h2>
        <p>
          Nach dem nDSG hast du das Recht auf Auskunft, Berichtigung und Löschung deiner Daten, auf Einschränkung ihrer
          Bearbeitung und auf Widerspruch. Dein Konto kannst du auf der Seite{" "}
          <Link
            href={localePath(messages.locale, "/account")}
            className="text-glacier-600 underline underline-offset-2 hover:text-glacier-800"
          >
            Konto
          </Link>{" "}
          selbst löschen; weitere Angaben über dich speichern wir nicht. Für Server-Logdaten wende dich direkt an
          Vercel, für alles andere an den <ExternalLink href={`${REPO}/issues`}>GitHub Issue Tracker</ExternalLink>. Du
          kannst dich auch beim{" "}
          <ExternalLink href="https://www.edoeb.admin.ch">
            Eidgenössischen Datenschutz- und Öffentlichkeitsbeauftragten (EDÖB)
          </ExternalLink>{" "}
          beschweren.
        </p>
      </section>
    </ContentPage>
  );
}
