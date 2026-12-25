import { StepValidationError } from "./errors.js";
import type { Artifact, MethodDefinition, MethodStep, ScaffoldSession, StepAnswer } from "./types.js";

/**
 * The method-agnostic scaffold engine. It interprets step *data*; it knows
 * nothing about any specific method. The contract test runs it against every
 * catalog fixture plus a synthetic sixth method, unchanged.
 */
export class ScaffoldEngine {
  startSession(input: {
    bookId: string;
    userId: string;
    method: MethodDefinition;
    now: Date;
  }): ScaffoldSession {
    const first = input.method.steps[0];
    if (!first) {
      throw new StepValidationError(input.method.slug, ["method has no steps"]);
    }
    return {
      id: crypto.randomUUID(),
      bookId: input.bookId,
      userId: input.userId,
      methodId: input.method.id,
      currentStepKey: first.key,
      answers: [],
      status: "in-progress",
    };
  }

  /**
   * Validates the answer, records it, advances the session, and returns the
   * artifact the step produces (if any). Re-answering a step replaces its
   * answer and artifact.
   */
  answer(
    session: ScaffoldSession,
    method: MethodDefinition,
    stepKey: string,
    value: unknown,
    now: Date,
  ): Artifact[] {
    if (session.status === "completed") {
      throw new StepValidationError(stepKey, ["session is completed"]);
    }
    const step = method.steps.find((s) => s.key === stepKey);
    if (!step) {
      throw new StepValidationError(stepKey, ["unknown step for this method"]);
    }

    const issues = validateValue(step, value);
    if (issues.length > 0) throw new StepValidationError(stepKey, issues);

    const answer: StepAnswer = { stepKey, value, answeredAt: now.toISOString() };
    const existing = session.answers.findIndex((a) => a.stepKey === stepKey);
    if (existing >= 0) session.answers[existing] = answer;
    else session.answers.push(answer);

    this.#advance(session, method);

    if (step.produces === undefined) return [];
    return [
      {
        id: crypto.randomUUID(),
        bookId: session.bookId,
        userId: session.userId,
        methodStepKey: step.key,
        kind: step.produces,
        payload: value,
      },
    ];
  }

  /** Moves `currentStepKey` to the first unanswered step, or completes. */
  #advance(session: ScaffoldSession, method: MethodDefinition): void {
    const answered = new Set(session.answers.map((a) => a.stepKey));
    const next = method.steps.find((s) => !answered.has(s.key));
    session.currentStepKey = next ? next.key : null;
    if (!next) session.status = "completed";
  }
}

/** Validates one value against one step's input spec. Pure; no session state. */
export function validateValue(step: MethodStep, value: unknown): string[] {
  const issues: string[] = [];
  const { type, required, options } = step.input;

  const empty = value === undefined || value === null || value === "";
  if (empty) {
    if (required) issues.push("value is required");
    return issues;
  }

  switch (type) {
    case "text":
    case "longform": {
      if (typeof value !== "string") issues.push("value must be a string");
      else if (value.trim().length === 0) issues.push("value must not be blank");
      break;
    }
    case "list": {
      if (!Array.isArray(value)) issues.push("value must be an array");
      else if (value.some((item) => typeof item !== "string" || item.trim().length === 0)) {
        issues.push("every list item must be a non-blank string");
      }
      break;
    }
    case "select": {
      if (typeof value !== "string") issues.push("value must be a string");
      else if (options !== undefined && !options.includes(value)) {
        issues.push(`value must be one of: ${options.join(", ")}`);
      }
      break;
    }
  }
  return issues;
}
