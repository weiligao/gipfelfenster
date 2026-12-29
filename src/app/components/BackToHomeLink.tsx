import type { Messages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locales";
import { BackLink } from "./BackLink";

/**
 * "Zurück zu Gipfelfenster" above the title of pages without tours (privacy, legal), where the logo link in the header
 * band alone isn't an obvious way back.
 */
export function BackToHomeLink({ messages }: { messages: Messages }) {
  return (
    <BackLink href={localePath(messages.locale, "/")} className="mb-6">
      {messages.header.backToHome}
    </BackLink>
  );
}
