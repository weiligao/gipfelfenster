import { describe, expect, it } from "vitest";
import { ACTIVITY_PROFILES } from "@/lib/activities";
import { PUBLIC_LOCALES } from "@/lib/i18n/locale";
import { ACTIVITIES } from "@/lib/tour-search";
import { de } from "./de";
import { en } from "./en";
import { fr } from "./fr";
import { it as italian } from "./it";

const TEXTS = { de, en, fr, it: italian };

describe("the texts of the tour types' pages", () => {
  it.each(PUBLIC_LOCALES)("are a description that search results show whole, and one per type: %s", (locale) => {
    const intros = ACTIVITIES.map((activity) => TEXTS[locale].types[activity].intro);
    expect(intros.filter((intro) => intro.length > 160)).toEqual([]);
    expect(new Set(intros).size).toBe(ACTIVITIES.length);
  });

  it("say from when the weather counts on high alpine tours, and on the others", () => {
    expect(ACTIVITY_PROFILES.mountaineering.weather.from).toBe(4);
    expect(ACTIVITY_PROFILES.hiking.weather.from).toBe(8);
  });
});
