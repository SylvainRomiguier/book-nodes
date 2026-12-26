import type { BinderItemKind } from "../../domain/binder/binder-item.js";
import { BinderItem } from "../../domain/binder/binder-item.js";
import type { BinderRepository } from "../../domain/binder/ports.js";
import { assertNoCycle, renumberSiblings, subtreeIds } from "../../domain/binder/tree.js";
import { BinderHasChildrenError, BinderItemNotFoundError } from "../../domain/binder/errors.js";
import type { Clock } from "../../domain/identity/ports.js";

/** Flat list of a book's binder items (repository keeps sibling order). */
export class ListBinderTree {
  constructor(private readonly binder: BinderRepository) {}

  async execute(userId: string, bookId: string): Promise<BinderItem[]> {
    return this.binder.listByBook(userId, bookId);
  }
}

export class CreateBinderItem {
  constructor(
    private readonly binder: BinderRepository,
    private readonly clock: Clock,
  ) {}

  async execute(input: {
    userId: string;
    bookId: string;
    parentId?: string | null;
    kind: BinderItemKind;
    title: string;
  }): Promise<BinderItem> {
    const siblings = (await this.binder.listByBook(input.userId, input.bookId)).filter(
      (item) => item.parentId === (input.parentId ?? null),
    );
    const order = siblings.reduce((max, item) => Math.max(max, item.order), 0) + 1;
    const item = BinderItem.create({
      id: crypto.randomUUID(),
      bookId: input.bookId,
      userId: input.userId,
      parentId: input.parentId ?? null,
      kind: input.kind,
      title: input.title,
      order,
      now: this.clock.now(),
    });
    await this.binder.save(item);
    return item;
  }
}

export class UpdateBinderItem {
  constructor(
    private readonly binder: BinderRepository,
    private readonly clock: Clock,
  ) {}

  async execute(input: {
    userId: string;
    itemId: string;
    title?: string;
    content?: string | null;
  }): Promise<BinderItem> {
    const item = await this.binder.findById(input.userId, input.itemId);
    if (item === null) throw new BinderItemNotFoundError();
    const now = this.clock.now();
    if (input.title !== undefined) item.rename(input.title, now);
    if (input.content !== undefined) item.setContent(input.content, now);
    await this.binder.save(item);
    return item;
  }
}

export class MoveBinderItem {
  constructor(
    private readonly binder: BinderRepository,
    private readonly clock: Clock,
  ) {}

  async execute(input: { userId: string; itemId: string; newParentId: string | null }): Promise<BinderItem> {
    const found = await this.binder.findById(input.userId, input.itemId);
    if (found === null) throw new BinderItemNotFoundError();

    // Operate on the instance held by the list so saves cannot overwrite it.
    const items = await this.binder.listByBook(input.userId, found.bookId);
    const moved = items.find((candidate) => candidate.id === input.itemId);
    if (moved === undefined) throw new BinderItemNotFoundError();

    assertNoCycle(items, input.itemId, input.newParentId);

    const oldParentId = moved.parentId;
    moved.setParent(input.newParentId, this.clock.now());
    renumberSiblings(items, oldParentId);
    renumberSiblings(items, input.newParentId);
    for (const item of items) await this.binder.save(item);
    return moved;
  }
}

export class ReorderBinderItems {
  constructor(
    private readonly binder: BinderRepository,
    private readonly clock: Clock,
  ) {}

  /** Moves `itemId` to 1-based `position` among its siblings, renumbering densely. */
  async execute(input: { userId: string; itemId: string; position: number }): Promise<BinderItem[]> {
    if (!Number.isInteger(input.position) || input.position < 1) {
      throw new BinderHasChildrenError();
    }
    const moved = await this.binder.findById(input.userId, input.itemId);
    if (moved === null) throw new BinderItemNotFoundError();

    const siblings = (await this.binder.listByBook(input.userId, moved.bookId)).filter(
      (item) => item.parentId === moved.parentId,
    );
    const without = siblings.filter((item) => item.id !== moved.id);
    const index = Math.min(input.position, without.length + 1) - 1;
    without.splice(index, 0, moved);
    without.forEach((item, i) => item.setOrder(i + 1, this.clock.now()));
    for (const sibling of without) await this.binder.save(sibling);
    return without;
  }
}

export class DeleteBinderItem {
  constructor(private readonly binder: BinderRepository) {}

  async execute(input: { userId: string; itemId: string; cascade?: boolean }): Promise<void> {
    const item = await this.binder.findById(input.userId, input.itemId);
    if (item === null) throw new BinderItemNotFoundError();

    const all = await this.binder.listByBook(input.userId, item.bookId);
    const hasChildren = all.some((candidate) => candidate.parentId === input.itemId);
    if (hasChildren && input.cascade !== true) throw new BinderHasChildrenError();

    if (input.cascade === true) {
      const ids = subtreeIds(all, input.itemId);
      for (const id of ids) await this.binder.delete(input.userId, id);
      return;
    }
    await this.binder.delete(input.userId, input.itemId);
  }
}
