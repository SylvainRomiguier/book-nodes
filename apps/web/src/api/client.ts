import { healthSchema, type HealthDto } from "@book-nodes/shared";

/** Typed fetch wrapper around the API. Validation uses the shared zod schema. */
export async function fetchHealth(): Promise<HealthDto> {
  const res = await fetch("/api/health");
  if (!res.ok) throw new Error(`GET /api/health failed: ${res.status}`);
  return healthSchema.parse(await res.json());
}
