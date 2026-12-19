import { expect, test } from "@playwright/test";

/**
 * For every link that opens a new tab and is followed directly by punctuation, the
 * vertical distance from the link's icon to its last letter and to the punctuation.
 * Both are 0 when they share a line.
 */
function iconOffsets() {
  const offsets: { link: string; lastLetter: number; punctuation: number }[] = [];
  for (const link of document.querySelectorAll<HTMLAnchorElement>("main a[target=_blank]")) {
    const next = link.nextSibling;
    const icon = link.querySelector("svg");
    if (!icon || !(next instanceof Text) || !/^[.,;:]/.test(next.data)) {
      continue;
    }
    const range = document.createRange();
    range.setStart(next, 0);
    range.setEnd(next, 1);
    const punctuation = range.getBoundingClientRect().top;
    // The link's own text, not the screen-reader text that follows it.
    const text = link.firstChild;
    if (!(text instanceof Text)) {
      continue;
    }
    range.setStart(text, text.length - 1);
    range.setEnd(text, text.length);
    const lastLetter = range.getBoundingClientRect().top;
    const iconTop = icon.getBoundingClientRect().top;
    // Glyph boxes and the icon differ by a few pixels on the same line.
    offsets.push({
      link: link.textContent,
      lastLetter: Math.abs(iconTop - lastLetter) > 8 ? 1 : 0,
      punctuation: Math.abs(iconTop - punctuation) > 8 ? 1 : 0,
    });
  }
  return offsets;
}

for (const path of ["/legal", "/privacy"]) {
  test(`on ${path}, a new-tab link's icon stays with its last word and the punctuation after it`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // Many widths: whether a line ends right at the icon depends on the exact width.
    for (let width = 320; width <= 1280; width += 6) {
      await page.setViewportSize({ width, height: 800 });
      const offsets = await page.evaluate(iconOffsets);
      expect(offsets.length, "links followed by punctuation").toBeGreaterThan(0);
      const broken = offsets.filter((o) => o.lastLetter || o.punctuation).map((o) => o.link);
      expect(broken, `at ${width}px`).toEqual([]);
    }
  });
}
