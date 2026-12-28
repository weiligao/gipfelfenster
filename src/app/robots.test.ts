import { APP_URL } from "@/lib/app-url";
import robots from "@/app/robots";
import { tourSearchQuery, parseTourSearch } from "@/lib/tour-search";
import { describe, expect, it } from "vitest";

/** Whether a robots.txt path pattern matches a URL path with query, as Google reads `*` and `$`. */
function matches(pattern: string, path: string): boolean {
  const source = pattern
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*")
    .replace(/\\\$$/, "$");
  return new RegExp(`^${source}`).test(path);
}

function disallowed(path: string): boolean {
  const { rules } = robots();
  const rule = Array.isArray(rules) ? rules[0] : rules;
  const patterns = [rule?.disallow ?? []].flat();
  return patterns.some((pattern) => matches(pattern, path));
}

describe("robots", () => {
  it("lets crawlers reach the home page, a search and the content pages", () => {
    expect(disallowed("/")).toBe(false);
    expect(disallowed("/?activity=hike&weather=fair")).toBe(false);
    expect(disallowed("/berechnungen")).toBe(false);
    expect(robots().sitemap).toBe(`${APP_URL}/sitemap.xml`);
  });

  it("keeps them off the API and off the sort, page and map links of a search", () => {
    const search = parseTourSearch({ activity: "hike" });
    expect(disallowed("/api/tours?activity=hike")).toBe(true);
    expect(disallowed(`/${tourSearchQuery({ ...search, sort: "name" }, 1)}`)).toBe(true);
    expect(disallowed(`/${tourSearchQuery({ ...search, order: "desc" }, 1)}`)).toBe(true);
    expect(disallowed(`/${tourSearchQuery(search, 2)}`)).toBe(true);
    expect(disallowed(`/${tourSearchQuery({ ...search, view: "map" })}`)).toBe(true);
    expect(disallowed(`/${tourSearchQuery(search, 1)}`)).toBe(false);
  });
});
