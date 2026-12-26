import { InviteExpiredError, InviteUsedError } from "./errors.js";
import type { UserId } from "./user.js";

export interface InviteTokenInit {
  id: string;
  userId: UserId;
  tokenHash: string;
  expiresAt: string;
  usedAt?: string | null;
}

/**
 * One-time registration token. Only the hash of the raw token is stored; the
 * raw token travels to the invitee out of band (the admin emails it manually).
 */
export class InviteToken {
  readonly id: string;
  readonly userId: UserId;
  readonly tokenHash: string;
  readonly expiresAt: string;

  #usedAt: string | null;

  constructor(init: InviteTokenInit) {
    this.id = init.id;
    this.userId = init.userId;
    this.tokenHash = init.tokenHash;
    this.expiresAt = init.expiresAt;
    this.#usedAt = init.usedAt ?? null;
  }

  /** Rehydrates a consumed token from persistence (repositories only). */
  restoreUsedAt(usedAt: string): void {
    this.#usedAt = usedAt;
  }

  get usedAt(): string | null {
    return this.#usedAt;
  }

  isValid(now: Date): boolean {
    return this.#usedAt === null && Date.parse(this.expiresAt) > now.getTime();
  }

  consume(now: Date): void {
    if (this.#usedAt !== null) throw new InviteUsedError();
    if (Date.parse(this.expiresAt) <= now.getTime()) throw new InviteExpiredError();
    this.#usedAt = now.toISOString();
  }
}
