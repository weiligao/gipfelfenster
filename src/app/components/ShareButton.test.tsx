// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { de } from "@/lib/i18n/de";
import { ShareButton } from "./ShareButton";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const writeText = vi.fn<(text: string) => Promise<void>>();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("navigator", { clipboard: { writeText } });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("shows each note for its own time, also when one shares again meanwhile", async () => {
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  await act(async () => root.render(<ShareButton path="/tour/1" title="Tour" messages={de} />));
  const share = () => act(async () => container.querySelector("button")?.click());
  const pass = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));
  const note = () => container.querySelector("[role=status]")?.textContent;

  writeText.mockRejectedValueOnce(new Error("refused"));
  await share();
  expect(note()).toBe(de.share.copyFailed);
  await pass(7000);

  writeText.mockResolvedValue();
  await share();
  expect(note()).toBe(de.share.copied);
  // The failure's 8 seconds are over by now, the 2 of this note aren't.
  await pass(1500);
  expect(note()).toBe(de.share.copied);
  await share();
  await pass(1500);
  expect(note()).toBe(de.share.copied);
  await pass(600);
  expect(note()).toBe("");

  await act(async () => root.unmount());
  container.remove();
});
