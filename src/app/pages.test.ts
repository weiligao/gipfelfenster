import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";

const rewrites = async () => (await nextConfig.rewrites?.()) as { source: string; destination: string }[];

describe("the addresses of the German pages", () => {
  it("lead to every page in [lang]/", async () => {
    const folders = readdirSync("src/app/[lang]", { withFileTypes: true }).filter(
      (entry) => entry.isDirectory() && !entry.name.startsWith("["),
    );
    const pages = (await rewrites()).filter(({ source }) => source.startsWith("/:page"));
    expect(pages).toHaveLength(2);
    for (const { source } of pages) {
      const listed = /\((.*?)\)/.exec(source)?.[1];
      expect(listed?.split("|").sort()).toEqual(folders.map(({ name }) => name).sort());
    }
  });

  it("never lead to one with a slash at the end, where a clicked link ends on the not-found page on Vercel", async () => {
    // Next.js itself drops the slash, so no browser test sees it.
    for (const { destination } of await rewrites()) {
      expect(destination).not.toMatch(/\*|.\/$/);
    }
  });
});
