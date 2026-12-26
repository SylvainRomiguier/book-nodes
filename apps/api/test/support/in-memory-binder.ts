import type { BinderItem } from "../../src/domain/binder/binder-item.js";
import type { BinderRepository } from "../../src/domain/binder/ports.js";

/** In-memory binder repository for unit tests; scopes every access by userId. */
export class InMemoryBinderRepository implements BinderRepository {
  readonly items = new Map<string, Map<string, BinderItem>>();

  #byUser(userId: string): Map<string, BinderItem> {
    let inner = this.items.get(userId);
    if (!inner) {
      inner = new Map();
      this.items.set(userId, inner);
    }
    return inner;
  }

  async listByBook(userId: string, bookId: string): Promise<BinderItem[]> {
    return [...this.#byUser(userId).values()]
      .filter((item) => item.bookId === bookId)
      .sort((a, b) => (a.parentId === b.parentId ? a.order - b.order : a.parentId === null ? -1 : b.parentId === null ? 1 : (a.parentId ?? "") < (b.parentId ?? "") ? -1 : 1));
  }

  async findById(userId: string, id: string): Promise<BinderItem | null> {
    return this.#byUser(userId).get(id) ?? null;
  }

  async save(item: BinderItem): Promise<void> {
    this.#byUser(item.userId).set(item.id, item);
  }

  async delete(userId: string, id: string): Promise<void> {
    this.#byUser(userId).delete(id);
  }
}
