import type { Locale } from "../i18n";
import { clockTime, type TravelStop } from "./stop";

const stopParam = ({ name, id }: TravelStop) => `${encodeURIComponent(name).replace(/%20/g, "+")}_I${id}`;

/**
 * A link into SBB's timetable that opens one journey: the format sbb.ch itself shares
 * (`stops=Name_I<number>~Name_I<number>&day=YYYY-MM-DD&time=HH_MM&moment=dep`, and
 * `selected_trip=0&trip=0_0` to open the first connection from that time). It isn't the one in
 * SBB's guide "Deep Linking SBB Fahrplan", whose `date`/`time` sbb.ch ignores, so SBB may change
 * it; the link then shows the timetable without the journey. `minutes` count from midnight of
 * `date`; a departure after midnight moves to the next day.
 */
export function sbbLink(from: TravelStop, to: TravelStop, date: string, minutes: number, language: Locale): string {
  const day = new Date(`${date}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() + Math.floor(minutes / 1440));
  const params = [
    `stops=${stopParam(from)}%7E${stopParam(to)}`,
    `day=${day.toISOString().slice(0, 10)}`,
    `time=${clockTime(minutes).replace(":", "_")}`,
    "moment=dep",
    "selected_trip=0",
    "trip=0_0",
  ];
  return `https://www.sbb.ch/${language}?${params.join("&")}`;
}

/** SBB's timetable between two stops on a day, for a stop we have no travel times to. */
export function sbbSearchLink(from: TravelStop, to: TravelStop, date: string, language: Locale): string {
  return `https://www.sbb.ch/${language}?stops=${stopParam(from)}%7E${stopParam(to)}&day=${date}`;
}

/** SBB's page on bikes on trains: tickets, reservation and where there is none. */
export const SBB_BIKES_URL: Record<Locale, string> = {
  de: "https://www.sbb.ch/de/reiseinformationen/individuelle-beduerfnisse/reisen-mit-velos/velotransport-zug.html",
  fr: "https://www.sbb.ch/fr/informations-voyages/besoins-individuels/voyager-avec-velo/transport-velo-train.html",
  it: "https://www.sbb.ch/it/informazioni-viaggio/esigenze-individuali/viaggiare-con-bici/trasporto-biciclette-treno.html",
  en: "https://www.sbb.ch/en/travel-information/individual-needs/travelling-with-bikes/carriage-bikes-train.html",
};
