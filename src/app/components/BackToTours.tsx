"use client";

import { useState } from "react";
import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locales";
import { BackLink } from "./BackLink";
import { lastPlace } from "./list-place";

/** Back to where the visitor chose the tour, or to `fallback` when they came by a link. */
export function BackToTours({ fallback, messages }: { fallback: string; messages: Messages }) {
  const [path] = useState(() => lastPlace() ?? fallback);
  return <BackLink href={localePath(messages.locale, path)}>{messages.tourPage.back}</BackLink>;
}
