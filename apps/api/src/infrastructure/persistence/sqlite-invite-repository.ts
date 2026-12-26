import type { DatabaseSync } from "node:sqlite";
import type { InviteRepository } from "../../domain/identity/ports.js";
import { InviteToken } from "../../domain/identity/invite-token.js";

interface InviteRow {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: string;
  used_at: string | null;
}

function toToken(row: InviteRow): InviteToken {
  const token = new InviteToken({
    id: row.id,
    userId: row.user_id,
    tokenHash: row.token_hash,
    expiresAt: row.expires_at,
  });
  if (row.used_at !== null) token.restoreUsedAt(row.used_at);
  return token;
}

export class SqliteInviteRepository implements InviteRepository {
  #db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.#db = db;
  }

  async save(token: InviteToken): Promise<void> {
    this.#db
      .prepare(
        `INSERT INTO invite_tokens (id, user_id, token_hash, expires_at, used_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET used_at = excluded.used_at`,
      )
      .run(token.id, token.userId, token.tokenHash, token.expiresAt, token.usedAt);
  }

  async findByTokenHash(tokenHash: string): Promise<InviteToken | null> {
    // SAFETY: rows come from our own schema (001-init.sql).
    const row = this.#db
      .prepare("SELECT * FROM invite_tokens WHERE token_hash = ?")
      .get(tokenHash) as unknown as InviteRow | undefined;
    return row ? toToken(row) : null;
  }
}
