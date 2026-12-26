/** Base class for all domain errors; shared across capability modules. */
export class DomainError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "DomainError";
  }
}

/** Violation of a domain invariant (e.g. empty title, bad transition). */
export class DomainInvariantError extends DomainError {
  constructor(message: string) {
    super(message);
    this.name = "DomainInvariantError";
  }
}

/** Something the caller referenced does not exist (or is not theirs). */
export class NotFoundError extends DomainError {
  constructor(what: string) {
    super(`${what} not found`);
    this.name = "NotFoundError";
  }
}
