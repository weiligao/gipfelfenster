/* eslint no-irregular-whitespace: ["error", { "skipJSXText": true, "skipTemplates": true }] -- French has no-break spaces inside « » and before : ; ? ! */
import Link from "next/link";
import { ExternalLink } from "@/app/components/ExternalLink";
import { fr } from "@/lib/i18n/fr";
import { localePath } from "@/lib/i18n/locale";
import { PAGE_SIZE } from "@/lib/tour-search";
import { code, CodeBlock, MCP_REMOTE_CONFIG, MCP_URL, pageLink } from "./parts";

// The page in French. Same content as the other languages' files here; keep them in step.

/** The providers' help pages in French; Grok's is in English only. See de.tsx. */
const ASSISTANT_HELP = [
  {
    name: "Claude",
    href: "https://support.claude.com/fr/articles/11175166-commencer-avec-les-connecteurs-personnalises-utilisant-mcp-distant",
  },
  {
    name: "ChatGPT",
    href: "https://help.openai.com/fr-fr/articles/12584461-connecting-custom-mcp-servers-in-chatgpt",
  },
  { name: "Gemini", href: "https://support.google.com/gemini/answer/17209137?hl=fr" },
  { name: "Grok", href: "https://docs.grok.com/grok/connectors#custom-mcp-connectors" },
  { name: "Perplexity", href: "https://www.perplexity.ai/help-center/fr/articles/13915507" },
];

export const title = "Interface MCP pour assistants IA";
export const metaTitle = "Interface MCP";
export const description =
  "Chercher des courses de montagne en Suisse avec des assistants IA : l'interface MCP publique de Gipfelfenster et comment la configurer.";
export const updated = "État : décembre 2026";

export function Content() {
  return (
    <>
      <section>
        <h2>Qu&apos;est-ce que c&apos;est ?</h2>
        <p>
          Par le{" "}
          <ExternalLink href="https://modelcontextprotocol.io" messages={fr}>
            Model Context Protocol (MCP)
          </ExternalLink>
          , un standard ouvert, les assistants IA accèdent à des données externes. Par l&apos;interface MCP de
          Gipfelfenster, un assistant cherche les mêmes courses que toi sur ce site, par exemple : « Quelles randonnées
          à ski jusqu&apos;à WS conviennent samedi, avec quatre heures de trajet au plus depuis Berne ? » ou « Quel
          temps fera-t-il dimanche sur cette course ? »
        </p>
        <p>Elle est publique, gratuite et ne demande pas d&apos;inscription.</p>
      </section>

      <section>
        <h2>Configuration</h2>
        <p>Ajoute cette adresse dans ton assistant IA comme connecteur personnalisé (aussi « plugin » ou « app ») :</p>
        <CodeBlock label="Adresse de l'interface">{MCP_URL}</CodeBlock>
        <p>Instructions :</p>
        <ul>
          {ASSISTANT_HELP.map(({ name, href }) => (
            <li key={name}>
              <ExternalLink href={href} messages={fr}>
                {name}
              </ExternalLink>
            </li>
          ))}
        </ul>
        <h3>Autres clients MCP</h3>
        <p>
          Les clients avec « Streamable HTTP » se connectent directement. Ceux qui ne prennent en charge que les
          serveurs locaux (stdio) ont besoin de <code className={code}>mcp-remote</code> :
        </p>
        <CodeBlock label="Configuration pour mcp-remote">{MCP_REMOTE_CONFIG}</CodeBlock>
      </section>

      <section>
        <h2>Ce que l&apos;assistant peut consulter</h2>
        <ul>
          <li>
            <strong>Chercher des courses</strong> (<code className={code}>search_tours</code>)<strong> :</strong> par
            activité, jour, arrêt de départ, temps de trajet, difficulté, chemins sans obstacles, style de ski de fond,
            distance, montée, descente, météo, conditions, comptes rendus récents, fermetures et texte, {PAGE_SIZE}{" "}
            courses par page. Les réglages par défaut sont les mêmes que sur le site : le lendemain, depuis Zürich HB,
            bonne météo, bonnes conditions et arrêts au départ et à l&apos;arrivée.
          </li>
          <li>
            <strong>Consulter une course</strong> (<code className={code}>get_tour_details</code>)<strong> :</strong>{" "}
            trajet aller et retour, météo, neige et danger d&apos;avalanches à chaque point de passage, fermetures, tirs
            militaires, zones de tranquillité, variantes, étapes précédentes et suivantes et liens vers des comptes
            rendus.
          </li>
          <li>
            <strong>Consulter les choix</strong> (<code className={code}>get_reference_data</code>)<strong> :</strong>{" "}
            activités, échelles de difficulté et sources de données.
          </li>
        </ul>
      </section>

      <section>
        <h2>Bon à savoir</h2>
        <ul>
          <li>
            <strong>Pas d&apos;appréciation de la sécurité :</strong> Les évaluations bon, moyen et mauvais sont{" "}
            <Link href={localePath("fr", "/berechnungen")} className={pageLink}>
              calculées
            </Link>{" "}
            et ne disent jamais qu&apos;une course est sûre. Les assistants font aussi des erreurs : vérifie leurs
            indications auprès de la source liée et décide sur place.
          </li>
          <li>
            <strong>Sources :</strong> Chaque réponse nomme ses{" "}
            <Link href={localePath("fr", "/legal")} hrefLang="de" className={pageLink}>
              sources de données avec leur licence (en allemand)
            </Link>{" "}
            et dit quelles valeurs sont calculées.
          </li>
          <li>
            <strong>Langue :</strong> Si l&apos;assistant transmet ta langue, les titres des courses, les difficultés et
            les liens sont en français, en allemand, en italien ou en anglais. Beaucoup de titres n&apos;existent que
            dans une seule langue.
          </li>
          <li>
            <strong>Protection des données :</strong> Ce que tu demandes parvient d&apos;abord au fournisseur de ton
            assistant. Ce qui arrive chez Gipfelfenster figure dans la{" "}
            <Link href={localePath("fr", "/privacy")} hrefLang="de" className={pageLink}>
              déclaration de protection des données (en allemand)
            </Link>
            .
          </li>
        </ul>
      </section>
    </>
  );
}
