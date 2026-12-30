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
  example: z.string().trim().min(1),
  prompt: z.string().optional(),
  input: z.object({
    type: z.enum(["text", "longform", "list", "select"]),
    options: z.array(z.string()).optional(),
    required: z.boolean(),
  }),
  produces: z.string().min(1).optional(),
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

/** A book in the binder-less top level. */
export const bookSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type BookDto = z.infer<typeof bookSchema>;

export const booksResponseSchema = z.object({ books: z.array(bookSchema) });
export const bookResponseSchema = z.object({ book: bookSchema });

export const authResponseSchema = z.object({ token: z.string() });
export const inviteResponseSchema = z.object({
  rawToken: z.string(),
  expiresAt: z.string(),
  login: z.string(),
});

export const binderItemKindSchema = z.enum(["folder", "document", "note"]);
export type BinderItemKindDto = z.infer<typeof binderItemKindSchema>;

export const binderItemSchema = z.object({
  id: z.string().min(1),
  bookId: z.string().min(1),
  parentId: z.string().nullish(),
  kind: binderItemKindSchema,
  title: z.string(),
  content: z.string().nullish(),
  order: z.number(),
  sourceArtifactId: z.string().nullish(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type BinderItemDto = z.infer<typeof binderItemSchema>;
export const binderTreeResponseSchema = z.object({ items: z.array(binderItemSchema) });
export const binderItemResponseSchema = z.object({ item: binderItemSchema });
export const binderItemsResponseSchema = z.object({ items: z.array(binderItemSchema) });

export const stepAnswerSchema = z.object({
  stepKey: z.string(),
  value: z.unknown(),
  answeredAt: z.string(),
});
export type StepAnswerDto = z.infer<typeof stepAnswerSchema>;

export const scaffoldSessionSchema = z.object({
  id: z.string().min(1),
  bookId: z.string().min(1),
  userId: z.string().min(1),
  methodId: z.string().min(1),
  currentStepKey: z.string().nullish(),
  answers: z.array(stepAnswerSchema),
  status: z.enum(["in-progress", "completed"]),
});
export type ScaffoldSessionDto = z.infer<typeof scaffoldSessionSchema>;
export const scaffoldStateResponseSchema = z.object({
  session: scaffoldSessionSchema.nullish(),
  answers: z.array(stepAnswerSchema),
  artifacts: z.array(
    z.object({
      id: z.string(),
      methodStepKey: z.string(),
      value: z.unknown(),
      kind: z.string(),
    }),
  ),
});
export const scaffoldStartResponseSchema = z.object({ session: scaffoldSessionSchema });

export const suggestionResponseSchema = z.object({ suggestion: z.string() });
export const aiCandidateResponseSchema = z.object({ candidate: z.string() });

/** AI text actions over a binder item; `expand` is the length-controlled one. */
export const AI_TEXT_ACTIONS = ["generate", "continue", "rewrite", "critique", "expand"] as const;
export type AiTextActionDto = (typeof AI_TEXT_ACTIONS)[number];
export const aiActionRequestSchema = z
  .object({
    action: z.enum(AI_TEXT_ACTIONS),
    selection: z.string().optional(),
    /** Word target for `expand` only; 25–5000, default 300. */
    targetWords: z.number().int().min(25).max(5000).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.targetWords !== undefined && value.action !== "expand") {
      ctx.addIssue({
        code: "custom",
        path: ["targetWords"],
        message: "targetWords is only allowed with the expand action",
      });
    }
  });
export type AiActionRequestDto = z.infer<typeof aiActionRequestSchema>;
export const methodsResponseSchema = z.object({ methods: z.array(methodDefinitionSchema) });
