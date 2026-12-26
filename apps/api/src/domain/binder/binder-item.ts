import { DomainInvariantError } from "../errors.js";

export type BinderItemKind = "folder" | "document" | "character" | "note" | "research";

export const BINDER_ITEM_KINDS: readonly BinderItemKind[] = [
  "folder",
  "document",
  "character",
  "note",
  "research",
];

export interface BinderItemFields {
  id: string;
  bookId: string;
  userId: string;
  parentId: string | null;
  kind: BinderItemKind;
  title: string;
  order: number;
  now: Date;
}

/**
 * One node of a book's binder tree. `order` is a dense 1-based position among
 * siblings; the domain service `tree.ts` keeps that density invariant.
 */
export class BinderItem {
  readonly id: string;
  readonly bookId: string;
  readonly userId: string;
  createdAt: string;
  parentId: string | null;
  kind: BinderItemKind;
  title: string;
  content: string | null;
  order: number;
  sourceArtifactId: string | null;
  updatedAt: string;

  private constructor(fields: BinderItemFields & { createdAt?: string }) {
    this.id = fields.id;
    this.bookId = fields.bookId;
    this.userId = fields.userId;
    this.createdAt = fields.createdAt ?? fields.now.toISOString();
    this.updatedAt = fields.createdAt ?? fields.now.toISOString();
    this.parentId = fields.parentId;
    this.kind = fields.kind;
    this.title = requireTitle(fields.title);
    this.order = fields.order;
    this.content = null;
    this.sourceArtifactId = null;
  }

  static create(fields: BinderItemFields): BinderItem {
    return new BinderItem({ ...fields, createdAt: fields.now.toISOString() });
  }

  /** Rehydrates from persistence. */
  static restore(input: {
    id: string;
    bookId: string;
    userId: string;
    parentId: string | null;
    kind: BinderItemKind;
    title: string;
    content: string | null;
    order: number;
    sourceArtifactId: string | null;
    createdAt: string;
    updatedAt: string;
  }): BinderItem {
    const item = new BinderItem({
      id: input.id,
      bookId: input.bookId,
      userId: input.userId,
      parentId: input.parentId,
      kind: input.kind,
      title: input.title,
      order: input.order,
      now: new Date(input.updatedAt),
    });
    item.content = input.content;
    item.sourceArtifactId = input.sourceArtifactId;
    item.createdAt = input.createdAt;
    item.updatedAt = input.updatedAt;
    return item;
  }

  private touch(now: Date): void {
    this.updatedAt = now.toISOString();
  }

  rename(title: string, now: Date): void {
    this.title = requireTitle(title);
    this.touch(now);
  }

  setContent(content: string | null, now: Date): void {
    this.content = content;
    this.touch(now);
  }

  setParent(parentId: string | null, now: Date): void {
    this.parentId = parentId;
    this.touch(now);
  }

  setOrder(order: number, now: Date): void {
    if (!Number.isInteger(order) || order < 1) {
      throw new DomainInvariantError("Binder item order must be a positive integer");
    }
    this.order = order;
    this.touch(now);
  }

  linkSourceArtifact(artifactId: string, now: Date): void {
    this.sourceArtifactId = artifactId;
    this.touch(now);
  }
}

function requireTitle(title: string): string {
  const trimmed = title.trim();
  if (trimmed.length === 0) throw new DomainInvariantError("Binder item title is required");
  return trimmed;
}
