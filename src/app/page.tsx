import { getMessages } from "@/lib/i18n";
import { LogoMark } from "./components/LogoMark";

export default function HomePage() {
  const messages = getMessages("de");
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-12">
      <header>
        <h1 className="flex items-center gap-3 text-3xl font-bold">
          <LogoMark />
          {messages.home.heading}
        </h1>
        <p className="mt-2 text-lg">{messages.home.tagline}</p>
      </header>
      <p>{messages.home.comingSoon}</p>
      <aside aria-labelledby="disclaimer-title" className="rounded-md border border-current/20 p-4 text-sm">
        <h2 id="disclaimer-title" className="font-semibold">
          {messages.disclaimer.title}
        </h2>
        <p className="mt-1">{messages.disclaimer.text}</p>
      </aside>
    </main>
  );
}
