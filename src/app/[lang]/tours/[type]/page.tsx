import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { BackToHomeLink } from "@/app/components/BackToHomeLink";
import { BrandHeader } from "@/app/components/BrandHeader";
import { Disclaimer } from "@/app/components/Disclaimer";
import { pageLocale } from "@/app/page-locale";
import { pageMetadata } from "@/app/seo";
import { ACTIVITY_PROFILES, isOnSnow, showsClosures } from "@/lib/activities";
import { formatNumber } from "@/lib/format";
import { gradeIn } from "@/lib/grades";
import { fill, getMessages } from "@/lib/i18n";
import { localePath } from "@/lib/i18n/locale";
import { findTourType, gradeSearchPath, tourTypePath, typeSearchPath } from "@/lib/tour-type-pages";
import type { TourActivity } from "@/lib/tours/tour";
import { countTours } from "@/server/search";
import { de } from "./de";
import { en } from "./en";
import { fr } from "./fr";
import { it } from "./it";
import type { Check } from "./texts";

// Written per language in the files here, like the calculations page: the UI dictionary goes along with every page.
const TEXTS = { de, en, fr, it };

interface Props {
  params: Promise<{ type: string }>;
}

async function pageOf({ params }: Props) {
  const locale = await pageLocale();
  const activity = findTourType((await params).type) ?? notFound();
  const messages = getMessages(locale);
  const text = TEXTS[locale];
  return { locale, activity, messages, text, title: fill(text.title, { name: messages.tourTypes[activity] }) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale, activity, text, title } = await pageOf(props);
  return pageMetadata({ locale, path: tourTypePath(activity), title, description: text.types[activity].intro });
}

/** Each value's section on the calculations page. */
const SECTION: Record<Check, string> = {
  travel: "#reisezeit",
  thunderstorm: "#gewitter",
  precipitation: "#niederschlag",
  gusts: "#boeen",
  windChill: "#windchill",
  heat: "#waerme",
  fog: "#nebel",
  snowDepth: "#schneehoehe",
  wetGround: "#nasser-untergrund",
  coldSpell: "#kaelteperiode",
  avalanche: "#lawinengefahr",
  closures: "#sperrungen",
  firing: "#schiessen",
  wildlife: "#wildruhezonen",
};

/** What the type's profile rates or shows, so the list can't say anything else than the ratings do. */
function checksOf(activity: TourActivity): Check[] {
  const profile = ACTIVITY_PROFILES[activity];
  const { weatherLimits: weather } = profile;
  const shown: Record<Check, boolean> = {
    travel: true,
    thunderstorm: weather.thunderstorm !== null,
    precipitation: true,
    gusts: true,
    windChill: true,
    heat: weather.heatC !== null,
    fog: weather.fog,
    snowDepth: profile.snow !== null,
    wetGround: profile.wetGround !== null,
    coldSpell: profile.coldSpell !== null,
    avalanche: profile.avalanche !== null,
    closures: showsClosures(activity),
    firing: true,
    wildlife: isOnSnow(profile),
  };
  return (Object.keys(shown) as Check[]).filter((check) => shown[check]);
}

const h2 = "mb-2 text-lg font-semibold text-rock-800";
const link = "text-glacier-600 underline underline-offset-2 hover:text-glacier-800";

/** A tour type's page, for who looks for such tours with a search engine: what there is, the same on every day, and the way into the search. */
export default async function TourTypePage(props: Props) {
  // The counts come from the database, which a build doesn't have.
  await connection();
  const { locale, activity, messages, text, title } = await pageOf(props);
  const { total, grades, ungraded } = await countTours(activity);
  const { intro, more } = text.types[activity];
  const tours = (count: number) =>
    fill(count === 1 ? text.tour : text.tours, { count: formatNumber(count, messages.intlLocale) });
  return (
    <>
      <BrandHeader messages={messages} />
      <main id="main-content" className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        <BackToHomeLink messages={messages} />
        <h1 className="mb-3 text-2xl font-bold text-rock-900">{title}</h1>
        <div className="space-y-8 leading-relaxed text-rock-700">
          <div className="space-y-3">
            <p>{intro}</p>
            <p>{more}</p>
            <Link
              href={localePath(locale, typeSearchPath(activity))}
              // On Vercel, loading "/" ahead never ends (ARCHITECTURE "Languages").
              prefetch={false}
              className="mt-2 inline-block rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-strong"
            >
              {text.search}
            </Link>
          </div>
          <section aria-labelledby="tours-title">
            <h2 id="tours-title" className={h2}>
              {grades.length > 0 ? text.gradesTitle : text.countTitle}
            </h2>
            <p>{fill(text.total, { tours: tours(total) })}</p>
            {grades.length > 0 && (
              <ul className="mt-3 grid gap-2 text-sm min-[400px]:grid-cols-2 sm:grid-cols-3">
                {grades.map(({ place, label, count }) => (
                  <li key={place}>
                    <Link
                      href={localePath(locale, gradeSearchPath(activity, place))}
                      // A search rendered when asked for, not for crawlers.
                      prefetch={false}
                      rel="nofollow"
                      className="flex justify-between gap-3 rounded-md border border-rock-200 bg-surface px-3 py-2 hover:border-rock-400 hover:underline"
                    >
                      <span className="font-semibold text-rock-800">{gradeIn(messages, label)}</span>{" "}
                      <span className="tabular-nums">{tours(count)}</span>
                    </Link>
                  </li>
                ))}
                {ungraded > 0 && (
                  <li className="flex justify-between gap-3 px-3 py-2">
                    <span>{text.ungraded}</span> <span className="tabular-nums">{tours(ungraded)}</span>
                  </li>
                )}
              </ul>
            )}
          </section>
          <section aria-labelledby="checks-title">
            <h2 id="checks-title" className={h2}>
              {text.checksTitle}
            </h2>
            <p>{text.checksIntro}</p>
            <ul className="mt-2 list-disc gap-x-8 pl-5 sm:columns-2">
              {checksOf(activity).map((check) => (
                <li key={check}>
                  <Link href={localePath(locale, `/berechnungen${SECTION[check]}`)} className={link}>
                    {text.checks[check]}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <Disclaimer messages={messages} />
        </div>
      </main>
    </>
  );
}
