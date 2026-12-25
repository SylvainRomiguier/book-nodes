import { SignJWT, jwtVerify } from "jose";
import type { Session, TokenService } from "../../domain/identity/ports.js";
import { InvalidTokenError } from "../../domain/identity/errors.js";
import type { User, UserRole } from "../../domain/identity/user.js";

const ACCESS_TTL = "24h";

/** HS256 JWT bearer tokens via jose. Secret comes from config, never from code. */
export class JwtTokenService implements TokenService {
  #key: Uint8Array;

  constructor(secret: string) {
    this.#key = new TextEncoder().encode(secret);
  }

  async issue(user: User): Promise<string> {
    return new SignJWT({ role: user.role })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(user.id)
      .setIssuedAt()
      .setExpirationTime(ACCESS_TTL)
      .sign(this.#key);
  }

  async verify(token: string): Promise<Session> {
    try {
      const { payload } = await jwtVerify(token, this.#key, {
        algorithms: ["HS256"],
      });
      const role = payload.role;
      if (typeof payload.sub !== "string" || (role !== "admin" && role !== "user")) {
        throw new InvalidTokenError();
      }
      return { userId: payload.sub, role: role as UserRole };
    } catch (error) {
      if (error instanceof InvalidTokenError) throw error;
      throw new InvalidTokenError();
    }
  }
}
