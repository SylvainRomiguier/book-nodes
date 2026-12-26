import type { LlmProvider } from "../../domain/ai/llm-provider.js";
import type { BinderRepository } from "../../domain/binder/ports.js";
import { BinderItemNotFoundError } from "../../domain/binder/errors.js";

export type TextAction = "generate" | "continue" | "rewrite" | "critique";

const ACTION_INSTRUCTIONS: Record<TextAction, string> = {
  generate: "Write a new passage that continues the story from the following material.",
  continue: "Continue the following passage in the same voice.",
  rewrite: "Rewrite the following passage more tightly, preserving the events.",
  critique: "Critique the following passage: strengths, weaknesses, and one concrete suggestion.",
};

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
  }): Promise<string> {
    const item = await this.binder.findById(input.userId, input.itemId);
    if (item === null) throw new BinderItemNotFoundError();

    const source = input.selection ?? item.content ?? item.title;
    const response = await this.llm.complete({
      messages: [
        {
          role: "system",
          content: "You are a fiction writing assistant. Produce one candidate; the user decides whether to keep it.",
        },
        { role: "user", content: `${ACTION_INSTRUCTIONS[input.action]}\n\nPassage:\n${source}` },
      ],
    });
    return response.content;
  }
}
