/** The styles a cross-country trail is groomed for, in the order shown. */
export const SKI_STYLES = ["classic", "skating"] as const;
export type SkiStyle = (typeof SKI_STYLES)[number];
