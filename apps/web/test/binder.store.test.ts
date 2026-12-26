import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useBinderStore } from "../src/stores/binder";
import type { BinderItemDto } from "@book-nodes/shared";

function item(id: string, parentId: string | null, order: number): BinderItemDto {
  return {
    id,
    bookId: "b1",
    parentId,
    kind: parentId === null ? "folder" : "document",
    title: id,
    content: null,
    order,
    sourceArtifactId: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

const tree: BinderItemDto[] = [item("root", null, 1), item("child", "root", 1), item("leaf", "child", 1)];

beforeEach(() => {
  setActivePinia(createPinia());
  vi.unstubAllGlobals();
});

describe("binder store", () => {
  it("loads the tree and exposes children by parent", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ items: tree }), { status: 200 })),
    );
    const binder = useBinderStore();
    await binder.load("b1");
    expect(binder.items).toHaveLength(3);
    expect(binder.childrenOf("root").map((i) => i.id)).toEqual(["child"]);
    expect(binder.childrenOf(null).map((i) => i.id)).toEqual(["root"]);
  });

  it("rolls a move back when the API rejects it (cycle)", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/move")) {
        return new Response(JSON.stringify({ error: "cycle" }), { status: 400 });
      }
      return new Response(JSON.stringify({ items: tree }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const binder = useBinderStore();
    await binder.load("b1");
    await expect(binder.move("root", "leaf")).rejects.toThrow();
    // Optimistic change was rolled back.
    expect(binder.items.find((i) => i.id === "root")?.parentId).toBeNull();
  });

  it("keeps the server order after a successful reorder", async () => {
    const reordered = [item("leaf", "child", 1), item("child", "root", 1), item("root", null, 1)];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/reorder")) {
          return new Response(JSON.stringify({ items: reordered }), { status: 200 });
        }
        return new Response(JSON.stringify({ items: tree }), { status: 200 });
      }),
    );
    const binder = useBinderStore();
    await binder.load("b1");
    await binder.reorder("root", 1);
    expect(binder.items.map((i) => i.id)).toEqual(["leaf", "child", "root"]);
  });
});
