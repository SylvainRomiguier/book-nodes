# Spec: identity

**Status:** proposed — pending owner review. **Map id:** `identity` (see `CAPABILITY-MAP.md`).
**Depends on:** — (foundation module).

## Objective

Accounts and authentication for a small, trusted group of isolated users, with
per-user data isolation enforced at every layer above.

## Domain model

- `User`: `id` (UserId, UUID), `login` (unique), `passwordHash`, `role`
  (`admin` | `user`), `status` (`pending` | `active`), `createdAt`.
- `InviteToken`: `id`, `tokenHash` (only the hash is stored), `createdBy`
  (admin UserId), `expiresAt`, `usedAt?`. One-time use, 7-day expiry.
- Account creation is **admin-mediated**: no open registration. The admin
  creates an invite and sends the temporary registration link manually via
  email (out of band — the app has no email infrastructure).

## Ports (domain)

- `PasswordHasher`: `hash(plain): Promise<string>`, `verify(plain, hash): Promise<boolean>`.
- `TokenService`: `issue(user): Promise<string>`, `verify(token): Promise<UserId>` (throws `InvalidTokenError`).
- `UserRepository`: `findByLogin(login)`, `findById(id)`, `save(user)`.
- `InviteRepository`: `create(invite)`, `findValid(rawToken)`,
  `consume(id, userId)`.

## Adapters (infrastructure)

- `Argon2PasswordHasher` (argon2id).
- `JwtTokenService` (HS256 via `jose`; secret and expiry from config; default
  expiry 24h — open question 2 in `SPEC.md`).
- `SqliteUserRepository` (portable SQL: TEXT/INTEGER, UUID ids).

## Application / presentation

- Use cases: `BootstrapAdmin` (CLI creates the first admin; password via
  prompt, never argv), `CreateInvite` (admin → one-time token, returns the
  activation URL), `AcceptInvite` (validate token → set password → activate
  account → issue JWT), `AuthenticateUser` (verify credentials → issue token),
  `ListUsers` / `DeactivateUser` (admin).
- Routes: `POST /api/auth/login`, `POST /api/auth/accept-invite`,
  `POST /api/admin/invites`, `GET /api/admin/users`,
  `PATCH /api/admin/users/:id` (deactivate). **No public registration route.**
- Auth middleware: resolves `UserId` from the `Authorization: Bearer` header;
  `401` on missing/invalid/expired token; admin routes additionally require
  `role = admin` (`403` otherwise). The user is **never** taken from a request
  body.

## Acceptance criteria

1. There is no open registration: `POST /api/auth/register` does not exist
   (404). Accounts originate only from admin invites or the bootstrap CLI.
2. Invite tokens are one-time and expire (7 days): used or expired tokens are
   rejected with a clear error; only the token hash is stored.
3. Login returns a JWT; invalid/expired tokens get `401`; non-admins get `403`
   on admin routes.
4. An integration test proves cross-user isolation: user A's token cannot read
   or write user B's resources (exercised against `books` once it exists).
5. Unit tests cover `AcceptInvite`/`AuthenticateUser` with port doubles;
   passwords are never stored or logged in plaintext.

## Boundaries (module-specific)

- Always: hash with argon2id; scope every repository call by the verified UserId.
- Ask first: changing token expiry, hashing parameters, or adding roles.
- Never: store plaintext passwords, log tokens, accept a user id from the client.

## Resolved (2026-12-25, owner decisions)

1. Account creation: **admin-created accounts with a temporary registration
   link sent manually via email** (invite flow above). No open registration.
2. JWT policy: **24h access token, no refresh for MVP** — approved as proposed.
