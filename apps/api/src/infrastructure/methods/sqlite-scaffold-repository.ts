import type { DatabaseSync } from "node:sqlite";
import type { ScaffoldSession } from "../../domain/methods/types.js";
import type { ScaffoldRepository } from "../../domain/methods/ports.js";

interface SessionRow {
  id: string;
  book_id: string;
  user_id: string;
  method_id: string;
  current_step_key: string | null;
  status: string;
}

interface AnswerRow {
  session_id: string;
  step_key: string;
  value_json: string;
  answered_at: string;
}

/**
 * SQLite adapter for scaffold sessions and their answers. Answers are
 * rewritten wholesale per save (MVP scale); the unique index keeps them
 * consistent with the in-memory session object.
 */
export class SqliteScaffoldRepository implements ScaffoldRepository {
  constructor(private readonly db: DatabaseSync) {}

  async save(session: ScaffoldSession): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO scaffold_sessions (id, book_id, user_id, method_id, current_step_key, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           current_step_key = excluded.current_step_key,
           status = excluded.status,
           updated_at = excluded.updated_at`,
      )
      .run(
        session.id,
        session.bookId,
        session.userId,
        session.methodId,
        session.currentStepKey,
        session.status,
        session.answers[0]?.answeredAt ?? session.id,
        session.answers.at(-1)?.answeredAt ?? session.answers[0]?.answeredAt ?? session.id,
      );

    this.db.prepare("DELETE FROM scaffold_answers WHERE session_id = ?").run(session.id);
    const insert = this.db.prepare(
      `INSERT INTO scaffold_answers (id, session_id, step_key, value_json, answered_at)
       VALUES (?, ?, ?, ?, ?)`,
    );
    for (const answer of session.answers) {
      insert.run(crypto.randomUUID(), session.id, answer.stepKey, JSON.stringify(answer.value), answer.answeredAt);
    }
  }

  async findLatestByBook(userId: string, bookId: string): Promise<ScaffoldSession | null> {
    // SAFETY: rows come from our own schema (003-methods.sql).
    const row = this.db
      .prepare(
        "SELECT * FROM scaffold_sessions WHERE user_id = ? AND book_id = ? ORDER BY updated_at DESC, id DESC LIMIT 1",
      )
      .get(userId, bookId) as unknown as SessionRow | undefined;
    if (!row) return null;

    // SAFETY: rows come from our own schema (003-methods.sql).
    const answerRows = this.db
      .prepare("SELECT session_id, step_key, value_json, answered_at FROM scaffold_answers WHERE session_id = ?")
      .all(row.id) as unknown as AnswerRow[];

    return {
      id: row.id,
      bookId: row.book_id,
      userId: row.user_id,
      methodId: row.method_id,
      currentStepKey: row.current_step_key,
      status: row.status as ScaffoldSession["status"],
      answers: answerRows.map((a) => ({
        stepKey: a.step_key,
        value: JSON.parse(a.value_json) as unknown,
        answeredAt: a.answered_at,
      })),
    };
  }
}
