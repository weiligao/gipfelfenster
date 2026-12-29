import { ContentPage } from "@/app/components/ContentPage";
import { pageLocale } from "@/app/page-locale";
import { pageMetadata } from "@/app/seo";
import { getMessages } from "@/lib/i18n";
import * as de from "./de";
import * as en from "./en";
import * as fr from "./fr";
import * as it from "./it";

// Long text with links and tables: written per language in the files here, not in the UI dictionary.
const TEXTS = { de, en, fr, it };

export async function generateMetadata() {
  const locale = await pageLocale();
  const { title, description } = TEXTS[locale];
  return pageMetadata({ locale, path: "/berechnungen", title, description });
}

export default async function CalculationsPage() {
  const locale = await pageLocale();
  const { title, updated, Content } = TEXTS[locale];
  return (
    <ContentPage messages={getMessages(locale)} title={title} updated={updated}>
      <Content />
    </ContentPage>
  );
}
