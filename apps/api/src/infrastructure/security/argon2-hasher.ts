import { hash, verify } from "@node-rs/argon2";
import type { PasswordHasher } from "../../domain/identity/ports.js";

/** argon2id password hashing (napi prebuilds; no compile step). */
export class Argon2PasswordHasher implements PasswordHasher {
  async hash(plain: string): Promise<string> {
    return hash(plain);
  }

  async verify(plain: string, hashed: string): Promise<boolean> {
    return verify(hashed, plain);
  }
}
