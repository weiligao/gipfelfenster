import { z } from "zod";

/** A GeoJSON point as Camptocamp sends it: a JSON string in EPSG:3857. */
export const pointSchema = z
  .string()
  .transform((geom, ctx): unknown => {
    try {
      return JSON.parse(geom);
    } catch {
      // A throw would escape safeParse; report it as an issue so the route is "invalid".
      ctx.addIssue({ code: "custom", message: "geom is not JSON" });
      return z.NEVER;
    }
  })
  .pipe(z.object({ type: z.literal("Point"), coordinates: z.tuple([z.number(), z.number()]) }));
