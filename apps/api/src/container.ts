import type { DatabaseSync } from "node:sqlite";
import type {
  Clock,
  InviteRepository,
  PasswordHasher,
  TokenService,
  UserRepository,
} from "./domain/identity/ports.js";
import { AcceptInvite } from "./application/identity/accept-invite.js";
import { AuthenticateUser } from "./application/identity/authenticate-user.js";
import { BootstrapAdmin } from "./application/identity/bootstrap-admin.js";
import { CreateInvite } from "./application/identity/create-invite.js";
import { DeactivateUser, ListUsers } from "./application/identity/admin-users.js";
import {
  CreateBook,
  DeleteBook,
  GetBook,
  ListBooks,
  UpdateBook,
} from "./application/books/use-cases.js";
import { SqliteBookRepository } from "./infrastructure/books/sqlite-book-repository.js";
import type { BookRepository } from "./domain/books/ports.js";
import { runMigrations } from "./infrastructure/persistence/migrate.js";
import { openDatabase } from "./infrastructure/persistence/database.js";
import { SqliteInviteRepository } from "./infrastructure/persistence/sqlite-invite-repository.js";
import { SqliteUserRepository } from "./infrastructure/persistence/sqlite-user-repository.js";
import { Argon2PasswordHasher } from "./infrastructure/security/argon2-hasher.js";
import { JwtTokenService } from "./infrastructure/security/jwt-token-service.js";
import { systemClock } from "./infrastructure/clock.js";

export interface ContainerConfig {
  databasePath: string;
  jwtSecret: string;
  migrationsDir: string;
  clock?: Clock;
}

/**
 * The composition root: every port gets exactly one adapter here. Nothing
 * outside this file knows which implementations are in use.
 */
export interface Container {
  db: DatabaseSync;
  clock: Clock;
  users: UserRepository;
  invites: InviteRepository;
  hasher: PasswordHasher;
  tokens: TokenService;
  bootstrapAdmin: BootstrapAdmin;
  createInvite: CreateInvite;
  acceptInvite: AcceptInvite;
  authenticateUser: AuthenticateUser;
  listUsers: ListUsers;
  deactivateUser: DeactivateUser;
  books: BookRepository;
  createBook: CreateBook;
  listBooks: ListBooks;
  getBook: GetBook;
  updateBook: UpdateBook;
  deleteBook: DeleteBook;
}

export function buildContainer(config: ContainerConfig): Container {
  const db = openDatabase(config.databasePath);
  runMigrations(db, config.migrationsDir);

  const clock = config.clock ?? systemClock;
  const users = new SqliteUserRepository(db);
  const invites = new SqliteInviteRepository(db);
  const hasher = new Argon2PasswordHasher();
  const tokens = new JwtTokenService(config.jwtSecret);
  const books = new SqliteBookRepository(db);

  return {
    db,
    clock,
    users,
    invites,
    hasher,
    tokens,
    bootstrapAdmin: new BootstrapAdmin(users, hasher, clock),
    createInvite: new CreateInvite(users, invites, clock),
    acceptInvite: new AcceptInvite(invites, users, hasher, tokens, clock),
    authenticateUser: new AuthenticateUser(users, hasher, tokens),
    listUsers: new ListUsers(users),
    deactivateUser: new DeactivateUser(users),
    books,
    createBook: new CreateBook(books, clock),
    listBooks: new ListBooks(books),
    getBook: new GetBook(books),
    updateBook: new UpdateBook(books, clock),
    deleteBook: new DeleteBook(books),
  };
}
