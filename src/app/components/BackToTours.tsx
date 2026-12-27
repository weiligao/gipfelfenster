"use client";

import { useState } from "react";
import type { Messages } from "@/lib/i18n";
import { BackLink } from "./BackLink";
import { lastPlace } from "./list-place";

/** Back to where the visitor chose the tour, or to `fallback` when they came by a link. */
export function BackToTours({ fallback, messages }: { fallback: string; messages: Messages }) {
  const [href] = useState(() => lastPlace() ?? fallback);
  return (
    <BackLink href={href} className="self-start">
      {messages.tourPage.back}
    </BackLink>
  );
}
