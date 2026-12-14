/**
 * A displayed value with its origin. Every value the UI shows is a `Sourced<T>`, so the
 * page can link the source, show the age and list the credits its license requires.
 */
export interface Sourced<T> {
  value: T;
  /** Where the value (or the data it was calculated from) comes from. */
  source: { name: string; url: string };
  license: { name: string; url: string };
  /** When the source data was read, as an ISO 8601 timestamp. */
  asOf: string;
  /**
   * stated: taken as is from the source; parsed: read from the source's text or
   * converted to another scale; calculated: worked out by Gipfelfenster (the UI says so).
   */
  method: "stated" | "parsed" | "calculated";
}
