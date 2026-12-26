import { defineStore } from "pinia";
import type { BinderItemDto, BinderItemKindDto } from "@book-nodes/shared";
import { api } from "../api/client";

/**
 * Flat list of binder items for one book. Mutations are optimistic where the
 * API confirms shape and rolled back from a snapshot when the call fails.
 */
export const useBinderStore = defineStore("binder", {
  state: () => ({
    bookId: null as string | null,
    items: [] as BinderItemDto[],
  }),
  getters: {
    childrenOf: (state) => (parentId: string | null): BinderItemDto[] =>
      state.items.filter((item) => (item.parentId ?? null) === parentId),
  },
  actions: {
    async load(bookId: string): Promise<void> {
      this.bookId = bookId;
      this.items = await api.listBinderTree(bookId);
    },
    async create(input: { parentId?: string | null; kind: BinderItemKindDto; title: string }): Promise<BinderItemDto> {
      if (this.bookId === null) throw new Error("no book loaded");
      const item = await api.createBinderItem(this.bookId, input);
      this.items = [...this.items, item];
      return item;
    },
    async rename(id: string, title: string): Promise<void> {
      const snapshot = this.items;
      this.items = this.items.map((item) => (item.id === id ? { ...item, title } : item));
      try {
        await api.updateBinderItem(id, { title });
      } catch (error) {
        this.items = snapshot;
        throw error;
      }
    },
    async move(id: string, newParentId: string | null): Promise<void> {
      const snapshot = this.items;
      this.items = this.items.map((item) => (item.id === id ? { ...item, parentId: newParentId } : item));
      try {
        await api.moveBinderItem(id, newParentId);
        // Ordering lives server-side; reload to keep the view truthful.
        if (this.bookId !== null) this.items = await api.listBinderTree(this.bookId);
      } catch (error) {
        this.items = snapshot;
        throw error;
      }
    },
    async reorder(id: string, position: number): Promise<void> {
      const snapshot = this.items;
      try {
        this.items = await api.reorderBinderItem(id, position);
      } catch (error) {
        this.items = snapshot;
        throw error;
      }
    },
    async remove(id: string, cascade: boolean): Promise<void> {
      const snapshot = this.items;
      try {
        await api.deleteBinderItem(id, cascade);
        this.items = this.items.filter((item) => item.id !== id);
      } catch (error) {
        this.items = snapshot;
        throw error;
      }
    },
    /** Replaces content only when the user explicitly accepts a candidate. */
    async saveContent(id: string, content: string | null): Promise<void> {
      await api.updateBinderItem(id, { content });
      this.items = this.items.map((item) => (item.id === id ? { ...item, content } : item));
    },
  },
});
