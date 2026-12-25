import type {
  Clock,
  InviteRepository,
  PasswordHasher,
  TokenService,
  UserRepository,
} from "../../domain/identity/ports.js";
import { InvalidInviteError } from "../../domain/identity/errors.js";
import { hashToken } from "../../domain/identity/token.js";

/** Validates a one-time invite token, activates the pending user, issues JWT. */
export class AcceptInvite {
  constructor(
    private readonly invites: InviteRepository,
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
    private readonly clock: Clock,
  ) {}

  async execute(input: { rawToken: string; password: string }): Promise<string> {
    const tokenHash = await hashToken(input.rawToken);
    const invite = await this.invites.findByTokenHash(tokenHash);
    if (invite === null) throw new InvalidInviteError();

    // One-time + expiry enforcement lives in the entity, not here.
    invite.consume(this.clock.now());

    const user = await this.users.findById(invite.userId);
    if (user === null) throw new InvalidInviteError();

    user.activate(await this.hasher.hash(input.password));
    await this.users.save(user);
    await this.invites.save(invite);

    return this.tokens.issue(user);
  }
}
