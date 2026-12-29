import { ContentPage } from "@/app/components/ContentPage";
import { pageLocale } from "@/app/page-locale";
import { pageMetadata } from "@/app/seo";
import { getMessages } from "@/lib/i18n";
import * as de from "./de";
import * as en from "./en";
import * as fr from "./fr";
import * as it from "./it";

// Like the calculations page, written per language in the files here, not in the UI dictionary.
const TEXTS = { de, en, fr, it };

export async function generateMetadata() {
  const locale = await pageLocale();
  const { metaTitle, description } = TEXTS[locale];
  return pageMetadata({ locale, path: "/mcp", title: metaTitle, description });
}

export default async function McpPage() {
  const locale = await pageLocale();
  const { title, updated, Content } = TEXTS[locale];
  return (
    <ContentPage messages={getMessages(locale)} title={title} updated={updated}>
      <Content />
    </ContentPage>
  );
}
