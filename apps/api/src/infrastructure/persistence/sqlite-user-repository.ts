import type { DatabaseSync } from "node:sqlite";
import type { UserRepository } from "../../domain/identity/ports.js";
import { User } from "../../domain/identity/user.js";

interface UserRow {
  id: string;
  login: string;
  password_hash: string | null;
  role: string;
  status: string;
  created_at: string;
}

function toUser(row: UserRow): User {
  return new User({
    id: row.id,
    login: row.login,
    passwordHash: row.password_hash,
    role: row.role as User["role"],
    status: row.status as User["status"],
    createdAt: row.created_at,
  });
}

export class SqliteUserRepository implements UserRepository {
  #db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.#db = db;
  }

  async findByLogin(login: string): Promise<User | null> {
    // SAFETY: rows come from our own schema (001-init.sql); node:sqlite types
    // them as Record<string, SQLOutputValue>.
    const row = this.#db
      .prepare("SELECT * FROM users WHERE login = ?")
      .get(login) as unknown as UserRow | undefined;
    return row ? toUser(row) : null;
  }

  async findById(id: string): Promise<User | null> {
    // SAFETY: rows come from our own schema (001-init.sql).
    const row = this.#db.prepare("SELECT * FROM users WHERE id = ?").get(id) as
      | UserRow
      | undefined;
    return row ? toUser(row) : null;
  }

  async save(user: User): Promise<void> {
    this.#db
      .prepare(
        `INSERT INTO users (id, login, password_hash, role, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           login = excluded.login,
           password_hash = excluded.password_hash,
           role = excluded.role,
           status = excluded.status`,
      )
      .run(
        user.id,
        user.login,
        user.passwordHash,
        user.role,
        user.status,
        user.createdAt,
      );
  }

  async list(): Promise<User[]> {
    // SAFETY: rows come from our own schema (001-init.sql).
    const rows = this.#db
      .prepare("SELECT * FROM users ORDER BY created_at, id")
      .all() as unknown as UserRow[];
    return rows.map(toUser);
  }
}
