// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { de } from "@/lib/i18n/de";
import { Intro } from "./Intro";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLElement;
let root: Root;

const show = () => act(async () => root.render(<Intro messages={de} />));
const isOpen = () => container.querySelector("dialog")?.open;
const click = (text: string) =>
  act(async () => [...container.querySelectorAll("button")].find((button) => button.textContent === text)?.click());

beforeEach(() => {
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
  vi.spyOn(navigator, "languages", "get").mockReturnValue(["de-CH"]);
  window.history.replaceState(null, "", "/");
  localStorage.clear();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

it("opens on the first visit and stays away once closed", async () => {
  await show();
  expect(isOpen()).toBe(true);
  await click(de.intro.start);
  expect(isOpen()).toBe(false);
  expect(localStorage.getItem("intro")).toBe("seen");

  await act(async () => root.unmount());
  root = createRoot(container);
  await show();
  expect(isOpen()).toBe(false);
  await click(de.intro.open);
  expect(isOpen()).toBe(true);
});

it("doesn't open by itself over a shared search", async () => {
  window.history.replaceState(null, "", "/?activity=hike");
  await show();
  expect(isOpen()).toBe(false);
});

it("waits while the page is offered in another language", async () => {
  vi.spyOn(navigator, "languages", "get").mockReturnValue(["fr-CH"]);
  await show();
  expect(isOpen()).toBe(false);
  localStorage.setItem("language-suggestion", "dismissed");
  await act(async () => root.unmount());
  root = createRoot(container);
  await show();
  expect(isOpen()).toBe(true);
});

it("doesn't open by itself where the browser blocks the storage, as it would each time", async () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  await show();
  expect(isOpen()).toBe(false);
});
