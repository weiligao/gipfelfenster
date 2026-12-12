import "server-only";

/**
 * Server configuration from environment variables. Values never live in the repo
 * (it is public): set them in Vercel and GitHub, and locally in `.env.local`.
 * `.env.example` lists the names.
 */

/**
 * Home stations as stop IDs (UIC numbers), comma-separated in `HOME_STATIONS`.
 * Personal data (it says roughly where someone lives): never log or commit it.
 */
export function homeStations(env: Partial<Record<string, string>> = process.env): string[] {
  return (env.HOME_STATIONS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id.length > 0);
}
