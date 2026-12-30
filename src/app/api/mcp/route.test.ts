import { beforeEach, describe, expect, it, vi } from "vitest";
import { searchDay } from "@/server/search";
import { POST } from "./route";

vi.mock("@/server/search", () => ({ searchDay: vi.fn(), searchTourPage: vi.fn(), findStations: vi.fn() }));

function rpc(method: string, params: unknown, headers: Record<string, string> = {}) {
  return new Request("https://example.test/api/mcp", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-06-18",
      ...headers,
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
}

/** The answer, which can come as JSON or as one server-sent event. */
async function resultOf(response: Response) {
  const text = await response.text();
  const data = text.startsWith("{") ? text : /^data: (.*)$/m.exec(text)?.[1];
  return JSON.parse(data ?? "null").result;
}

beforeEach(() => {
  vi.mocked(searchDay)
    .mockReset()
    .mockResolvedValue({
      results: { total: 0, available: 120, page: 1, pages: 1, hidden: [], tours: [] },
      origin: { id: "8503000", name: "Zürich HB" },
      date: "2026-12-15",
      travelDates: null,
      withTravel: false,
      withWeather: false,
      forecast: null,
      bulletin: null,
    });
});

describe("POST /api/mcp", () => {
  it("lists the tools, all read-only", async () => {
    const { tools } = await resultOf(await POST(rpc("tools/list", {})));
    expect(tools.map(({ name }: { name: string }) => name).sort()).toEqual([
      "get_reference_data",
      "get_tour_details",
      "search_tours",
    ]);
    expect(tools.every(({ annotations }: { annotations: { readOnlyHint: boolean } }) => annotations.readOnlyHint)).toBe(
      true,
    );
  });

  it("runs a tool", async () => {
    const result = await resultOf(
      await POST(rpc("tools/call", { name: "search_tours", arguments: { activity: "hike" } })),
    );
    expect(result.isError).toBeFalsy();
    expect(JSON.parse(result.content[0].text)).toMatchObject({ total: 0, total_without_filters: 120 });
    expect(vi.mocked(searchDay).mock.calls[0]?.[0]).toMatchObject({ activity: "hiking" });
  });

  it("refuses invalid arguments before searching", async () => {
    const result = await resultOf(await POST(rpc("tools/call", { name: "search_tours", arguments: { page: 0 } })));
    expect(result.isError).toBe(true);
    expect(searchDay).not.toHaveBeenCalled();
  });

  it("ends a subscription to tool changes at once, instead of holding the stream open", async () => {
    const response = await POST(
      rpc(
        "subscriptions/listen",
        {
          notifications: { toolsListChanged: true },
          _meta: {
            "io.modelcontextprotocol/protocolVersion": "2026-07-28",
            "io.modelcontextprotocol/clientCapabilities": {},
          },
        },
        { "mcp-protocol-version": "2026-07-28", "mcp-method": "subscriptions/listen" },
      ),
    );
    // Reads to the end of the stream, so this times out if the server keeps it open.
    expect(await response.text()).toContain('"resultType":"complete"');
  });
});
