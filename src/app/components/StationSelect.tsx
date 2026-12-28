"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import type { Messages } from "@/lib/i18n";
import { ORIGINS } from "@/lib/travel/origins";
import type { TravelStop } from "@/lib/travel/stop";
import { StationField } from "./StationField";

/** The station of a tour's page: choosing another shows the page with the travel from there. */
export function StationSelect({ station, messages }: { station: TravelStop; messages: Messages }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const text = messages.filters;
  const pick = ({ id }: TravelStop) => {
    if (id === station.id) {
      return;
    }
    const url = new URL(window.location.href);
    if (id === ORIGINS[0].id) {
      url.searchParams.delete("from");
    } else {
      url.searchParams.set("from", id);
    }
    startTransition(() => router.replace(url.pathname + url.search, { scroll: false }));
  };
  return (
    <div
      className={`col-span-2 grid grid-cols-subgrid items-center sm:flex sm:gap-2 ${pending ? "opacity-60" : ""}`}
      aria-busy={pending}
    >
      <span className="text-sm font-medium text-rock-600">{text.station}</span>
      <div className="sm:w-56">
        <StationField
          // A new station from the server (or back and forward) starts the field over.
          key={station.id}
          station={station}
          text={{
            label: text.stationLabel,
            clear: text.stationClear,
            none: text.stationNone,
            failed: text.stationFailed,
          }}
          onPick={pick}
        />
      </div>
    </div>
  );
}
