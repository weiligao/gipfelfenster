"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { rememberedStation } from "./useRememberedFilters";

/** Shows the page with the travel from the station remembered with the filters, unless its address names one. */
export function RememberedStation() {
  const router = useRouter();
  useEffect(() => {
    const url = new URL(window.location.href);
    const from = rememberedStation();
    if (from !== null && !url.searchParams.has("from")) {
      url.searchParams.set("from", from);
      router.replace(url.pathname + url.search, { scroll: false });
    }
  }, [router]);
  return null;
}
