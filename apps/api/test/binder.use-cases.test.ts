import { describe, expect, it } from "vitest";
import {
  CreateBinderItem,
  DeleteBinderItem,
  ListBinderTree,
  MoveBinderItem,
  ReorderBinderItems,
  UpdateBinderItem,
} from "../src/application/binder/use-cases.js";
import { InMemoryBinderRepository } from "./support/in-memory-binder.js";
import { BinderCycleError, BinderHasChildrenError, BinderItemNotFoundError } from "../src/domain/binder/errors.js";
import { FixedClock } from "./support/in-memory.js";
import { renumberSiblings, subtreeIds } from "../src/domain/binder/tree.js";
import type { BinderItem } from "../src/domain/binder/binder-item.js";

const clock = new FixedClock(new Date("2026-01-01T00:00:00.000Z"));

function make() {
  const binder = new InMemoryBinderRepository();
  return {
    binder,
    list: new ListBinderTree(binder),
    create: new CreateBinderItem(binder, clock),
    update: new UpdateBinderItem(binder, clock),
    move: new MoveBinderItem(binder, clock),
    reorder: new ReorderBinderItems(binder, clock),
    remove: new DeleteBinderItem(binder),
  };
}

async function seedTree(): Promise<{ uc: ReturnType<typeof make>; root: BinderItem; child: BinderItem; grand: BinderItem; sibling: BinderItem }> {
  const uc = make();
  const root = await uc.create.execute({ userId: "u1", bookId: "b1", kind: "folder", title: "Act I" });
  const child = await uc.create.execute({ userId: "u1", bookId: "b1", parentId: root.id, kind: "folder", title: "Scene 1" });
  const grand = await uc.create.execute({ userId: "u1", bookId: "b1", parentId: child.id, kind: "document", title: "Draft" });
  const sibling = await uc.create.execute({ userId: "u1", bookId: "b1", kind: "note", title: "Note" });
  return { uc, root, child, grand, sibling };
}

describe("binder tree rules", () => {
  it("rejects moves that would create a cycle", async () => {
    const { uc, root, child, grand } = await seedTree();
    // Moving the root under its own grandchild must fail.
    await expect(uc.move.execute({ userId: "u1", itemId: root.id, newParentId: grand.id }))
      .rejects.toThrow(BinderCycleError);
    // Moving an item under itself must fail.
    await expect(uc.move.execute({ userId: "u1", itemId: child.id, newParentId: child.id }))
      .rejects.toThrow(BinderCycleError);
    // Moving up a level is fine.
    const moved = await uc.move.execute({ userId: "u1", itemId: grand.id, newParentId: null });
    expect(moved.parentId).toBeNull();
  });

  it("keeps sibling order dense after reordering", async () => {
    const uc = make();
    const a = await uc.create.execute({ userId: "u1", bookId: "b1", kind: "note", title: "A" });
    const b = await uc.create.execute({ userId: "u1", bookId: "b1", kind: "note", title: "B" });
    const c = await uc.create.execute({ userId: "u1", bookId: "b1", kind: "note", title: "C" });

    await uc.reorder.execute({ userId: "u1", itemId: c.id, position: 1 });
    const orders = (await uc.list.execute("u1", "b1")).map((item) => item.order);
    expect(orders).toEqual([1, 2, 3]);

    const renumbered = renumberSiblings(
      (await uc.list.execute("u1", "b1")).map((item) => item),
      null,
    );
    expect(renumbered.map((item) => item.order)).toEqual([1, 2, 3]);
    expect(a.id).toBeDefined();
    expect(b.id).toBeDefined();
    expect(c.id).toBeDefined();
  });

  it("computes subtrees correctly", async () => {
    const { root, child, grand, sibling } = await seedTree();
    const items = [root, child, grand, sibling];
    expect(subtreeIds(items, root.id)).toEqual(new Set([root.id, child.id, grand.id]));
    expect(subtreeIds(items, child.id)).toEqual(new Set([child.id, grand.id]));
    expect(subtreeIds(items, grand.id)).toEqual(new Set([grand.id]));
    expect(subtreeIds(items, sibling.id)).toEqual(new Set([sibling.id]));
  });

  it("requires an explicit cascade flag to delete a parent", async () => {
    const { uc, root, child, grand, sibling } = await seedTree();
    await expect(uc.remove.execute({ userId: "u1", itemId: root.id }))
      .rejects.toThrow(BinderHasChildrenError);
    await uc.remove.execute({ userId: "u1", itemId: root.id, cascade: true });
    // The whole root subtree is gone; a root-level sibling survives.
    expect((await uc.list.execute("u1", "b1")).map((item) => item.id)).toEqual([sibling.id]);
    expect(grand.id).toBeDefined();
    expect(child.id).toBeDefined();
  });

  it("deletes a leaf without cascade and hides it from the tree", async () => {
    const { uc, sibling } = await seedTree();
    await uc.remove.execute({ userId: "u1", itemId: sibling.id });
    expect((await uc.list.execute("u1", "b1")).map((i) => i.id)).not.toContain(sibling.id);
  });

  it("isolates users", async () => {
    const { uc, root } = await seedTree();
    expect(await uc.list.execute("u2", "b1")).toHaveLength(0);
    await expect(uc.move.execute({ userId: "u2", itemId: root.id, newParentId: null }))
      .rejects.toThrow(BinderItemNotFoundError);
  });

  it("rejects blank titles", async () => {
    const uc = make();
    await expect(uc.create.execute({ userId: "u1", bookId: "b1", kind: "note", title: "   " }))
      .rejects.toThrow();
  });
});
