// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { de } from "@/lib/i18n/de";
import { stageMarks } from "./colors";
import { MapLegend } from "./MapLegend";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("switches each kind of stages the tour has, and keeps the entry of one switched off", async () => {
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  const onHide = vi.fn();
  const render = (next: number[]) =>
    act(async () =>
      root.render(
        <MapLegend
          hasVariants
          stages={stageMarks(1, [1, 2], { previous: [3], next }, { previous: 0, next: 0 })}
          hidden={{ previous: true, next: false }}
          onHide={onHide}
          messages={de}
        />,
      ),
    );
  const boxes = () =>
    [...container.querySelectorAll("label")].map((label) => [label.textContent, label.querySelector("input")?.checked]);
  await render([4]);
  expect(container.querySelector("li")?.textContent).toBe("Weitere Varianten");
  expect(boxes()).toEqual([
    ["Vorherige Etappen", false],
    ["Nächste Etappen", true],
  ]);
  await act(async () => container.querySelectorAll("input").forEach((input) => input.click()));
  expect(onHide.mock.calls).toEqual([
    ["previous", false],
    ["next", true],
  ]);
  await render([]);
  expect(boxes()).toEqual([["Vorherige Etappen", false]]);
  await act(async () => root.unmount());
  container.remove();
});
