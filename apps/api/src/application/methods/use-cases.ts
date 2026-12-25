import type { Clock } from "../../domain/identity/ports.js";
import type { BookRepository } from "../../domain/books/ports.js";
import type { LlmProvider } from "../../domain/ai/llm-provider.js";
import type {
  Artifact,
  MethodDefinition,
  ScaffoldSession,
  StepAnswer,
} from "../../domain/methods/types.js";
import type {
  ArtifactRepository,
  ScaffoldRepository,
} from "../../domain/methods/ports.js";
import type { ScaffoldEngine } from "../../domain/methods/scaffold-engine.js";
import { DomainInvariantError, NotFoundError } from "../../domain/errors.js";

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
 * AI suggestions are candidates, never accepted output: this use case only
 * returns text for steps explicitly marked `suggestWithAi`.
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
    if (!step.suggestWithAi) {
      throw new DomainInvariantError("This step does not support AI suggestion");
    }

    const response = await this.llm.complete({
      messages: [
        {
          role: "system",
          content: "You are a fiction-structure assistant. Produce one candidate, never final prose.",
        },
        {
          role: "user",
          content: `Method: ${method.name}\nStep: ${step.title}\nGuidance: ${step.guidance}\n${step.prompt ?? ""}`,
        },
      ],
    });
    return response.content;
  }
}
