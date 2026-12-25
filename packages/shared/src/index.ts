import { z } from "zod";

/**
 * Contracts shared between the API and the web app. Every DTO that crosses the
 * HTTP boundary lives here so the two apps cannot drift silently.
 */

export const healthSchema = z.object({ status: z.string() });
export type HealthDto = z.infer<typeof healthSchema>;
