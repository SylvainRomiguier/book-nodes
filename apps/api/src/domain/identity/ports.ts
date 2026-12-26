import type { InviteToken } from "./invite-token.js";
import type { Login, User, UserId, UserRole } from "./user.js";

/** Asymmetric-by-design ports: the domain declares, infrastructure implements. */

export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  verify(plain: string, hash: string): Promise<boolean>;
}

export interface Session {
  userId: UserId;
  role: UserRole;
}

export interface TokenService {
  issue(user: User): Promise<string>;
  verify(token: string): Promise<Session>;
}

export interface UserRepository {
  findByLogin(login: Login): Promise<User | null>;
  findById(id: UserId): Promise<User | null>;
  save(user: User): Promise<void>;
  list(): Promise<User[]>;
}

export interface InviteRepository {
  save(token: InviteToken): Promise<void>;
  findByTokenHash(tokenHash: string): Promise<InviteToken | null>;
}

export interface Clock {
  now(): Date;
}
