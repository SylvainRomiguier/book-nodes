import { DomainInvariantError, NotFoundError } from "../errors.js";

/** A binder item the caller referenced does not exist (or is not theirs). */
export class BinderItemNotFoundError extends NotFoundError {
  constructor() {
    super("Binder item");
    this.name = "BinderItemNotFoundError";
  }
}

/** A move would place an item inside its own subtree. */
export class BinderCycleError extends DomainInvariantError {
  constructor() {
    super("Move would create a cycle in the binder tree");
    this.name = "BinderCycleError";
  }
}

/** Delete was attempted on a node that still has children, without cascade. */
export class BinderHasChildrenError extends DomainInvariantError {
  constructor() {
    super("Binder item has children; pass cascade=true to delete the subtree");
    this.name = "BinderHasChildrenError";
  }
}

/** The requested AI expansion length is not a usable word target. */
export class InvalidTargetWordsError extends DomainInvariantError {
  constructor(detail: string) {
    super(`Invalid target word count: ${detail}`);
    this.name = "InvalidTargetWordsError";
  }
}
