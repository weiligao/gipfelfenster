import { expect, test } from "./fixtures";

test("the MCP endpoint answers a search with sources and licenses", async ({ request }) => {
  const response = await request.post("/api/mcp", {
    headers: { accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18" },
    data: {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "search_tours", arguments: { activity: "ski-tour" } },
    },
  });
  expect(response.ok()).toBe(true);
  const body = await response.text();
  // JSON, or one server-sent event with it.
  const data = body.startsWith("{") ? body : (/^data: (.*)$/m.exec(body)?.[1] ?? "");
  const answer = JSON.parse(JSON.parse(data).result.content[0].text);
  expect(answer.tours.length).toBeGreaterThan(0);
  expect(answer.sources).toContainEqual(
    expect.objectContaining({ name: "Camptocamp", license: expect.objectContaining({ name: "CC BY-SA 3.0" }) }),
  );
});

test("the footer leads to the page on connecting an assistant", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "MCP-Schnittstelle" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("MCP-Schnittstelle für KI-Assistenten");
  await expect(page.getByRole("region", { name: "Adresse der Schnittstelle" })).toHaveText(
    "https://gipfelfenster.vercel.app/api/mcp",
  );
});
