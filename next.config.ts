import type { NextConfig } from "next";
import { version } from "./package.json";

const isDev = process.env.NODE_ENV === "development";
const isProduction = process.env.VERCEL_ENV === "production";

// Content-Security-Policy for the Next.js App Router (no nonces).
// 'unsafe-inline' on script-src/style-src is required by the App Router's inline
// hydration scripts and Tailwind's runtime styles. 'unsafe-eval' is development only.
// The Vercel preview toolbar needs vercel.live outside production.
// Map tiles (swisstopo) and other third-party hosts are added with the increment that uses them.
// Vercel Analytics and Speed Insights (as in UtoTouren): connect-src covers the beacons,
// script-src the injected scripts.
const VERCEL_HOSTS = "https://vitals.vercel-insights.com https://va.vercel-scripts.com";
const VERCEL_PREVIEW_HOSTS = "https://vercel.live https://vercel.com";
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} ${VERCEL_HOSTS}${!isProduction ? ` ${VERCEL_PREVIEW_HOSTS}` : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob:",
  `connect-src 'self' ${VERCEL_HOSTS}${!isProduction ? ` ${VERCEL_PREVIEW_HOSTS}` : ""}`,
  `frame-src ${!isProduction ? "https://vercel.live" : "'none'"}`,
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: CSP },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  // Don't generate AGENTS.md in the repo root on `next dev`.
  agentRules: false,
  // Shown in the footer next to the release notes link.
  env: {
    NEXT_PUBLIC_APP_VERSION: `v${version}`,
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;
