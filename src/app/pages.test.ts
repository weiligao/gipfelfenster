import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";

describe("the addresses of the German pages", () => {
  it("lead to every page in [lang]/", async () => {
    const folders = readdirSync("src/app/[lang]", { withFileTypes: true }).filter(
      (entry) => entry.isDirectory() && !entry.name.startsWith("["),
    );
    const rewrites = (await nextConfig.rewrites?.()) as { source: string }[];
    const listed = /\((.*?)\)/.exec(rewrites.find(({ source }) => source.startsWith("/:page"))?.source ?? "")?.[1];
    expect(listed?.split("|").sort()).toEqual(folders.map(({ name }) => name).sort());
  });
});
