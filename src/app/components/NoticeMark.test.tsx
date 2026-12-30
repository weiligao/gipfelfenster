import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { de } from "@/lib/i18n/de";
import type { TourClosure } from "@/lib/notices/closures";
import type { TourSummary } from "@/lib/tours/summary";
import { NoticeMark } from "./NoticeMark";

const sourced = <T,>(value: T) => ({
  value,
  source: { name: "Quelle", url: "https://example.org" },
  asOf: "2026-12-14T03:00:00.000Z",
  license: { name: "Lizenz", url: "https://example.org" },
  method: "stated" as const,
});

const each = <T,>(value: T) => ({ de: value, fr: value, it: value, en: value });

const closure: TourClosure = {
  network: "hiking",
  period: null,
  texts: each({ title: "Weg", reason: "Steinschlag", dates: "bis auf Weiteres", text: null, url: null }),
  hasDetour: false,
  mapUrl: "https://example.org/map",
  stretches: [],
  waypoints: ["Hütte"],
};

const zone = {
  range: "Platz",
  zone: "Nord",
  outline: [],
  page: each("https://example.org/range"),
  times: [{ from: "08:00", to: "12:00" }],
  notice: null,
  parts: [],
  waypoints: ["Hütte"],
};

const closures = sourced([closure]);
const firing = sourced({ ranges: [], isPublished: true, firing: [zone] });

/** The mark's icons, as markup. */
function icons(tour: Pick<TourSummary, "closures" | "firing">): string[] {
  const html = renderToStaticMarkup(<NoticeMark id="mark" tour={tour} messages={de} />);
  return html.split("</button>")[0]?.match(/<svg.*?<\/svg>/g) ?? [];
}

describe("NoticeMark", () => {
  it("has an icon of its own for a closure and for firing, and both where a tour has both", () => {
    const [barrier, ...noMore] = icons({ closures, firing: null });
    const [crosshairs, ...none] = icons({ closures: null, firing });
    expect([barrier, crosshairs]).toEqual([expect.any(String), expect.any(String)]);
    expect([...noMore, ...none]).toEqual([]);
    expect(barrier).not.toBe(crosshairs);
    expect(icons({ closures, firing })).toEqual([barrier, crosshairs]);
  });

  it("shows nothing without a notice", () => {
    expect(icons({ closures: null, firing: null })).toEqual([]);
  });
});
