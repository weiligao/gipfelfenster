"use client";

/**
 * The day of a tour's page: a GET form that reloads the page for the chosen date. It submits
 * on change; without JavaScript, with its button.
 */
export function DateSelect({
  dates,
  date,
  labels,
}: {
  /** [YYYY-MM-DD, label] pairs. */
  dates: readonly (readonly [string, string])[];
  date: string;
  labels: { date: string; show: string };
}) {
  return (
    <form method="get" className="flex items-center gap-2">
      <label htmlFor="tour-date" className="text-sm font-medium text-rock-600">
        {labels.date}
      </label>
      <select
        id="tour-date"
        name="date"
        defaultValue={date}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
        className="rounded-md border border-rock-200 bg-surface px-2 py-1 text-sm text-rock-800 hover:border-rock-300"
      >
        {dates.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <noscript>
        <button
          type="submit"
          className="rounded-md border border-rock-300 bg-surface px-3 py-1 text-sm text-rock-700 hover:bg-rock-100"
        >
          {labels.show}
        </button>
      </noscript>
    </form>
  );
}
