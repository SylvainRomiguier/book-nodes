import type {
  Clock,
  InviteRepository,
  PasswordHasher,
  Session,
  TokenService,
  UserRepository,
} from "../../src/domain/identity/ports.js";
import { InvalidTokenError } from "../../src/domain/identity/errors.js";
import type { InviteToken } from "../../src/domain/identity/invite-token.js";
import type { Login, User, UserId, UserRole } from "../../src/domain/identity/user.js";

/** In-memory adapters for unit tests — no I/O, no frameworks. */

export class InMemoryUserRepository implements UserRepository {
  readonly users = new Map<UserId, User>();

  async findByLogin(login: Login): Promise<User | null> {
    for (const user of this.users.values()) {
      if (user.login === login) return user;
    }
    return null;
  }

  async findById(id: UserId): Promise<User | null> {
    return this.users.get(id) ?? null;
  }

  async save(user: User): Promise<void> {
    this.users.set(user.id, user);
  }

  async list(): Promise<User[]> {
    return [...this.users.values()];
  }
}

export class InMemoryInviteRepository implements InviteRepository {
  readonly invites = new Map<string, InviteToken>();

  async save(token: InviteToken): Promise<void> {
    this.invites.set(token.id, token);
  }

  async findByTokenHash(tokenHash: string): Promise<InviteToken | null> {
    for (const token of this.invites.values()) {
      if (token.tokenHash === tokenHash) return token;
    }
    return null;
  }
}

export class FakePasswordHasher implements PasswordHasher {
  async hash(plain: string): Promise<string> {
    return `fake-hash:${plain}`;
  }

  async verify(plain: string, hash: string): Promise<boolean> {
    return hash === `fake-hash:${plain}`;
  }
}

export class FakeTokenService implements TokenService {
  async issue(user: User): Promise<string> {
    return `fake-token:${user.id}:${user.role}`;
  }

  async verify(token: string): Promise<Session> {
    const match = /^fake-token:(.+):(\w+)$/.exec(token);
    if (match === null) throw new InvalidTokenError();
    const userId = match[1] as UserId;
    const role = match[2] as UserRole;
    return { userId, role };
  }
}

export class FixedClock implements Clock {
  constructor(private current: Date) {}

  now(): Date {
    return this.current;
  }

  set(date: Date): void {
    this.current = date;
  }
}
