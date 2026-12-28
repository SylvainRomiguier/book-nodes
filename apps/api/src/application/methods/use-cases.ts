import type { Clock } from "../../domain/identity/ports.js";
import type { BookRepository } from "../../domain/books/ports.js";
import type { LlmProvider } from "../../domain/ai/llm-provider.js";
import type {
  Artifact,
  MethodDefinition,
  MethodStep,
  ScaffoldSession,
  StepAnswer,
} from "../../domain/methods/types.js";
import type {
  ArtifactRepository,
  ScaffoldRepository,
} from "../../domain/methods/ports.js";
import type { ScaffoldEngine } from "../../domain/methods/scaffold-engine.js";
import type { LlmRequest } from "../../domain/ai/llm-provider.js";
import { NotFoundError } from "../../domain/errors.js";

/** Reads the catalog; methods are data, so this is a pass-through. */
export class ListMethods {
  constructor(private readonly catalog: MethodDefinition[]) {}

  execute(): MethodDefinition[] {
    return this.catalog;
  }
}

export class StartScaffold {
  constructor(
    private readonly books: BookRepository,
    private readonly scaffold: ScaffoldRepository,
    private readonly engine: ScaffoldEngine,
    private readonly catalog: MethodDefinition[],
    private readonly clock: Clock,
  ) {}

  async execute(input: { userId: string; bookId: string; methodSlug: string }): Promise<ScaffoldSession> {
    const book = await this.books.findById(input.userId, input.bookId);
    if (book === null) throw new NotFoundError("Book");
    const method = this.catalog.find((m) => m.slug === input.methodSlug || m.id === input.methodSlug);
    if (method === undefined) throw new NotFoundError("Method");

    const session = this.engine.startSession({
      bookId: book.id,
      userId: input.userId,
      method,
      now: this.clock.now(),
    });
    await this.scaffold.save(session);
    return session;
  }
}

export class AnswerStep {
  constructor(
    private readonly scaffold: ScaffoldRepository,
    private readonly artifacts: ArtifactRepository,
    private readonly engine: ScaffoldEngine,
    private readonly catalog: MethodDefinition[],
    private readonly clock: Clock,
  ) {}

  async execute(input: {
    userId: string;
    bookId: string;
    stepKey: string;
    value: unknown;
  }): Promise<{ session: ScaffoldSession; artifacts: Artifact[] }> {
    const session = await this.scaffold.findLatestByBook(input.userId, input.bookId);
    if (session === null) throw new NotFoundError("Scaffold");
    const method = this.catalog.find((m) => m.id === session.methodId);
    if (method === undefined) throw new NotFoundError("Method");

    const produced = this.engine.answer(session, method, input.stepKey, input.value, this.clock.now());
    await this.scaffold.save(session);
    for (const artifact of produced) await this.artifacts.save(artifact, session.id);
    return { session, artifacts: produced };
  }
}

export class GetScaffoldState {
  constructor(
    private readonly scaffold: ScaffoldRepository,
    private readonly artifacts: ArtifactRepository,
  ) {}

  async execute(
    userId: string,
    bookId: string,
  ): Promise<{ session: ScaffoldSession | null; answers: StepAnswer[]; artifacts: Artifact[] }> {
    const session = await this.scaffold.findLatestByBook(userId, bookId);
    const artifacts = await this.artifacts.listByBook(userId, bookId);
    return { session, answers: session?.answers ?? [], artifacts };
  }
}

/**
 * Builds the LLM request for a step suggestion. Pure: no I/O, so the prompt
 * rules are unit-testable. The explicit `prompt` wins verbatim; otherwise
 * the instruction is derived from the step's title, guidance, and input
 * kind. Prior answers (already filtered by the caller to preceding steps
 * in method order) are appended as context.
 */
export function buildStepSuggestionPrompt(input: {
  method: MethodDefinition;
  step: MethodStep;
  priorAnswers: Array<{ title: string; value: unknown }>;
}): LlmRequest["messages"] {
  const instruction =
    input.step.prompt ??
    `Write a candidate answer for the "${input.step.title}" step of the "${input.method.name}" method. Guidance: ${input.step.guidance} Input kind: ${input.step.input.type}.` +
      (input.step.input.type === "list" ? " Return one item per line." : "");
  const context = input.priorAnswers
    .map((a) => `${a.title}: ${Array.isArray(a.value) ? a.value.join("; ") : String(a.value)}`)
    .join("\n");
  return [
    { role: "system", content: "You are a fiction-structure assistant. Produce one candidate, never final prose." },
    { role: "user", content: context === "" ? instruction : `${instruction}\n\nEarlier answers:\n${context}` },
  ];
}

/**
 * AI suggestions are candidates, never accepted output: this use case only
 * returns text; the writer decides whether to use it.
 */
export class SuggestForStep {
  constructor(
    private readonly llm: LlmProvider,
    private readonly catalog: MethodDefinition[],
    private readonly scaffold: ScaffoldRepository,
  ) {}

  async execute(input: { userId: string; bookId: string; stepKey: string }): Promise<string> {
    const session = await this.scaffold.findLatestByBook(input.userId, input.bookId);
    if (session === null) throw new NotFoundError("Scaffold");
    const method = this.catalog.find((m) => m.id === session.methodId);
    if (method === undefined) throw new NotFoundError("Method");
    const step = method.steps.find((s) => s.key === input.stepKey);
    if (step === undefined) throw new NotFoundError("Step");
    const stepIndex = method.steps.findIndex((s) => s.key === input.stepKey);
    const priorAnswers = session.answers
      .filter((answer) => method.steps.findIndex((s) => s.key === answer.stepKey) < stepIndex)
      .map((answer) => ({
        title: method.steps.find((s) => s.key === answer.stepKey)?.title ?? answer.stepKey,
        value: answer.value,
      }));
    const response = await this.llm.complete({
      messages: buildStepSuggestionPrompt({ method, step, priorAnswers }),
    });
    return response.content;
  }
}
