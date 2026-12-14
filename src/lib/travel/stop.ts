/** A public transport stop: its Swiss stop number (e.g. "8503000") and name. */
export interface TravelStop {
  id: string;
  name: string;
}

/** "HH:MM" for minutes after midnight; times past midnight wrap to the next day's clock. */
export function clockTime(minutes: number): string {
  const day = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(day / 60)).padStart(2, "0")}:${String(day % 60).padStart(2, "0")}`;
}
