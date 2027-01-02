import { createMcpHandler } from "mcp-handler";
import { registerTools, SERVER_INSTRUCTIONS } from "@/server/mcp/tools";
import { version } from "../../../../package.json";

export const maxDuration = 30;

/**
 * The public MCP endpoint (Streamable HTTP, stateless) for AI assistants; `/mcp` explains how to connect one. Answered
 * like `/api/tours`, from the search's memory and data cache; it calls no third-party API.
 */
const handler = createMcpHandler(registerTools, {
  serverInfo: { name: "gipfelfenster", version },
  instructions: SERVER_INSTRUCTIONS,
  // The tools only change with a deployment. The SDK announces change notifications by default, and clients then hold
  // a stream open for them until maxDuration cuts it off, over and over (seen in production on another app).
  capabilities: { tools: { listChanged: false } },
});

export { handler as DELETE, handler as GET, handler as POST };
