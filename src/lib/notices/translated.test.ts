import { expect, it } from "vitest";
import { inLanguage } from "./translated";

it("takes the page's language, or German where a stored notice doesn't have it yet", () => {
  expect(inLanguage({ de: "Weg", en: "Trail", fr: "Chemin" }, "fr")).toBe("Chemin");
  expect(inLanguage({ de: "Weg", en: "Trail" }, "it")).toBe("Weg");
});
