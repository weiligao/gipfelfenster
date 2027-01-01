import Link from "next/link";
import { ExternalLink } from "@/app/components/ExternalLink";
import { it } from "@/lib/i18n/it";
import { localePath } from "@/lib/i18n/locale";
import { PAGE_SIZE } from "@/lib/tour-search";
import { code, CodeBlock, MCP_REMOTE_CONFIG, MCP_URL, pageLink } from "./parts";

// The page in Italian. Same content as the other languages' files here; keep them in step.

/** The providers' help pages in Italian; Grok's is in English only. See de.tsx. */
const ASSISTANT_HELP = [
  {
    name: "Claude",
    href: "https://support.claude.com/it/articles/11175166-iniziare-con-i-connettori-personalizzati-utilizzando-mcp-remoto",
  },
  {
    name: "ChatGPT",
    href: "https://help.openai.com/it-it/articles/12584461-connecting-custom-mcp-servers-in-chatgpt",
  },
  { name: "Gemini", href: "https://support.google.com/gemini/answer/17209137?hl=it" },
  { name: "Grok", href: "https://docs.grok.com/grok/connectors#custom-mcp-connectors" },
  { name: "Perplexity", href: "https://www.perplexity.ai/help-center/it/articles/13915507" },
];

export const title = "Interfaccia MCP per assistenti IA";
export const metaTitle = "Interfaccia MCP";
export const description =
  "Cercare gite di montagna in Svizzera con assistenti IA: l'interfaccia MCP pubblica di Gipfelfenster e come configurarla.";
export const updated = "Stato: dicembre 2026";

export function Content() {
  return (
    <>
      <section>
        <h2>Che cos&apos;è?</h2>
        <p>
          Tramite il{" "}
          <ExternalLink href="https://modelcontextprotocol.io" messages={it}>
            Model Context Protocol (MCP)
          </ExternalLink>
          , uno standard aperto, gli assistenti IA accedono a dati esterni. Tramite l&apos;interfaccia MCP di
          Gipfelfenster un assistente cerca le stesse gite che cerchi tu su questo sito, per esempio: «Quali gite
          scialpinistiche fino a WS vanno bene sabato, con al massimo quattro ore di viaggio da Berna?» o «Che tempo
          farà domenica su questa gita?»
        </p>
        <p>È pubblica, gratuita e non richiede registrazione.</p>
      </section>

      <section>
        <h2>Configurazione</h2>
        <p>Aggiungi questo indirizzo nel tuo assistente IA come connettore personalizzato (anche «plugin» o «app»):</p>
        <CodeBlock label="Indirizzo dell'interfaccia">{MCP_URL}</CodeBlock>
        <p>Istruzioni:</p>
        <ul>
          {ASSISTANT_HELP.map(({ name, href }) => (
            <li key={name}>
              <ExternalLink href={href} messages={it}>
                {name}
              </ExternalLink>
            </li>
          ))}
        </ul>
        <h3>Altri client MCP</h3>
        <p>
          I client con «Streamable HTTP» si collegano direttamente. Quelli solo per server locali (stdio) hanno bisogno
          di <code className={code}>mcp-remote</code>:
        </p>
        <CodeBlock label="Configurazione per mcp-remote">{MCP_REMOTE_CONFIG}</CodeBlock>
      </section>

      <section>
        <h2>Che cosa può consultare l&apos;assistente</h2>
        <ul>
          <li>
            <strong>Cercare gite</strong> (<code className={code}>search_tours</code>)<strong>:</strong> per attività,
            giorno, fermata di partenza, tempo di viaggio, difficoltà, percorsi senza barriere, stile di sci di fondo,
            distanza, salita, discesa, meteo, condizioni, resoconti recenti, chiusure e testo, {PAGE_SIZE} gite per
            pagina. Le impostazioni predefinite sono le stesse del sito: il giorno seguente, da Zürich HB, meteo buono,
            condizioni buone e fermate alla partenza e all&apos;arrivo.
          </li>
          <li>
            <strong>Guardare una gita</strong> (<code className={code}>get_tour_details</code>)<strong>:</strong>{" "}
            viaggio di andata e ritorno, meteo, neve e pericolo di valanghe a ogni punto di passaggio, chiusure, tiri
            militari, zone di tranquillità, varianti, tappe precedenti e successive e link ai resoconti.
          </li>
          <li>
            <strong>Consultare le opzioni</strong> (<code className={code}>get_reference_data</code>)<strong>:</strong>{" "}
            attività, scale di difficoltà e fonti dei dati.
          </li>
        </ul>
      </section>

      <section>
        <h2>Buono a sapersi</h2>
        <ul>
          <li>
            <strong>Nessun giudizio sulla sicurezza:</strong> Le valutazioni buono, medio e cattivo sono{" "}
            <Link href={localePath("it", "/berechnungen")} className={pageLink}>
              calcolate
            </Link>{" "}
            e non dicono mai che una gita è sicura. Anche gli assistenti fanno errori: verifica le loro indicazioni
            presso la fonte collegata e decidi sul posto.
          </li>
          <li>
            <strong>Fonti:</strong> Ogni risposta nomina le sue{" "}
            <Link href={localePath("it", "/legal")} hrefLang="de" className={pageLink}>
              fonti dei dati con la licenza (in tedesco)
            </Link>{" "}
            e dice quali valori sono calcolati.
          </li>
          <li>
            <strong>Lingua:</strong> Se l&apos;assistente indica la tua lingua, i titoli delle gite, le difficoltà e i
            link sono in italiano, tedesco, francese o inglese. Molti titoli esistono solo in una lingua.
          </li>
          <li>
            <strong>Protezione dei dati:</strong> Ciò che chiedi arriva prima al fornitore del tuo assistente. Che cosa
            arriva a Gipfelfenster è spiegato nella{" "}
            <Link href={localePath("it", "/privacy")} hrefLang="de" className={pageLink}>
              dichiarazione sulla protezione dei dati (in tedesco)
            </Link>
            .
          </li>
        </ul>
      </section>
    </>
  );
}
