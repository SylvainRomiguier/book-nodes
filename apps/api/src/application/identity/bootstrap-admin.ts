import type { Clock, PasswordHasher, UserRepository } from "../../domain/identity/ports.js";
import { AlreadyBootstrappedError } from "../../domain/identity/errors.js";
import { User, normalizeLogin } from "../../domain/identity/user.js";

/** Creates the very first admin account; refuses once any user exists. */
export class BootstrapAdmin {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly clock: Clock,
  ) {}

  async execute(input: { login: string; password: string }): Promise<User> {
    const existing = await this.users.list();
    if (existing.length > 0) throw new AlreadyBootstrappedError();

    const user = new User({
      id: crypto.randomUUID(),
      login: normalizeLogin(input.login),
      passwordHash: null,
      role: "admin",
      status: "active",
      createdAt: this.clock.now().toISOString(),
    });
    user.activate(await this.hasher.hash(input.password));
    await this.users.save(user);
    return user;
  }
}
