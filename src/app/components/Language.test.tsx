// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Locale } from "@/lib/i18n";
import { de } from "@/lib/i18n/de";
import { en } from "@/lib/i18n/en";
import { LanguageMenu } from "./LanguageMenu";
import { LanguageSuggestion } from "./LanguageSuggestion";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next/navigation", () => ({
  usePathname: () => window.location.pathname,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const BOTH: Locale[] = ["de", "en"];
let container: HTMLElement;
let root: Root;

const show = (node: ReactNode) => act(async () => root.render(node));
/** Clicks without leaving the page, which jsdom can't. */
const follow = async (link: Element | null | undefined) => {
  link?.addEventListener("click", (event) => event.preventDefault());
  await act(async () => (link as HTMLElement).click());
};

beforeEach(() => {
  // jsdom has none; the browser's also reports the size once at the start.
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private report: () => void) {}
      observe() {
        this.report();
      }
      disconnect() {}
    },
  );
  localStorage.clear();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("LanguageMenu", () => {
  const links = () => [...container.querySelectorAll("a")].map((link) => link.getAttribute("href"));

  it("leads to the same page with the same filters in each language", async () => {
    window.history.replaceState(null, "", "/?activity=hike&stops=one&stops=both");
    await show(<LanguageMenu messages={de} locales={BOTH} />);
    expect(links()).toEqual(["/?activity=hike&stops=one&stops=both", "/en?activity=hike&stops=one&stops=both"]);
    // Without the code that phones show instead of the name.
    const label = [...container.querySelectorAll("summary > :not([aria-hidden])")].map((part) => part.textContent);
    expect(label.join("")).toBe("Sprache: Deutsch");
    expect(container.querySelector("[aria-current]")?.textContent).toBe("Deutsch");
  });

  it("does so from a page in another language too", async () => {
    window.history.replaceState(null, "", "/en/tour/1?date=2026-12-30");
    await show(<LanguageMenu messages={en} locales={BOTH} />);
    expect(links()).toEqual(["/tour/1?date=2026-12-30", "/en/tour/1?date=2026-12-30"]);
  });

  it("closes with Escape and gives the focus back", async () => {
    await show(<LanguageMenu messages={de} locales={BOTH} />);
    const menu = container.querySelector("details");
    menu?.setAttribute("open", "");
    await act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    expect(menu?.hasAttribute("open")).toBe(false);
    expect(document.activeElement).toBe(container.querySelector("summary"));
  });

  it("is not there while there is only one language", async () => {
    await show(<LanguageMenu messages={de} locales={["de"]} />);
    expect(container.innerHTML).toBe("");
  });
});

describe("LanguageSuggestion", () => {
  const suggestions = { de: de.languageSuggestion, en: en.languageSuggestion };
  const browser = (...languages: string[]) => vi.spyOn(navigator, "languages", "get").mockReturnValue(languages);
  const page = <LanguageSuggestion locale="de" suggestions={suggestions} />;

  it("offers the page and its filters in the browser's language", async () => {
    browser("en-GB", "de");
    await show(page);
    expect(container.querySelector("[role=region]")?.getAttribute("lang")).toBe("en");
    expect(container.textContent).toContain(en.languageSuggestion.text);
    window.history.replaceState(null, "", "/tour/1?date=2026-12-30#reports");
    const link = container.querySelector("a");
    await follow(link);
    expect(link?.getAttribute("href")).toBe("/en/tour/1?date=2026-12-30#reports");
  });

  it("says nothing when the page is in the browser's language, or no page is", async () => {
    browser("de-CH", "en");
    await show(page);
    expect(container.innerHTML).toBe("");
    browser("ja");
    await show(<LanguageSuggestion key="other" locale="de" suggestions={suggestions} />);
    expect(container.innerHTML).toBe("");
  });

  it("stays away once dismissed, and moves the focus on to the main content", async () => {
    browser("en");
    await show(
      <>
        {page}
        <main id="main-content" />
      </>,
    );
    await act(async () => container.querySelector("button")?.click());
    expect(container.querySelector("[role=region]")).toBeNull();
    expect(document.activeElement?.id).toBe("main-content");
    expect(localStorage.getItem("language-suggestion")).toBe("dismissed");
    await show(<LanguageSuggestion key="next page" locale="de" suggestions={suggestions} />);
    expect(container.innerHTML).toBe("");
  });

  it("stays away once a language is chosen in the menu", async () => {
    browser("en");
    await show(<LanguageMenu messages={de} locales={BOTH} />);
    await follow(container.querySelector("a"));
    await show(page);
    expect(container.innerHTML).toBe("");
  });

  it("can be dismissed where the browser blocks storage, for as long as the page is open", async () => {
    browser("en");
    for (const method of ["getItem", "setItem"] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new DOMException("blocked", "SecurityError");
      });
    }
    await show(page);
    await act(async () => container.querySelector("button")?.click());
    expect(container.innerHTML).toBe("");
  });

  it("keeps scroll space below focused elements while it shows", async () => {
    browser("en");
    await show(page);
    expect(document.documentElement.style.scrollPaddingBottom).toBe("24px");
    await act(async () => container.querySelector("button")?.click());
    expect(document.documentElement.style.scrollPaddingBottom).toBe("");
  });
});
