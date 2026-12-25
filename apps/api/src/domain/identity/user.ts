import { DomainInvariantError } from "./errors.js";

export type UserRole = "admin" | "user";
export type UserStatus = "pending" | "active" | "disabled";
export type UserId = string;
export type Login = string;

/** Logins are case-insensitive: trimmed and lowercased at the edge. */
export function normalizeLogin(login: string): Login {
  const normalized = login.trim().toLowerCase();
  if (normalized.length === 0) {
    throw new DomainInvariantError("Login must not be empty");
  }
  return normalized;
}

export interface UserInit {
  id: UserId;
  login: Login;
  passwordHash: string | null;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
}

export class User {
  readonly id: UserId;
  readonly login: Login;
  readonly role: UserRole;
  readonly createdAt: string;

  #passwordHash: string | null;
  #status: UserStatus;

  constructor(init: UserInit) {
    if (init.login.trim().length === 0) {
      throw new DomainInvariantError("Login must not be empty");
    }
    if (init.createdAt.length === 0) {
      throw new DomainInvariantError("createdAt must not be empty");
    }
    this.id = init.id;
    this.login = init.login;
    this.role = init.role;
    this.createdAt = init.createdAt;
    this.#passwordHash = init.passwordHash;
    this.#status = init.status;
  }

  get passwordHash(): string | null {
    return this.#passwordHash;
  }

  get status(): UserStatus {
    return this.#status;
  }

  /** A pending account becomes active once its owner sets a password. */
  activate(passwordHash: string): void {
    if (passwordHash.length === 0) {
      throw new DomainInvariantError("Activating a user requires a password hash");
    }
    this.#passwordHash = passwordHash;
    this.#status = "active";
  }

  deactivate(): void {
    this.#status = "disabled";
  }

  canAuthenticate(): boolean {
    return this.#status === "active" && this.#passwordHash !== null;
  }
}
