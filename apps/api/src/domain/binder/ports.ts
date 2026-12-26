import type { BinderItem } from "./binder-item.js";

/** Persistence for binder tree nodes; every method is scoped by userId. */
export interface BinderRepository {
  listByBook(userId: string, bookId: string): Promise<BinderItem[]>;
  findById(userId: string, id: string): Promise<BinderItem | null>;
  save(item: BinderItem): Promise<void>;
  delete(userId: string, id: string): Promise<void>;
}
