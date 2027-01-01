import type { NextConfig } from "next";
import { version } from "./package.json";

const isDev = process.env.NODE_ENV === "development";
const isProduction = process.env.VERCEL_ENV === "production";

// Content-Security-Policy for the Next.js App Router (no nonces).
// 'unsafe-inline' on script-src/style-src is required by the App Router's inline
// hydration scripts and Tailwind's runtime styles. 'unsafe-eval' is development only.
// The Vercel preview toolbar needs vercel.live outside production.
// The map fetches its tiles from swisstopo; its worker is a file of this site, started from a blob.
// Vercel Analytics and Speed Insights load their script from and send to /_vercel/* on
// this site, so 'self' covers them. In development they load a debug script (console
// logging only, nothing sent) from va.vercel-scripts.com instead.
const VERCEL_PREVIEW_HOSTS = "https://vercel.live https://vercel.com";
const VERCEL_DEBUG_SCRIPTS = "https://va.vercel-scripts.com";
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? ` 'unsafe-eval' ${VERCEL_DEBUG_SCRIPTS}` : ""}${!isProduction ? ` ${VERCEL_PREVIEW_HOSTS}` : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob:",
  `connect-src 'self' https://wmts.geo.admin.ch${!isProduction ? ` ${VERCEL_PREVIEW_HOSTS}` : ""}`,
  `frame-src ${!isProduction ? "https://vercel.live" : "'none'"}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  // default-src doesn't cover where forms submit; the filter and sort forms submit to "/".
  "form-action 'self'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: CSP },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

/** The folders of src/app/[lang]/ (src/app/pages.test.ts compares them): a page that isn't here answers 404 in German. */
const PAGES = ["tour", "tours", "berechnungen", "mcp", "privacy", "legal", "login", "account", "favorites", "hidden"];

const nextConfig: NextConfig = {
  // Don't generate AGENTS.md in the repo root on `next dev`.
  agentRules: false,
  experimental: {
    // Don't add upgrade instructions to AGENTS.md on `next dev`: Dependabot proposes upgrades.
    agentUpgrade: false,
  },
  // Shown in the footer next to the release notes link.
  env: {
    NEXT_PUBLIC_APP_VERSION: `v${version}`,
  },
  // The pages are in src/app/[lang]/. German ones have no language in the address: "/tour/1" is
  // served by "/de/tour/1", and a visible "/de/…" leads to "/…". Redirects only look at the
  // address asked for, never at a rewritten one, so the two don't loop.
  async redirects() {
    return [
      { source: "/de", destination: "/", permanent: true },
      { source: "/de/:path*", destination: "/:path*", permanent: true },
    ];
  },
  async rewrites() {
    return [
      { source: "/", destination: "/de" },
      // Not one rule with ":path*": without a path it leads to "/de/mcp/", where Vercel doesn't find a clicked link's page.
      { source: `/:page(${PAGES.join("|")})`, destination: "/de/:page" },
      { source: `/:page(${PAGES.join("|")})/:path+`, destination: "/de/:page/:path+" },
    ];
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
