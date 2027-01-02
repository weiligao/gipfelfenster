import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import { defineConfig, globalIgnores } from "eslint/config";
import { createRequire } from "node:module";

// eslint-plugin-jsx-a11y comes with eslint-config-next (a direct install fails on its
// ESLint 9 peer range), so resolve it from there to read its strict preset.
const jsxA11y = createRequire(createRequire(import.meta.url).resolve("eslint-config-next"))("eslint-plugin-jsx-a11y");

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Workaround for eslint-plugin-react calling the removed context.getFilename() API in ESLint v10.
    // Without this, React version auto-detection crashes. Remove once eslint-config-next ships a fix.
    // See: https://github.com/vercel/next.js/issues/89764#issuecomment-3928272828
    settings: {
      react: { version: "19" },
    },
  },
  {
    rules: {
      // Code quality
      "no-console": "warn",
      "no-var": "error",
      "prefer-const": "error",
      eqeqeq: "error",
      "no-duplicate-imports": "off",
      curly: "error",
      "no-else-return": "error",
      "no-throw-literal": "error",
      "no-unneeded-ternary": "error",
      "prefer-template": "error",
      "object-shorthand": "error",
      "no-nested-ternary": "error",
      "no-useless-return": "error",
      "no-lonely-if": "error",
      "no-param-reassign": "error",
      // The page's own dialogs and messages look the same everywhere (ARCHITECTURE "Design").
      "no-alert": "error",
      // Identifiers are English, in ASCII: no umlauts or other German letters (AGENTS.md, "Writing").
      "id-match": ["error", "^[A-Za-z_$][A-Za-z0-9_$]*$", { properties: true, onlyDeclarations: false }],

      // TypeScript (syntactic — no type info required)
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-non-null-assertion": "warn",

      // React
      "react/jsx-no-useless-fragment": "error",
      "react/self-closing-comp": "error",

      // XSS guard: React escapes everything it renders, so raw HTML is the only way to
      // inject markup from third-party data (Camptocamp, SLF, MeteoSwiss) or URL parameters. The CSP allows inline
      // scripts (Next.js needs them without nonces), so keep raw HTML out entirely.
      // A justified exception needs an eslint-disable comment explaining why it's safe.
      "react/no-danger": "error",
      "no-restricted-syntax": [
        "error",
        {
          selector: "AssignmentExpression > MemberExpression.left[property.name=/^(innerHTML|outerHTML)$/]",
          message: "Don't assign raw HTML; render with React (it escapes text) or build DOM nodes.",
        },
        {
          selector: "CallExpression[callee.property.name='insertAdjacentHTML']",
          message: "Don't insert raw HTML; render with React (it escapes text) or build DOM nodes.",
        },
        {
          selector: "CallExpression[callee.object.name='document'][callee.property.name=/^(write|writeln)$/]",
          message: "Don't use document.write; render with React or build DOM nodes.",
        },
        {
          // Only the colors in globals.css: they are checked for contrast and dark mode.
          selector:
            ":matches(Literal[value=/(^|[ :])(bg|text|border|fill|stroke|ring|outline|decoration|divide|accent|from|via|to)-(red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)-[0-9]/], TemplateElement[value.raw=/(^|[ :])(bg|text|border|fill|stroke|ring|outline|decoration|divide|accent|from|via|to)-(red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)-[0-9]/])",
          message: "Use a color from src/app/globals.css, not one of Tailwind's own.",
        },
        {
          // Every link that opens a new tab shows the external-link icon and says so to screen readers.
          selector: "JSXAttribute[name.name='target'][value.value='_blank']",
          message:
            "Open new tabs with <ExternalLink> (src/app/components/ExternalLink.tsx): it adds the icon and the screen-reader text.",
        },
      ],
    },
  },
  {
    // Type-aware rules — scoped to TS/TSX only
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: {
      parserOptions: {
        project: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/prefer-optional-chain": "error",
      "@typescript-eslint/prefer-nullish-coalescing": "error",
      // Promise handling: an unawaited promise silently drops errors.
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": "error",
      "@typescript-eslint/await-thenable": "error",
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      // Dead checks and casts: fallbacks for values the types say can't be missing
      // (e.g. `?? STATUS_COLORS.unknown` on an exhaustive record), optional chains on
      // non-null values, and casts that change nothing. They hide which cases are real.
      // `while (true)` loops are allowed.
      "@typescript-eslint/no-unnecessary-condition": ["error", { allowConstantLoopConditions: true }],
      "@typescript-eslint/no-unnecessary-type-assertion": "error",
    },
  },
  {
    // Accessibility: jsx-a11y's strict preset (eslint-config-next enables only a few of
    // its rules). The plugin itself is registered by eslint-config-next.
    files: ["**/*.tsx"],
    rules: {
      ...jsxA11y.flatConfigs.strict.rules,
      // Tab panels and scrollable regions are focusable on purpose (WAI-ARIA tabs
      // pattern; WCAG 2.1.1 for scrolling by keyboard).
      "jsx-a11y/no-noninteractive-tabindex": ["error", { tags: [], roles: ["tabpanel", "region"] }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Playwright writes and deletes these while it runs; ESLint would fail on a file that is gone.
    "test-results/**",
    "playwright-report/**",
    // CommonJS config for dependency-cruiser. eslint-config-next only registers its
    // React plugin for js/jsx/ts/tsx/mjs files, so the React rules above crash on .cjs.
    ".dependency-cruiser.cjs",
  ]),
]);

export default eslintConfig;
