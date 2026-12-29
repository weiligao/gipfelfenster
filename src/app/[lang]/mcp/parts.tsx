import { APP_URL } from "@/lib/app-url";

// What the MCP page has in common in every language.

export const MCP_URL = `${APP_URL}/api/mcp`;

/** For clients that only run local (stdio) servers. */
export const MCP_REMOTE_CONFIG = `{
  "mcpServers": {
    "gipfelfenster": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "${MCP_URL}"]
    }
  }
}`;

export const code = "rounded bg-rock-100 px-1 py-0.5 text-xs";

/** Scrolls when a line is too long; focusable, so that works by keyboard too, which needs a role and a name. */
export function CodeBlock({ label, children }: { label: string; children: string }) {
  return (
    <pre
      tabIndex={0}
      role="region"
      aria-label={label}
      className="mt-2 overflow-x-auto rounded-md bg-rock-100 px-3 py-2 text-xs text-rock-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-glacier-500"
    >
      <code>{children}</code>
    </pre>
  );
}

export const pageLink = "text-glacier-600 underline underline-offset-2 hover:text-glacier-800";
