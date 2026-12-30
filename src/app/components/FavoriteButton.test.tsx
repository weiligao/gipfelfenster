// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { de } from "@/lib/i18n/de";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** The answers by method and path; a path that isn't here isn't reached. */
let answers: Record<string, { status?: number; body?: unknown }>;
let root: Root;
let container: HTMLElement;

beforeEach(() => {
  // The store lives as long as the page: a new one for each test.
  vi.resetModules();
  answers = {
    "GET /api/account": { body: { signedIn: true, passkeys: [] } },
    "GET /api/favorites": { body: { favorites: [7] } },
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const answer = answers[`${init?.method ?? "GET"} ${url}`];
      if (!answer) {
        throw new Error(`Not reached: ${url}`);
      }
      return new Response(JSON.stringify(answer.body ?? {}), { status: answer.status ?? 200 });
    }),
  );
  container = document.createElement("div");
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

async function show() {
  const { FavoriteButton } = await import("./FavoriteButton");
  const { FavoriteNotice } = await import("./FavoriteNotice");
  await act(async () => {
    root.render(
      <>
        <FavoriteButton tour={{ id: 7, title: "Wildstrubel" }} messages={de} />
        <FavoriteButton tour={{ id: 8, title: "Niesen" }} messages={de} />
        <FavoriteNotice messages={de} />
      </>,
    );
  });
}

const star = (title: string) => container.querySelector<HTMLButtonElement>(`[aria-label="Favorit: ${title}"]`);
const isPressed = (title: string) => star(title)?.getAttribute("aria-pressed") === "true";
const click = (title: string) => act(async () => star(title)?.click());

it("shows the account's favorites, and marks and unmarks a tour", async () => {
  await show();
  expect([isPressed("Wildstrubel"), isPressed("Niesen")]).toEqual([true, false]);

  answers["PUT /api/favorites/8"] = {};
  await click("Niesen");
  expect(isPressed("Niesen")).toBe(true);

  answers["DELETE /api/favorites/7"] = {};
  await click("Wildstrubel");
  expect(isPressed("Wildstrubel")).toBe(false);
  expect(container.querySelector("[role=status]")?.textContent).toBe("");
});

it("takes the mark back and says why when it can't be saved", async () => {
  await show();
  await click("Niesen");
  expect(isPressed("Niesen")).toBe(false);
  expect(container.textContent).toContain(de.favorites.saveFailed);

  answers["PUT /api/favorites/8"] = { status: 409 };
  await click("Niesen");
  expect(isPressed("Niesen")).toBe(false);
  expect(container.textContent).toContain("Du hast schon 100 Favoriten.");
});

it("doesn't change a favorite it couldn't load", async () => {
  delete answers["GET /api/favorites"];
  answers["PUT /api/favorites/7"] = {};
  await show();
  await click("Wildstrubel");
  expect(isPressed("Wildstrubel")).toBe(false);
  expect(container.textContent).toContain(de.favorites.saveFailed);
});
