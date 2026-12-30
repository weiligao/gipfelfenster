import { Client } from "pg";

/** The day (YYYY-MM-DD, Swiss time) the sample tours in `E2E_DATABASE_URL` were loaded for: their "today". */
export async function sampleDay(): Promise<string> {
  const connectionString = process.env.E2E_DATABASE_URL;
  if (!connectionString) {
    throw new Error("E2E_DATABASE_URL is not set");
  }
  const client = new Client({ connectionString });
  await client.connect();
  try {
    const { rows } = await client.query<{ day: string }>(
      "SELECT value->>'firstDate' AS day FROM meta WHERE key = 'travel'",
    );
    if (!rows[0]) {
      throw new Error("No sample tours in the database: run npm run e2e:db");
    }
    return rows[0].day;
  } finally {
    await client.end();
  }
}

/** The date `days` after `day`, both YYYY-MM-DD. */
export function daysAfter(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
