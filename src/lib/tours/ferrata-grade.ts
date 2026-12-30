import type { TourSource } from "./sources";

/**
 * OpenStreetMap's grade of a via ferrata whose own source has none, as the via ferrata import stores it
 * (`source_records`): apart from the tour, as the weekly Camptocamp import writes its tours anew.
 */
export interface FerrataGrade {
  label: string;
  /** The tag there: "3-", "4+". */
  original: string;
  rank: number;
  /** The entry on OpenStreetMap that has it. */
  url: string;
}

/** The kind of these records. */
export const GRADE_RECORD = "grade";

/** The external ID of the record with a tour's grade. */
export const gradeRecordId = (source: TourSource, externalId: string) => `${source}/${externalId}`;
