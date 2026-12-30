import { createContext } from "react";
import type { StageKind, Stages } from "./colors";

/** At first, the first stages. */
export const FIRST_PARTS: Stages<number> = { previous: 0, next: 0 };

/** At first, both are on the map. */
export const NONE_HIDDEN: Stages<boolean> = { previous: false, next: false };

/** Which part of the stages the map shows (`partsOf`), chosen below their tables. */
export const StagePartsContext = createContext<{
  shown: Stages<number>;
  choose: (kind: StageKind, part: number) => void;
}>({ shown: FIRST_PARTS, choose: () => {} });
