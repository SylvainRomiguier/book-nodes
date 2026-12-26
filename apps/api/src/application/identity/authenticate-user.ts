import {
  InvalidCredentialsError,
} from "../../domain/identity/errors.js";
import type { PasswordHasher, TokenService, UserRepository } from "../../domain/identity/ports.js";
import { normalizeLogin } from "../../domain/identity/user.js";

/** Credential check → JWT. Same error for unknown login and wrong password. */
export class AuthenticateUser {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}

  async execute(input: { login: string; password: string }): Promise<string> {
    const user = await this.users.findByLogin(normalizeLogin(input.login));
    const hash = user?.passwordHash ?? null;
    if (user === null || !user.canAuthenticate() || hash === null) {
      throw new InvalidCredentialsError();
    }
    if (!(await this.hasher.verify(input.password, hash))) {
      throw new InvalidCredentialsError();
    }
    return this.tokens.issue(user);
  }
}
