import type { Clock } from "../domain/identity/ports.js";

/** Real clock; tests inject a FixedClock instead. */
export const systemClock: Clock = { now: () => new Date() };
