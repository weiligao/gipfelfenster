import type { Messages } from "@/lib/i18n";
import { WarningIcon } from "./WarningIcon";

export function Disclaimer({ messages }: { messages: Messages }) {
  return (
    <aside
      aria-label={messages.disclaimer.title}
      className="flex items-start gap-3 rounded-lg border border-rock-200 bg-surface px-4 py-3 text-sm text-rock-700"
    >
      <WarningIcon className="mt-px h-5 w-5" />
      <p>{messages.disclaimer.text}</p>
    </aside>
  );
}
