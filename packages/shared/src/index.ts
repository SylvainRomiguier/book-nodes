import { z } from "zod";

/**
 * Contracts shared between the API and the web app. Every DTO that crosses the
 * HTTP boundary lives here so the two apps cannot drift silently.
 */

export const healthSchema = z.object({ status: z.string() });
export type HealthDto = z.infer<typeof healthSchema>;

/** One guided step of a story-structure method. */
export const methodStepSchema = z.object({
  key: z.string().min(1),
  title: z.string().min(1),
  guidance: z.string(),
  prompt: z.string().optional(),
  input: z.object({
    type: z.enum(["text", "longform", "list", "select"]),
    options: z.array(z.string()).optional(),
    required: z.boolean(),
  }),
  produces: z.string().min(1).optional(),
  suggestWithAi: z.boolean().optional(),
});
export type MethodStepDto = z.infer<typeof methodStepSchema>;

/** A whole story-structure method, shipped as data. */
export const methodDefinitionSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  steps: z.array(methodStepSchema).min(1),
});
export type MethodDefinitionDto = z.infer<typeof methodDefinitionSchema>;
