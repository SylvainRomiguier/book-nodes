import type { LlmProvider, LlmRequest } from "../../domain/ai/llm-provider.js";
import type { BinderRepository } from "../../domain/binder/ports.js";
import { BinderItemNotFoundError, InvalidTargetWordsError } from "../../domain/binder/errors.js";

export type TextAction = "generate" | "continue" | "rewrite" | "critique" | "expand";

const ACTION_INSTRUCTIONS: Record<TextAction, string> = {
  generate: "Write a new passage that continues the story from the following material.",
  continue: "Continue the following passage in the same voice.",
  rewrite: "Rewrite the following passage more tightly, preserving the events.",
  critique: "Critique the following passage: strengths, weaknesses, and one concrete suggestion.",
  expand: "Expand the following passage into a full text of approximately",
};

/** The expand action's length unit is words; raw line counts are unreliable in prose. */
export const EXPAND_DEFAULT_WORDS = 300;
export const EXPAND_MIN_WORDS = 25;
export const EXPAND_MAX_WORDS = 5000;

function validateTargetWords(action: TextAction, targetWords: number | undefined): number | undefined {
  if (action !== "expand") {
    if (targetWords !== undefined) {
      throw new InvalidTargetWordsError("only the expand action accepts a target word count");
    }
    return undefined;
  }
  const words = targetWords ?? EXPAND_DEFAULT_WORDS;
  if (!Number.isInteger(words) || words < EXPAND_MIN_WORDS || words > EXPAND_MAX_WORDS) {
    throw new InvalidTargetWordsError(
      `expected an integer between ${EXPAND_MIN_WORDS} and ${EXPAND_MAX_WORDS}, got ${String(targetWords)}`,
    );
  }
  return words;
}

/** Tokens are roughly 1.5x words; clamp so the model is not cut off mid-prose. */
function expandMaxTokens(words: number): number {
  return Math.min(4096, Math.max(512, Math.round(words * 1.5)));
}

/**
 * AI text actions are assistive: this returns a candidate string and never
 * mutates the item. Applying a candidate is an explicit user save.
 */
export class RunTextAction {
  constructor(
    private readonly llm: LlmProvider,
    private readonly binder: BinderRepository,
  ) {}

  async execute(input: {
    userId: string;
    itemId: string;
    action: TextAction;
    selection?: string;
    /** Only meaningful for "expand"; see SPEC-ai-assist.md. */
    targetWords?: number;
  }): Promise<string> {
    const targetWords = validateTargetWords(input.action, input.targetWords);
    const item = await this.binder.findById(input.userId, input.itemId);
    if (item === null) throw new BinderItemNotFoundError();

    const source = input.selection ?? item.content ?? item.title;
    const instruction =
      input.action === "expand" && targetWords !== undefined
        ? `${ACTION_INSTRUCTIONS.expand} ${targetWords} words, preserving its voice, events, and point of view. Add nothing that contradicts the base.`
        : ACTION_INSTRUCTIONS[input.action];
    const request: LlmRequest = {
      messages: [
        {
          role: "system",
          content: "You are a fiction writing assistant. Produce one candidate; the user decides whether to keep it.",
        },
        { role: "user", content: `${instruction}\n\nPassage:\n${source}` },
      ],
    };
    if (targetWords !== undefined) request.maxTokens = expandMaxTokens(targetWords);
    const response = await this.llm.complete(request);
    return response.content;
  }
}
