// Checks the writing rules in AGENTS.md that a pattern can catch:
// - English is American English: British spellings fail in every text file git doesn't ignore, except French and
//   Italian texts.
// - German UI text is Swiss Standard German ("ss", never "ß") and addresses the visitor
//   with "du", never "Sie".
// - Quotation marks, punctuation and the way to address somebody fit the language.
// - One thing has one name (docs/GLOSSARY.md).
// Usage: node scripts/check-wording.mjs
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

// Written by others or frozen: the changelog, the Contributor Covenant, applied migrations,
// saved third-party data and lockfiles. This file names the spellings it rejects.
const SKIP = [
  /^CHANGELOG\.md$/,
  /^CODE_OF_CONDUCT\.md$/,
  /^drizzle\//,
  /fixtures/,
  /package-lock\.json$/,
  /\.(png|ico|svg|woff2?)$/,
  /^scripts\/check-wording\.mjs$/,
];

// British spelling → American spelling. Whole words, any case; endings are listed where they
// differ. Not "labelled" inside "aria-labelledby", which is HTML.
const BRITISH = {
  licence: "license",
  licences: "licenses",
  colour: "color",
  colours: "colors",
  coloured: "colored",
  metre: "meter",
  metres: "meters",
  kilometre: "kilometer",
  kilometres: "kilometers",
  centre: "center",
  behaviour: "behavior",
  favour: "favor",
  honour: "honor",
  neighbour: "neighbor",
  grey: "gray",
  labelled: "labeled",
  labelling: "labeling",
  cancelled: "canceled",
  cancelling: "canceling",
  travelled: "traveled",
  modelled: "modeled",
  catalogue: "catalog",
  dialogue: "dialog",
  programme: "program",
  judgement: "judgment",
  whilst: "while",
  artefact: "artifact",
};
// -ise/-isation verbs: anonymise, normalise, minimise, … (not "promise", "exercise", "precise").
const ISE =
  /\b(anonym|normal|minim|optim|summar|initial|serial|custom|prior|util|organ|recogn|real|final|standard|synchron|categor|author|visual|apolog|emphas|maxim|stabil|central|capital|special|general|local)is(e|es|ed|ing|ation|ations)\b/gi;

// Formal address in German: "Ihnen", "Ihr…" anywhere, "Sie" after a lower-case word (at the
// start of a sentence "Sie" can mean "they").
const FORMAL = /\b(Ihnen|Ihre?[mnrs]?)\b|(?<=[a-zäöü,;:]) Sie\b/g;
// German UI text: the dictionary, and pages and components, except the English pages in `(en)`.
const GERMAN = [/^src\/lib\/i18n\/de\.ts$/, /^src\/app\/(?!api\/|\(en\)\/).*\.tsx$/];

// Punctuation and address that differ by language. French puts a no-break space inside « » and before ; : ! ?
const STYLE = [
  {
    files: [/\/(de|fr|it)\.tsx?$/, /^src\/app\/\(de\)\//, /\/(privacy|legal)\/page\.tsx$/],
    pattern: /[“”„]/g,
    hint: "quotation marks «…»",
  },
  {
    files: [/\/fr\.tsx?$/],
    pattern: new RegExp(`«(?=[ \\wÀ-ÿ{])|[\\wÀ-ÿ}.)] ?»|[a-zà-ÿ)}»] [;:!?](?=[\\s"<])|[a-zà-ÿ][!?](?=[\\s"<])`, "g"),
    hint: "a no-break space inside « » and before ; : ! ?",
  },
  { files: [/\/fr\.tsx?$/], pattern: /\b(vous|votre|vos)\b/gi, hint: 'address the visitor with "tu"' },
  { files: [/\/zh\.tsx?$/], pattern: /您/g, hint: "你, never 您" },
  {
    files: [/\/zh\.tsx?$/],
    pattern: /[\u4e00-\u9fff][,;:!?]|[,;!?][\u4e00-\u9fff]/g,
    hint: "full-width punctuation",
  },
  {
    files: [/^src\/lib\/i18n\//, /^src\/app\/(?!api\/).*\.tsx$/],
    pattern: /\w\.\.\.(?=["\s<])/g,
    hint: "…, not three dots",
  },
  // Other words for what docs/GLOSSARY.md has a name for, marked with * there.
  {
    files: [/\/de\.tsx?$/],
    pattern: /(?<![\wäöüÄÖÜ])(Tourentyp(en)?|Tourenart(en)?|Fahrzeit(en)?|Lawinenrisiko)(?![\wäöüÄÖÜ-])/g,
    hint: "the word in docs/GLOSSARY.md",
  },
  { files: [/\/en\.tsx?$/], pattern: /\b(log in|avalanche risk)\b/gi, hint: "the word in docs/GLOSSARY.md" },
];

// French and Italian texts: some of their words look like British spellings ("licence", "utilise").
const FRENCH_OR_ITALIAN = /\/(fr|it)\.tsx?$/;

// New files count before `git add`, deleted ones no longer do, as in check-doc-paths.mjs.
const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { encoding: "utf8" })
  .split("\n")
  .filter((file) => file && existsSync(file) && !SKIP.some((pattern) => pattern.test(file)));

const problems = [];
const british = new RegExp(`\\b(${Object.keys(BRITISH).join("|")})\\b(?!by)`, "gi");

for (const file of files) {
  const text = readFileSync(file, "utf8");
  // Web addresses are as their sites wrote them, often in French.
  const englishLines = FRENCH_OR_ITALIAN.test(file) ? [] : text.replace(/https?:\/\/[^\s"')>]+/g, "").split("\n");
  englishLines.forEach((line, i) => {
    for (const match of line.matchAll(british)) {
      problems.push(`${file}:${i + 1}: "${match[0]}" → "${BRITISH[match[0].toLowerCase()]}" (American English)`);
    }
    for (const match of line.matchAll(ISE)) {
      problems.push(`${file}:${i + 1}: "${match[0]}" → "-ize" (American English)`);
    }
  });
  const style = STYLE.filter((rule) => rule.files.some((pattern) => pattern.test(file)));
  text.split("\n").forEach((line, i) => {
    // Only text: no comments, and no quotations in German in the French and Italian texts.
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) {
      return;
    }
    const own = line.replace(/<span lang="de">.*?<\/span>/g, "");
    for (const { pattern, hint } of style) {
      for (const match of own.matchAll(pattern)) {
        problems.push(`${file}:${i + 1}: "${match[0]}" → ${hint}`);
      }
    }
  });
  if (GERMAN.some((pattern) => pattern.test(file))) {
    text.split("\n").forEach((line, i) => {
      // Comments may name the rule ("never ß").
      if (line.includes("ß") && !/^\s*(\/\/|\*|\/\*)/.test(line)) {
        problems.push(`${file}:${i + 1}: "ß" → "ss" (Swiss Standard German)`);
      }
    });
    // Sentences run over line breaks in JSX: join the lines before looking for "Sie".
    const joined = text.replace(/\s+/g, " ");
    for (const match of joined.matchAll(FORMAL)) {
      const context = joined.slice(Math.max(0, match.index - 30), match.index + 30).trim();
      problems.push(`${file}: "${match[0].trim()}" in "…${context}…" → address the visitor with "du"`);
    }
  }
}

if (problems.length > 0) {
  // eslint-disable-next-line no-console -- a CLI reports on stderr
  console.error(`${problems.join("\n")}\n\n${problems.length} wording problem(s). See "Writing" in AGENTS.md.`);
  process.exit(1);
}
