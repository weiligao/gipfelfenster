// An in-memory stand-in for the Upstash Redis REST API, for tests: the browser tests'
// app server talks to it over HTTP (e2e/start.ts), and unit tests route the
// client's fetch calls to it (src/server/auth/*.test.ts). It knows only the commands
// the app uses.

type Value = string | Map<string, string> | Set<string>;
type Reply = { result: unknown } | { error: string };

interface Entry {
  value: Value;
  /** Milliseconds since the epoch, or null for no expiry. */
  expiresAt: number | null;
}

export interface FakeUpstashOptions {
  /** Keys to start with (string values). */
  seed?: Map<string, string>;
  /** Refuse every command but reads, like the read-only token. */
  readOnly?: boolean;
  /** The clock, so unit tests can use fake timers. */
  now?: () => number;
}

const READS = new Set(["get", "exists", "ttl", "hget", "hgetall", "hkeys", "smembers"]);

export function createFakeUpstash({ seed = new Map(), readOnly = false, now = Date.now }: FakeUpstashOptions = {}) {
  const data = new Map<string, Entry>();
  for (const [key, value] of seed) {
    data.set(key, { value, expiresAt: null });
  }

  function entry(key: string): Entry | undefined {
    const found = data.get(key);
    if (found?.expiresAt !== null && found !== undefined && found.expiresAt <= now()) {
      data.delete(key);
      return undefined;
    }
    return found;
  }

  function hash(key: string): Map<string, string> {
    const found = entry(key);
    if (found?.value instanceof Map) {
      return found.value;
    }
    const created = new Map<string, string>();
    data.set(key, { value: created, expiresAt: found?.expiresAt ?? null });
    return created;
  }

  function set(key: string): Set<string> {
    const found = entry(key);
    if (found?.value instanceof Set) {
      return found.value;
    }
    const created = new Set<string>();
    data.set(key, { value: created, expiresAt: found?.expiresAt ?? null });
    return created;
  }

  /** Drop hashes and sets that became empty, as Redis does. */
  function prune(key: string) {
    const value = data.get(key)?.value;
    if (value instanceof Map || value instanceof Set) {
      if (value.size === 0) {
        data.delete(key);
      }
    }
  }

  function run(command: unknown[]): Reply {
    const [rawName, ...rawArgs] = command;
    const name = String(rawName).toLowerCase();
    const args = rawArgs.map(String);
    const key = args[0] ?? "";
    if (readOnly && !READS.has(name)) {
      return { error: `NOPERM this user has no permissions to run the '${name}' command` };
    }
    switch (name) {
      case "get": {
        const value = entry(key)?.value;
        return { result: typeof value === "string" ? value : null };
      }
      case "getdel": {
        const value = entry(key)?.value;
        data.delete(key);
        return { result: typeof value === "string" ? value : null };
      }
      case "set": {
        const options = args.slice(2).map((arg) => arg.toLowerCase());
        const ex = options.indexOf("ex");
        const seconds = ex >= 0 ? Number(args[2 + ex + 1]) : null;
        data.set(key, { value: args[1] ?? "", expiresAt: seconds === null ? null : now() + seconds * 1000 });
        return { result: "OK" };
      }
      case "del":
        return { result: args.filter((k) => entry(k) !== undefined && data.delete(k)).length };
      case "rename": {
        const found = entry(key);
        if (!found) {
          return { error: "ERR no such key" };
        }
        data.delete(key);
        data.set(args[1] ?? "", found);
        return { result: "OK" };
      }
      case "exists":
        return { result: args.filter((k) => entry(k) !== undefined).length };
      case "expire": {
        const found = entry(key);
        if (!found) {
          return { result: 0 };
        }
        found.expiresAt = now() + Number(args[1]) * 1000;
        return { result: 1 };
      }
      case "ttl": {
        const found = entry(key);
        if (!found) {
          return { result: -2 };
        }
        return { result: found.expiresAt === null ? -1 : Math.ceil((found.expiresAt - now()) / 1000) };
      }
      case "hset": {
        const fields = hash(key);
        let added = 0;
        for (let i = 1; i + 1 < args.length; i += 2) {
          added += fields.has(args[i] ?? "") ? 0 : 1;
          fields.set(args[i] ?? "", args[i + 1] ?? "");
        }
        return { result: added };
      }
      case "hget": {
        const value = entry(key)?.value;
        return { result: value instanceof Map ? (value.get(args[1] ?? "") ?? null) : null };
      }
      case "hgetall": {
        const value = entry(key)?.value;
        return { result: value instanceof Map ? [...value].flat() : [] };
      }
      case "hkeys": {
        const value = entry(key)?.value;
        return { result: value instanceof Map ? [...value.keys()] : [] };
      }
      case "hdel": {
        const value = entry(key)?.value;
        const removed = value instanceof Map ? args.slice(1).filter((field) => value.delete(field)).length : 0;
        prune(key);
        return { result: removed };
      }
      case "sadd": {
        const members = set(key);
        const before = members.size;
        args.slice(1).forEach((member) => members.add(member));
        return { result: members.size - before };
      }
      case "srem": {
        const value = entry(key)?.value;
        const removed = value instanceof Set ? args.slice(1).filter((member) => value.delete(member)).length : 0;
        prune(key);
        return { result: removed };
      }
      case "smembers": {
        const value = entry(key)?.value;
        return { result: value instanceof Set ? [...value] : [] };
      }
      // The rate limits' script (src/server/rate-limit.ts), which has requests left here.
      case "eval":
      case "evalsha":
        return { result: [1, 1] };
      default:
        return { error: `ERR command not supported by the fake: ${name}` };
    }
  }

  /** Base64-encode every string in a result, as Upstash does for `Upstash-Encoding: base64`. */
  function encode(value: unknown): unknown {
    if (typeof value === "string") {
      return Buffer.from(value).toString("base64");
    }
    return Array.isArray(value) ? value.map(encode) : value;
  }

  /**
   * Answer one REST request: `POST /` with one command, or `POST /pipeline` or
   * `/multi-exec` with several.
   */
  function handle(path: string, body: string, base64: boolean): { status: number; json: unknown } {
    const reply = (r: Reply) => ("result" in r && base64 ? { result: encode(r.result) } : r);
    const parsed = JSON.parse(body || "[]") as unknown[];
    if (path.endsWith("/pipeline") || path.endsWith("/multi-exec")) {
      return { status: 200, json: (parsed as unknown[][]).map((command) => reply(run(command))) };
    }
    const result = run(parsed);
    return { status: "error" in result ? 400 : 200, json: reply(result) };
  }

  /** A `fetch` that answers requests to the fake, for unit tests. */
  async function fetchFake(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const headers = new Headers(init?.headers);
    const { status, json } = handle(
      url.pathname,
      String(init?.body ?? ""),
      headers.get("upstash-encoding") === "base64",
    );
    return new Response(JSON.stringify(json), { status, headers: { "content-type": "application/json" } });
  }

  return { handle, fetch: fetchFake, keys: () => [...data.keys()].filter((key) => entry(key) !== undefined), data };
}
