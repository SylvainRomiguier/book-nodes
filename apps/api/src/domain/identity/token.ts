/**
 * SHA-256 of a raw token via WebCrypto (globalThis.crypto — no imports, so the
 * domain stays framework-free). Only hashes are stored; raw tokens are shown
 * once to the admin and never persisted.
 */
export async function hashToken(raw: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(raw),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
