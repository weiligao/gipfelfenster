import "server-only";
import { parseSkiStyles } from "@/lib/sources/myswitzerland/ski-styles";
import type { SkiStyle } from "@/lib/ski-styles";
import { getWithRetry, type GetOptions } from "@/server/sources/http";

/** The cross-country trails in Switzerland Tourism's API. Only in GitHub Actions, never from the app. */
const TOURS = "https://opendata.myswitzerland.io/v1/tours";
const PAGE = 50;
const USER_AGENT = "Gipfelfenster cross-country trails import (+https://github.com/weiligao/gipfelfenster)";

/** The styles of every cross-country trail by SchweizMobil's number, one page after the other: the API refuses many requests at once. */
export async function fetchSkiStyles(
  apiKey: string,
  options: Omit<GetOptions, "headers" | "userAgent"> = {},
): Promise<Map<string, SkiStyle[]>> {
  const found = new Map<string, SkiStyle[]>();
  let pages = 1;
  for (let page = 0; page < pages; page++) {
    const query = new URLSearchParams({
      "facet.filter": "routestypes:crosscountryskiing",
      lang: "de",
      hitsPerPage: String(PAGE),
      page: String(page),
    });
    const response = await getWithRetry(`${TOURS}?${query}`, {
      ...options,
      userAgent: USER_AGENT,
      headers: { "x-api-key": apiKey },
    });
    if (!response) {
      throw new Error("Switzerland Tourism's API has no list of tours");
    }
    const answer = parseSkiStyles(await response.json());
    pages = answer.pages;
    answer.styles.forEach(([number, styles]) => found.set(number, styles));
  }
  return found;
}
