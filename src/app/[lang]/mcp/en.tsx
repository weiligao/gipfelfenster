import Link from "next/link";
import { ExternalLink } from "@/app/components/ExternalLink";
import { en } from "@/lib/i18n/en";
import { localePath } from "@/lib/i18n/locale";
import { PAGE_SIZE } from "@/lib/tour-search";
import { code, CodeBlock, MCP_REMOTE_CONFIG, MCP_URL, pageLink } from "./parts";

// The page in English. Same content as the other languages' files here; keep them in step.

/** The providers' help pages in English, as on UtoTouren (checked 2026-12-05); see de.tsx. */
const ASSISTANT_HELP = [
  {
    name: "Claude",
    href: "https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors-using-remote-mcp",
  },
  {
    name: "ChatGPT",
    href: "https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt",
  },
  { name: "Gemini", href: "https://support.google.com/gemini/answer/17209137?hl=en" },
  { name: "Grok", href: "https://docs.grok.com/grok/connectors#custom-mcp-connectors" },
  {
    name: "Perplexity",
    href: "https://www.perplexity.ai/help-center/en/articles/13915507-adding-custom-remote-connectors",
  },
];

export const title = "MCP interface for AI assistants";
export const metaTitle = "MCP interface";
export const description =
  "Search mountain tours in Switzerland with AI assistants: Gipfelfenster's public MCP interface and how to set it up.";
export const updated = "As of December 2026";

export function Content() {
  return (
    <>
      <section>
        <h2>What is this?</h2>
        <p>
          Through the{" "}
          <ExternalLink href="https://modelcontextprotocol.io" messages={en}>
            Model Context Protocol (MCP)
          </ExternalLink>
          , an open standard, AI assistants use outside data. Through Gipfelfenster&apos;s MCP interface, an assistant
          searches the same tours as you do on this website, for example: “Which ski tours up to WS suit Saturday, with
          at most four hours of travel time from Bern?” or “What will the weather be like on this tour on Sunday?”
        </p>
        <p>It is public, free of charge and needs no sign-in.</p>
      </section>

      <section>
        <h2>Setup</h2>
        <p>Add this address to your AI assistant as a custom connector (also “plugin” or “app”):</p>
        <CodeBlock label="Address of the interface">{MCP_URL}</CodeBlock>
        <p>Instructions:</p>
        <ul>
          {ASSISTANT_HELP.map(({ name, href }) => (
            <li key={name}>
              <ExternalLink href={href} messages={en}>
                {name}
              </ExternalLink>
            </li>
          ))}
        </ul>
        <h3>Other MCP clients</h3>
        <p>
          Clients with “Streamable HTTP” connect directly. Clients that only support local (stdio) servers need{" "}
          <code className={code}>mcp-remote</code>:
        </p>
        <CodeBlock label="Configuration for mcp-remote">{MCP_REMOTE_CONFIG}</CodeBlock>
      </section>

      <section>
        <h2>What the assistant can look up</h2>
        <ul>
          <li>
            <strong>Search tours</strong> (<code className={code}>search_tours</code>)<strong>:</strong> by activity,
            day, stop you travel from, travel time, grade, obstacle-free trails, cross-country style, distance, ascent,
            descent, weather, conditions, recent reports, closures and text, {PAGE_SIZE} tours per page. The defaults
            are the same as on the website: the next day, from Zürich HB, good weather, good conditions and stops at
            start and end.
          </li>
          <li>
            <strong>Look at a tour</strong> (<code className={code}>get_tour_details</code>)<strong>:</strong> journey
            there and back, weather, snow and avalanche danger at every waypoint, closures, military firing, wildlife
            rest zones, variants, previous and next stages and links to tour reports.
          </li>
          <li>
            <strong>Look up the choices</strong> (<code className={code}>get_reference_data</code>)<strong>:</strong>{" "}
            activities, grade scales and data sources.
          </li>
        </ul>
      </section>

      <section>
        <h2>Good to know</h2>
        <ul>
          <li>
            <strong>No safety assessment:</strong> The ratings good, fair and poor are{" "}
            <Link href={localePath("en", "/berechnungen")} className={pageLink}>
              calculated
            </Link>{" "}
            and never say that a tour is safe. Assistants make mistakes too: check what they say at the linked source,
            and decide on site.
          </li>
          <li>
            <strong>Sources:</strong> Every answer names its{" "}
            <Link href={localePath("en", "/legal")} hrefLang="de" className={pageLink}>
              data sources with their licenses (in German)
            </Link>{" "}
            and says which values are calculated.
          </li>
          <li>
            <strong>Language:</strong> If the assistant passes on your language, tour titles, grades and links come in
            English, German, French or Italian. Many titles exist in one language only.
          </li>
          <li>
            <strong>Privacy:</strong> What you ask goes first to your assistant&apos;s provider. What reaches
            Gipfelfenster is explained in the{" "}
            <Link href={localePath("en", "/privacy")} hrefLang="de" className={pageLink}>
              privacy policy (in German)
            </Link>
            .
          </li>
        </ul>
      </section>
    </>
  );
}
