import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

const WORKFLOWS = ".github/workflows";

it("computes travel times after every tour import", () => {
  const imports = readdirSync(WORKFLOWS)
    .filter((file) => file.startsWith("import-"))
    .map((file) => /^name: (".+")$/m.exec(readFileSync(`${WORKFLOWS}/${file}`, "utf8"))?.[1]);
  const after = readFileSync(`${WORKFLOWS}/travel-times.yml`, "utf8").matchAll(/^ {6}- (".+")$/gm);
  expect([...after].map(([, name]) => name).toSorted()).toEqual(imports.toSorted());
});
