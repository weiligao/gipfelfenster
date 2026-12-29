import type { Messages } from "@/lib/i18n";
import { UNKNOWN_LANGUAGE, type ShownTitle } from "@/lib/tours/titles";

/** A tour's title, marked with its language where that isn't the page's, so screen readers pronounce it right. */
export function TitleText({ of: { title, lang }, messages }: { of: ShownTitle; messages: Messages }) {
  return lang === messages.locale || lang === UNKNOWN_LANGUAGE ? title : <span lang={lang}>{title}</span>;
}
