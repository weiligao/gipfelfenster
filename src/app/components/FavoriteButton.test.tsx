// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { de } from "@/lib/i18n/de";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

/** The answers by method and path; a path that isn't here isn't reached. */
let answers: Record<string, { status?: number; body?: unknown }>;
let root: Root;
let container: HTMLElement;

beforeEach(() => {
  // The store lives as long as the page: a new one for each test.
  vi.resetModules();
  answers = {
    "GET /api/account": { body: { signedIn: true, passkeys: [] } },
    "GET /api/favorites": { body: { favorites: [7], hidden: [9] } },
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
  const { HideButton } = await import("./HideButton");
  const { MarkNotice } = await import("./MarkNotice");
  await act(async () => {
    root.render(
      <>
        <FavoriteButton tour={{ id: 7, title: "Wildstrubel" }} messages={de} />
        <FavoriteButton tour={{ id: 8, title: "Niesen" }} messages={de} />
        <HideButton tour={{ id: 7, title: "Wildstrubel" }} messages={de} />
        <HideButton tour={{ id: 8, title: "Niesen" }} messages={de} />
        <HideButton tour={{ id: 9, title: "Tödi" }} messages={de} />
        <MarkNotice messages={de} />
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
  expect(container.textContent).toContain("Du hast bereits 100 Favoriten.");
});

it("doesn't change a favorite it couldn't load", async () => {
  delete answers["GET /api/favorites"];
  answers["PUT /api/favorites/7"] = {};
  await show();
  await click("Wildstrubel");
  expect(isPressed("Wildstrubel")).toBe(false);
  expect(container.textContent).toContain(de.favorites.saveFailed);
});

it("takes a removed favorite off its page at once, back when undone or not saved", async () => {
  const { GoneFavorite } = await import("./FavoriteCard");
  const { MarkNotice } = await import("./MarkNotice");
  await act(async () => {
    root.render(
      <>
        <GoneFavorite tour={{ id: 7, title: "Wildstrubel" }} messages={de} />
        <MarkNotice messages={de} />
      </>,
    );
  });
  await click("Wildstrubel");
  expect(isPressed("Wildstrubel")).toBe(true);
  expect(container.textContent).toContain(de.favorites.saveFailed);

  answers["DELETE /api/favorites/7"] = {};
  refresh.mockClear();
  await click("Wildstrubel");
  expect(star("Wildstrubel")).toBeNull();
  expect(container.textContent).toContain("«Wildstrubel» aus den Favoriten entfernt.");
  expect(refresh).toHaveBeenCalledOnce();

  answers["PUT /api/favorites/7"] = {};
  const undo = [...container.querySelectorAll("button")].find((button) => button.textContent === "Rückgängig");
  await act(async () => undo?.click());
  expect(isPressed("Wildstrubel")).toBe(true);
});

const hide = (title: string) => container.querySelector<HTMLButtonElement>(`[aria-label="Ausblenden: ${title}"]`);
const showAgain = (title: string) =>
  container.querySelector<HTMLButtonElement>(`[aria-label="Wieder anzeigen: ${title}"]`);
const isHidden = (title: string) => showAgain(title) !== null;

it("hides a tour in place of its star, and undoes both", async () => {
  await show();
  expect([isHidden("Wildstrubel"), isHidden("Tödi")]).toEqual([false, true]);

  answers["PUT /api/hidden/7"] = {};
  refresh.mockClear();
  await act(async () => hide("Wildstrubel")?.click());
  expect([isHidden("Wildstrubel"), isPressed("Wildstrubel")]).toEqual([true, false]);
  expect(container.textContent).toContain("«Wildstrubel» ausgeblendet und aus den Favoriten entfernt.");
  expect(refresh).toHaveBeenCalledOnce();

  // Undone, it is the favorite it was: that mark replaces the other one on the server.
  answers["PUT /api/favorites/7"] = {};
  const undo = [...container.querySelectorAll("button")].find((button) => button.textContent === "Rückgängig");
  await act(async () => undo?.click());
  expect([isHidden("Wildstrubel"), isPressed("Wildstrubel")]).toEqual([false, true]);
  expect(container.querySelector("[role=status]")?.textContent).toBe("");
});

it("shows a hidden tour again, and says so when it can't be saved", async () => {
  await show();
  await act(async () => showAgain("Tödi")?.click());
  expect(isHidden("Tödi")).toBe(true);
  expect(container.textContent).toContain(de.hidden.saveFailed);

  answers["DELETE /api/hidden/9"] = {};
  await act(async () => showAgain("Tödi")?.click());
  expect(isHidden("Tödi")).toBe(false);
});

it("has no button to hide tours for who is signed out", async () => {
  answers["GET /api/account"] = { body: { signedIn: false } };
  await show();
  expect(hide("Wildstrubel")).toBeNull();
  expect(star("Wildstrubel")).not.toBeNull();
});

it("sends quick clicks one after another, so the server doesn't save a star and its hiding at once", async () => {
  await show();
  const sent: string[] = [];
  const held: (() => void)[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => {
      sent.push(`${init?.method} ${url}`);
      return new Promise<Response>((resolve) => held.push(() => resolve(new Response("{}"))));
    }),
  );
  const answer = () => act(async () => held.shift()?.());

  await click("Niesen");
  await act(async () => hide("Niesen")?.click());
  // The page doesn't wait.
  expect(isHidden("Niesen")).toBe(true);
  expect(sent).toEqual(["PUT /api/favorites/8"]);

  await answer();
  expect(sent).toEqual(["PUT /api/favorites/8", "PUT /api/hidden/8"]);
  await answer();
  expect(container.textContent).toContain(de.hidden.undo);
});
