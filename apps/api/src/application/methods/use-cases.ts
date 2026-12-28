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
import { BinderItem } from "../../domain/binder/binder-item.js";
import type { BinderRepository } from "../../domain/binder/ports.js";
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
    private readonly skeleton: MaterializeSkeleton,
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
    // The completion moment is the only place the skeleton becomes binder
    // material: one document per step, so the wizard's output is writable.
    if (session.status === "completed") {
      await this.skeleton.execute({
        userId: input.userId,
        bookId: input.bookId,
        method,
        session,
        produced,
      });
    }
    return { session, artifacts: produced };
  }
}

/**
 * Materializes a completed scaffold session into the binder: one document per
 * method step, in step order, at the binder root. Each document is linked back
 * to its step artifact via `sourceArtifactId` when the step produces one.
 *
 * Runs at most once per session: the engine rejects answers against a
 * completed session, so completion cannot be re-triggered through AnswerStep.
 */
export class MaterializeSkeleton {
  constructor(
    private readonly binder: BinderRepository,
    private readonly clock: Clock,
  ) {}

  async execute(input: {
    userId: string;
    bookId: string;
    method: MethodDefinition;
    session: ScaffoldSession;
    produced: Artifact[];
  }): Promise<BinderItem[]> {
    const roots = (await this.binder.listByBook(input.userId, input.bookId)).filter(
      (item) => item.parentId === null,
    );
    let order = roots.reduce((max, item) => Math.max(max, item.order), 0);
    const artifactByStep = new Map(
      input.produced.map((artifact) => [artifact.methodStepKey, artifact]),
    );
    const created: BinderItem[] = [];
    for (const step of input.method.steps) {
      const answer = input.session.answers.find((a) => a.stepKey === step.key);
      const now = this.clock.now();
      const item = BinderItem.create({
        id: crypto.randomUUID(),
        bookId: input.bookId,
        userId: input.userId,
        parentId: null,
        kind: "document",
        title: step.title,
        order: ++order,
        now,
      });
      item.setContent(serializeAnswerValue(answer?.value), now);
      const artifact = artifactByStep.get(step.key);
      if (artifact !== undefined) item.linkSourceArtifact(artifact.id, now);
      await this.binder.save(item);
      created.push(item);
    }
    return created;
  }
}

/** Renders a step answer as document text: strings verbatim, lists one per line. */
function serializeAnswerValue(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (Array.isArray(value)) return value.map((item) => String(item)).join("\n");
  return String(value);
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
