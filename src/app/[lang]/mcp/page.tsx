import Link from "next/link";
import { ContentPage } from "@/app/components/ContentPage";
import { ExternalLink } from "@/app/components/ExternalLink";
import { pageLocale } from "@/app/page-locale";
import { pageMetadata } from "@/app/seo";
import { APP_URL } from "@/lib/app-url";
import { getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locales";
import { PAGE_SIZE } from "@/lib/tour-search";

// An explanation in German only, like the calculations page: written here, not in the UI
// dictionary. The same structure as UtoTouren's.

export async function generateMetadata() {
  return pageMetadata({
    locale: await pageLocale(),
    path: "/mcp",
    title: "MCP-Schnittstelle",
    description:
      "Bergtouren in der Schweiz mit KI-Assistenten suchen: die öffentliche MCP-Schnittstelle von Gipfelfenster und wie du sie einrichtest.",
  });
}

const MCP_URL = `${APP_URL}/api/mcp`;

/** Official help pages on adding a custom MCP server, as on UtoTouren (checked 2026-12-05). They are linked, not summed up: menus and plans change often. */
const ASSISTANT_HELP = [
  {
    name: "Claude",
    href: "https://support.claude.com/de/articles/11175166-erste-schritte-mit-benutzerdefinierten-connectoren-mit-remote-mcp",
  },
  {
    name: "ChatGPT",
    href: "https://help.openai.com/de-de/articles/12584461-connecting-custom-mcp-servers-in-chatgpt",
  },
  { name: "Gemini", href: "https://support.google.com/gemini/answer/17209137?hl=de" },
  { name: "Grok", href: "https://docs.grok.com/grok/connectors#custom-mcp-connectors" },
  {
    name: "Perplexity",
    href: "https://www.perplexity.ai/help-center/de/articles/13915507-benutzerdefinierte-remote-connectors-hinzufugen",
  },
];

/** For clients that only run local (stdio) servers. */
const MCP_REMOTE_CONFIG = `{
  "mcpServers": {
    "gipfelfenster": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "${MCP_URL}"]
    }
  }
}`;

const code = "rounded bg-rock-100 px-1 py-0.5 text-xs";

/** Scrolls when a line is too long; focusable, so that works by keyboard too, which needs a role and a name. */
function CodeBlock({ label, children }: { label: string; children: string }) {
  return (
    <pre
      tabIndex={0}
      role="region"
      aria-label={label}
      className="mt-2 overflow-x-auto rounded-md bg-rock-100 px-3 py-2 text-xs text-rock-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-glacier-500"
    >
      <code>{children}</code>
    </pre>
  );
}

export default async function McpPage() {
  const messages = getMessages(await pageLocale());
  return (
    <ContentPage messages={messages} title="MCP-Schnittstelle für KI-Assistenten" updated="Stand: Dezember 2026">
      <section>
        <h2>Was ist das?</h2>
        <p>
          Über das <ExternalLink href="https://modelcontextprotocol.io">Model Context Protocol (MCP)</ExternalLink>,
          einen offenen Standard, greifen KI-Assistenten auf externe Daten zu. Über die MCP-Schnittstelle von
          Gipfelfenster sucht ein Assistent dieselben Touren wie du auf dieser Website, zum Beispiel: «Welche Skitouren
          bis WS passen am Samstag, höchstens vier Stunden Reisezeit ab Bern?» oder «Wie wird das Wetter am Sonntag auf
          dieser Tour?»
        </p>
        <p>Sie ist öffentlich, kostenlos und braucht keine Anmeldung.</p>
      </section>

      <section>
        <h2>Einrichtung</h2>
        <p>Füge diese Adresse in deinem KI-Assistenten als eigenen Konnektor (auch «Plugin» oder «App») hinzu:</p>
        <CodeBlock label="Adresse der Schnittstelle">{MCP_URL}</CodeBlock>
        <p>Anleitungen:</p>
        <ul>
          {ASSISTANT_HELP.map(({ name, href }) => (
            <li key={name}>
              <ExternalLink href={href}>{name}</ExternalLink>
            </li>
          ))}
        </ul>
        <h3>Andere MCP-Clients</h3>
        <p>
          Clients mit «Streamable HTTP» verbinden sich direkt. Clients nur für lokale Server (stdio) brauchen{" "}
          <code className={code}>mcp-remote</code>:
        </p>
        <CodeBlock label="Konfiguration für mcp-remote">{MCP_REMOTE_CONFIG}</CodeBlock>
      </section>

      <section>
        <h2>Was der Assistent abfragen kann</h2>
        <ul>
          <li>
            <strong>Touren suchen</strong> (<code className={code}>search_tours</code>)<strong>:</strong> nach
            Tourenart, Tag, Starthaltestelle, Reisezeit, Schwierigkeit, Aufstieg, Abstieg, Wetter, Verhältnissen und
            Text, {PAGE_SIZE} Touren pro Seite. Voreingestellt ist dasselbe wie auf der Website: der nächste Tag, ab
            Zürich HB, gutes Wetter, gute Verhältnisse und Haltestellen an Start und Ende.
          </li>
          <li>
            <strong>Eine Tour ansehen</strong> (<code className={code}>get_tour_details</code>)<strong>:</strong> Hin-
            und Rückreise, Wetter, Schnee und Lawinengefahr an jedem Wegpunkt, Varianten und Links zu Tourenberichten.
          </li>
          <li>
            <strong>Auswahl nachschlagen</strong> (<code className={code}>get_reference_data</code>)<strong>:</strong>{" "}
            Tourenarten, Schwierigkeitsskalen und Datenquellen.
          </li>
        </ul>
      </section>

      <section>
        <h2>Gut zu wissen</h2>
        <ul>
          <li>
            <strong>Keine Sicherheitsbeurteilung:</strong> Die Stufen gut, mittel und schlecht sind{" "}
            <Link
              href={localePath(messages.locale, "/berechnungen")}
              className="text-glacier-600 underline underline-offset-2 hover:text-glacier-800"
            >
              berechnet
            </Link>{" "}
            und sagen nie, dass eine Tour sicher ist. Assistenten machen zudem Fehler: Prüfe ihre Angaben bei der
            verlinkten Quelle, und entscheide vor Ort.
          </li>
          <li>
            <strong>Quellen:</strong> Jede Antwort nennt ihre{" "}
            <Link
              href={localePath(messages.locale, "/legal")}
              className="text-glacier-600 underline underline-offset-2 hover:text-glacier-800"
            >
              Datenquellen mit Lizenz
            </Link>{" "}
            und sagt, welche Werte berechnet sind.
          </li>
          <li>
            <strong>Datenschutz:</strong> Was du fragst, erfährt zuerst der Anbieter deines Assistenten. Was bei
            Gipfelfenster ankommt, steht in der{" "}
            <Link
              href={localePath(messages.locale, "/privacy")}
              className="text-glacier-600 underline underline-offset-2 hover:text-glacier-800"
            >
              Datenschutzerklärung
            </Link>
            .
          </li>
        </ul>
      </section>
    </ContentPage>
  );
}
