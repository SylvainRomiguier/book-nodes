import { AccessDeniedError, NotFoundError } from "../../domain/identity/errors.js";
import type { Session, UserRepository } from "../../domain/identity/ports.js";
import type { User, UserId } from "../../domain/identity/user.js";
import { requireAdmin } from "./guards.js";

export class ListUsers {
  constructor(private readonly users: UserRepository) {}

  async execute(actor: Session): Promise<User[]> {
    requireAdmin(actor);
    return this.users.list();
  }
}

export class DeactivateUser {
  constructor(private readonly users: UserRepository) {}

  async execute(actor: Session, input: { userId: UserId }): Promise<void> {
    requireAdmin(actor);
    const user = await this.users.findById(input.userId);
    if (user === null) throw new NotFoundError("User");
    user.deactivate();
    await this.users.save(user);
  }
}

export { AccessDeniedError };
