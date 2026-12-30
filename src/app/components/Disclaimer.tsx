import type { ReactNode } from "react";
import type { Messages } from "@/lib/i18n";
import { WarningIcon } from "./WarningIcon";

/** `children` follow the text. */
export function Disclaimer({ messages, children }: { messages: Messages; children?: ReactNode }) {
  return (
    <aside
      aria-label={messages.disclaimer.title}
      className="flex items-start gap-3 rounded-lg border border-rock-200 bg-surface px-4 py-3 text-sm text-rock-700"
    >
      <WarningIcon className="mt-px h-5 w-5" />
      <div>
        <p>{messages.disclaimer.text}</p>
        {children}
      </div>
    </aside>
  );
}
