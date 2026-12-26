import { DomainInvariantError } from "../errors.js";
import { InvalidStatusTransitionError } from "./errors.js";

export type BookStatus = "draft" | "in-progress" | "completed";

/** Forward-most transitions; `completed` is terminal. */
const TRANSITIONS: Record<BookStatus, readonly BookStatus[]> = {
  draft: ["in-progress"],
  "in-progress": ["draft", "completed"],
  completed: [],
};

export interface BookFields {
  userId: string;
  title: string;
  synopsis?: string | null;
  methodId?: string | null;
  now: Date;
}

/**
 * Aggregate root for a manuscript. All invariants live here: title required,
 * status transitions guarded, timestamps owned by the entity.
 */
export class Book {
  readonly id: string;
  readonly userId: string;
  readonly createdAt: string;
  title: string;
  synopsis: string | null;
  methodId: string | null;
  status: BookStatus;
  updatedAt: string;

  private constructor(fields: BookFields & { id: string; createdAt: string }) {
    this.id = fields.id;
    this.userId = fields.userId;
    this.createdAt = fields.createdAt;
    this.updatedAt = fields.createdAt;
    this.title = fields.title;
    this.synopsis = fields.synopsis ?? null;
    this.methodId = fields.methodId ?? null;
    this.status = "draft";
  }

  /** Creates a new book in `draft` status with a domain-generated UUID. */
  static create(fields: BookFields): Book {
    const title = requireTitle(fields.title);
    return new Book({
      ...fields,
      id: crypto.randomUUID(),
      title,
      createdAt: fields.now.toISOString(),
    });
  }

  /** Rehydrates an existing book from persistence without re-running create rules. */
  static restore(fields: BookFields & { id: string; createdAt: string; updatedAt: string; status: BookStatus }): Book {
    const book = new Book(fields);
    book.status = fields.status;
    book.updatedAt = fields.updatedAt;
    return book;
  }

  private touch(now: Date): void {
    this.updatedAt = now.toISOString();
  }

  setTitle(title: string, now: Date): void {
    this.title = requireTitle(title);
    this.touch(now);
  }

  setSynopsis(synopsis: string | null, now: Date): void {
    this.synopsis = synopsis;
    this.touch(now);
  }

  setMethodId(methodId: string | null, now: Date): void {
    this.methodId = methodId;
    this.touch(now);
  }

  setStatus(next: BookStatus, now: Date): void {
    if (next === this.status) return;
    if (!TRANSITIONS[this.status].includes(next)) {
      throw new InvalidStatusTransitionError(this.status, next);
    }
    this.status = next;
    this.touch(now);
  }

  toJSON(): {
    id: string;
    userId: string;
    title: string;
    synopsis: string | null;
    methodId: string | null;
    status: BookStatus;
    createdAt: string;
    updatedAt: string;
  } {
    return {
      id: this.id,
      userId: this.userId,
      title: this.title,
      synopsis: this.synopsis,
      methodId: this.methodId,
      status: this.status,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}

function requireTitle(title: string): string {
  const trimmed = title.trim();
  if (trimmed.length === 0) throw new DomainInvariantError("Book title is required");
  return trimmed;
}
