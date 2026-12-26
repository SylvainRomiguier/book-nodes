import type { BinderItem } from "./binder-item.js";
import { BinderCycleError } from "./errors.js";

/** Ids of `rootId` and every descendant beneath it. */
export function subtreeIds(items: BinderItem[], rootId: string): Set<string> {
  const byParent = new Map<string | null, BinderItem[]>();
  for (const item of items) {
    const siblings = byParent.get(item.parentId);
    if (siblings) siblings.push(item);
    else byParent.set(item.parentId, [item]);
  }

  const ids = new Set<string>([rootId]);
  const queue: string[] = [rootId];
  while (queue.length > 0) {
    const current = queue.pop()!;
    for (const child of byParent.get(current) ?? []) {
      if (!ids.has(child.id)) {
        ids.add(child.id);
        queue.push(child.id);
      }
    }
  }
  return ids;
}

/**
 * Rejects a move that would place an item inside its own subtree (or itself).
 * Pure: operates on the book's full item list.
 */
export function assertNoCycle(items: BinderItem[], itemId: string, newParentId: string | null): void {
  if (newParentId === null) return;
  if (newParentId === itemId || subtreeIds(items, itemId).has(newParentId)) {
    throw new BinderCycleError();
  }
}

/** Renumbers siblings under `parentId` densely 1..n, ordered by current order then id. */
export function renumberSiblings(items: BinderItem[], parentId: string | null): BinderItem[] {
  const siblings = items
    .filter((item) => item.parentId === parentId)
    .sort((a, b) => (a.order === b.order ? (a.id < b.id ? -1 : 1) : a.order - b.order));
  siblings.forEach((item, index) => {
    item.order = index + 1;
  });
  return siblings;
}
