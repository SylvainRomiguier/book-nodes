import { DomainInvariantError, NotFoundError } from "../errors.js";

/** A book the caller referenced does not exist (or belongs to someone else). */
export class BookNotFoundError extends NotFoundError {
  constructor() {
    super("Book");
    this.name = "BookNotFoundError";
  }
}

/** A status transition the domain forbids (e.g. out of a completed book). */
export class InvalidStatusTransitionError extends DomainInvariantError {
  constructor(from: string, to: string) {
    super(`Invalid book status transition: ${from} -> ${to}`);
    this.name = "InvalidStatusTransitionError";
  }
}
