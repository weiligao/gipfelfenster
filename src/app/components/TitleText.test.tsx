import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { getMessages } from "@/lib/i18n";
import { UNKNOWN_LANGUAGE } from "@/lib/tours/titles";
import { TitleText } from "./TitleText";

const html = (lang: string) =>
  renderToStaticMarkup(<TitleText of={{ title: "Le Sommet", lang }} messages={getMessages("de")} />);

it("marks a title in another language than the page's, and none whose language isn't known", () => {
  expect(html("fr")).toBe('<span lang="fr">Le Sommet</span>');
  expect(html("de")).toBe("Le Sommet");
  expect(html(UNKNOWN_LANGUAGE)).toBe("Le Sommet");
});
