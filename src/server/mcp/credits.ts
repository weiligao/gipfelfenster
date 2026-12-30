import "server-only";
import type { Locale } from "@/lib/i18n";
import { DEFAULT_LOCALE } from "@/lib/i18n/locale";
import { sourcePage } from "@/lib/i18n/source-page";
import type { Sourced } from "@/lib/sourced";

type Credit = Pick<Sourced<unknown>, "source" | "license" | "asOf" | "method">;

interface Entry {
  name: string;
  license: Credit["license"];
  urls: Set<string>;
  times: Set<string>;
  fields: Record<Credit["method"], Set<string>>;
}

const only = (values: ReadonlySet<string>) => (values.size === 1 ? [...values][0] : undefined);

/**
 * The sources behind one answer. A `Sourced<T>` repeated at each of 20 tours' values would be most of the answer, so
 * the values go in plain and each source is listed once, with its license and which fields it gave.
 */
export class Credits {
  private readonly entries = new Map<string, Entry>();

  /** The sources' pages are linked in `locale`. */
  constructor(private readonly locale: Locale = DEFAULT_LOCALE) {}

  /** `sourced`'s value for the answer's `field`, with its source credited. */
  take<T>(field: string, sourced: Sourced<T> | null): T | null {
    if (sourced === null) {
      return null;
    }
    this.add(field, sourced);
    return sourced.value;
  }

  add(field: string, { source, license, asOf, method }: Credit): void {
    // Camptocamp's routes and reports have different licenses.
    const key = `${source.name}|${license.url}`;
    const entry = this.entries.get(key) ?? {
      name: source.name,
      license,
      urls: new Set(),
      times: new Set(),
      fields: { stated: new Set(), parsed: new Set(), calculated: new Set() },
    };
    entry.urls.add(sourcePage(source.url, this.locale));
    entry.times.add(asOf);
    entry.fields[method].add(field);
    this.entries.set(key, entry);
  }

  /** `url` and `as_of` only where all of a source's values share them: otherwise each tour or station has its own. */
  list() {
    return [...this.entries.values()].map(({ name, license, urls, times, fields }) => ({
      name,
      license,
      url: only(urls),
      as_of: only(times),
      ...Object.fromEntries(
        Object.entries(fields).flatMap(([method, names]) => (names.size > 0 ? [[method, [...names]]] : [])),
      ),
    }));
  }
}
