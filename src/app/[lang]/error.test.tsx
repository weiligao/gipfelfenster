// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "@/app/components/LocaleProvider";
import { en } from "@/lib/i18n/en";
import ErrorPage from "./error";

// For the language menu.
vi.mock("next/navigation", () => ({ usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const props = (retry = () => {}) => ({ error: new Error("connect ECONNREFUSED"), reset: () => {}, retry });

describe("ErrorPage", () => {
  it("explains in German, without the error's details", () => {
    const html = renderToStaticMarkup(<ErrorPage {...props()} />);
    expect(html).toContain("<h1");
    expect(html).toContain("Es ist ein Fehler aufgetreten");
    expect(html).toContain("Zurück zu Gipfelfenster");
    expect(html).not.toContain("ECONNREFUSED");
  });

  it("speaks the page's language", () => {
    const html = renderToStaticMarkup(
      <LocaleProvider messages={en}>
        <ErrorPage {...props()} />
      </LocaleProvider>,
    );
    expect(html).toContain(en.serverError.title);
    expect(html).toContain('href="/en"');
  });

  it("retries when the button is clicked", async () => {
    const retry = vi.fn();
    const container = document.createElement("div");
    const root = createRoot(container);
    await act(async () => {
      root.render(<ErrorPage {...props(retry)} />);
    });
    const button = [...container.querySelectorAll("button")].find((b) => b.textContent === "Noch einmal versuchen");
    await act(async () => {
      button?.click();
    });
    expect(retry).toHaveBeenCalledOnce();
    await act(async () => {
      root.unmount();
    });
  });
});
