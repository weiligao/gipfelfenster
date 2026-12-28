"use client";

import Link, { useLinkStatus } from "next/link";
import type { ReactNode } from "react";
import { tourPagePath, tourSearchQuery, type TourSearch } from "@/lib/tour-search";
import { rememberPlace } from "./list-place";

/** Dimmed while the page loads, as the server renders it for the day. */
function Label({ children }: { children: ReactNode }) {
  const { pending } = useLinkStatus();
  return <span className={pending ? "opacity-60" : ""}>{children}</span>;
}

/** Leads from the list or the map to a tour's own page, and remembers where one was. */
export function TourPageLink({
  id,
  search,
  hash = "",
  label,
  className,
  children,
}: {
  id: number;
  search: TourSearch;
  /** A section of the page, e.g. "#closures". */
  hash?: string;
  label?: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={`${tourPagePath(id, search)}${hash}`}
      // Rendered for the day when asked for, not for every row in view, nor for crawlers.
      prefetch={false}
      rel="nofollow"
      aria-label={label}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) {
          return;
        }
        if (search.view === "map") {
          const map = `/${tourSearchQuery({ ...search, tour: id })}`;
          // Also for the browser's Back: the map opens with this tour chosen again.
          window.history.replaceState(null, "", map);
          rememberPlace(map);
        } else {
          rememberPlace(`/${tourSearchQuery(search, search.page)}#tour-${id}`);
        }
      }}
      className={className}
    >
      <Label>{children}</Label>
    </Link>
  );
}
