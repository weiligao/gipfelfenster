/**
 * Architecture rules, checked by `npm run lint:architecture` (in CI and on commit).
 *
 * Layers:
 * - src/lib/     pure logic that runs anywhere (server and browser)
 * - src/server/  server-only code: database, cache, third-party API clients, rate limits.
 *                Every file also imports "server-only", so Next refuses to bundle
 *                it into browser code.
 * - src/app/     routes, pages and components
 *
 * @type {import('dependency-cruiser').IConfiguration}
 */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      comment: "Import cycles make modules load in surprising orders and are hard to untangle later.",
      from: {},
      to: { circular: true },
    },
    {
      name: "lib-stays-pure",
      severity: "error",
      comment: "src/lib is shared with browser code, so it may only import other src/lib modules.",
      from: { path: "^src/lib/" },
      to: { path: "^src/(app|server)/" },
    },
    {
      name: "server-independent-of-app",
      severity: "error",
      comment: "src/server is the data layer; routes and pages use it, not the other way round.",
      from: { path: "^src/server/" },
      to: { path: "^src/app/" },
    },
    {
      name: "tours-independent-of-sources",
      severity: "error",
      comment:
        "tours/ is what doesn't depend on a source; sources/<source>/ maps to its types. " +
        "The sample tours are built from Camptocamp fixtures, so they may.",
      from: { path: "^src/(lib|server)/tours/", pathNot: "^src/server/tours/sample\\.ts$" },
      to: { path: "^src/(lib|server)/sources/" },
    },
    {
      name: "client-not-server",
      severity: "error",
      comment:
        "Browser code must not import server modules (database, cache, secrets). " +
        "Fetch from an API route instead, or move pure logic to src/lib.",
      from: { path: "^src/app/(components/|.*Client\\.tsx$|.*/?use[A-Z][A-Za-z]*\\.ts$)" },
      to: { path: "^src/server/" },
    },
    {
      name: "components-not-routes",
      severity: "error",
      comment: "Components talk to API routes over HTTP, never by importing them.",
      from: { path: "^src/app/components/" },
      to: { path: "^src/app/api/" },
    },
    {
      name: "no-dev-dependencies-in-app-code",
      severity: "error",
      comment: "Dev dependencies aren't installed in production; only tests may use them.",
      from: { path: "^src/", pathNot: "\\.test\\.tsx?$" },
      to: { dependencyTypes: ["npm-dev"] },
    },
    {
      name: "not-to-unresolvable",
      severity: "error",
      comment: "Imports that don't resolve break the build.",
      from: {},
      to: { couldNotResolve: true },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "^(\\.next|node_modules)/" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
      mainFields: ["module", "main", "types", "typings"],
    },
    reporterOptions: {
      text: { highlightFocused: true },
    },
  },
};
