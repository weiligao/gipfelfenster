import Link from "next/link";
import { ContentPage } from "@/app/components/ContentPage";
import { ExternalLink } from "@/app/components/ExternalLink";
import { pageMetadata } from "@/app/seo";
import { APP_URL } from "@/lib/app-url";
import { getMessages } from "@/lib/i18n";
import { PAGE_SIZE } from "@/lib/tour-search";

// An explanation in German only, like the calculations page: written here, not in the UI
// dictionary. The same structure as UtoTouren's.

export const metadata = pageMetadata({
  path: "/mcp",
  title: "MCP-Schnittstelle",
  description:
    "Bergtouren in der Schweiz mit KI-Assistenten suchen: die öffentliche MCP-Schnittstelle von Gipfelfenster und wie du sie einrichtest.",
});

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
const link = "text-glacier-600 underline underline-offset-2 hover:text-glacier-800";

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

export default function McpPage() {
  return (
    <ContentPage
      messages={getMessages("de")}
      title="MCP-Schnittstelle für KI-Assistenten"
      updated="Stand: Dezember 2026"
    >
      <section>
        <h2>Was ist das?</h2>
        <p>
          Das <ExternalLink href="https://modelcontextprotocol.io">Model Context Protocol (MCP)</ExternalLink> ist ein
          offener Standard, über den KI-Assistenten auf externe Daten zugreifen. Über die MCP-Schnittstelle von
          Gipfelfenster sucht ein Assistent dieselben Touren wie du auf dieser Website, zum Beispiel: «Welche Skitouren
          bis WS passen am Samstag, höchstens vier Stunden Reisezeit ab Bern?» oder «Wie wird das Wetter am Sonntag auf
          dieser Tour?»
        </p>
        <p>Die Schnittstelle ist öffentlich, kostenlos und braucht keine Anmeldung.</p>
      </section>

      <section>
        <h2>Einrichtung</h2>
        <p>Füge diese Adresse in deinem KI-Assistenten als eigenen Konnektor hinzu:</p>
        <CodeBlock label="Adresse der Schnittstelle">{MCP_URL}</CodeBlock>
        <p className="mt-2">Je nach Assistent heisst das «Konnektor», «Plugin» oder «App». So geht es:</p>
        <ul>
          {ASSISTANT_HELP.map(({ name, href }) => (
            <li key={name}>
              <ExternalLink href={href}>{name}</ExternalLink>
            </li>
          ))}
        </ul>
        <h3>Andere MCP-Clients</h3>
        <p>
          Clients mit «Streamable HTTP» verbinden sich direkt mit der Adresse. Clients, die nur lokale Server (stdio)
          kennen, brauchen <code className={code}>mcp-remote</code>:
        </p>
        <CodeBlock label="Konfiguration für mcp-remote">{MCP_REMOTE_CONFIG}</CodeBlock>
      </section>

      <section>
        <h2>Was der Assistent abfragen kann</h2>
        <ul>
          <li>
            <strong>Touren suchen</strong> (<code className={code}>search_tours</code>)<strong>:</strong> nach
            Tourenart, Tag, Starthaltestelle, Reisezeit, Schwierigkeit, Aufstieg, Abstieg, Wetter, Verhältnissen und
            Text, {PAGE_SIZE} Touren pro Seite. Ohne andere Angabe gelten dieselben Voreinstellungen wie auf der
            Website: der nächste Tag, ab Zürich HB, nur Touren mit gutem Wetter und guten Verhältnissen und mit
            Haltestellen an Start und Ende.
          </li>
          <li>
            <strong>Eine Tour ansehen</strong> (<code className={code}>get_tour_details</code>)<strong>:</strong> Hin-
            und Rückreise, Wetter, Schnee und Lawinengefahr an jedem Wegpunkt, Varianten und Links zu Tourenberichten.
          </li>
          <li>
            <strong>Auswahl nachschlagen</strong> (<code className={code}>get_reference_data</code>)<strong>:</strong>{" "}
            Tourenarten, ihre Schwierigkeitsskalen und die Datenquellen.
          </li>
        </ul>
      </section>

      <section>
        <h2>Gut zu wissen</h2>
        <ul>
          <li>
            <strong>Keine Sicherheitsbeurteilung:</strong> Die Stufen gut, mittel und schlecht sind{" "}
            <Link href="/berechnungen" className={link}>
              berechnet
            </Link>{" "}
            und sagen nie, dass eine Tour sicher ist. Assistenten machen zudem Fehler: Prüfe ihre Angaben bei der
            verlinkten Quelle, und entscheide vor Ort.
          </li>
          <li>
            <strong>Quellen:</strong> Jede Antwort nennt ihre Datenquellen mit Lizenz und sagt, welche Werte berechnet
            sind. Mehr dazu steht im{" "}
            <Link href="/legal" className={link}>
              Impressum
            </Link>
            .
          </li>
          <li>
            <strong>Datenschutz:</strong> Was du fragst, erfährt zuerst der Anbieter deines Assistenten. Was bei
            Gipfelfenster ankommt, steht in der{" "}
            <Link href="/privacy" className={link}>
              Datenschutzerklärung
            </Link>
            .
          </li>
        </ul>
      </section>
    </ContentPage>
  );
}
