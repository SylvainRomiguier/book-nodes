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
import type { MethodDefinition } from "./domain/methods/types.js";
import type {
  ArtifactRepository,
  ScaffoldRepository,
} from "./domain/methods/ports.js";
import { loadCatalog } from "./methods/catalog/loader.js";
import { CATALOG_DIR } from "./config/paths.js";
import { ScaffoldEngine } from "./domain/methods/scaffold-engine.js";
import { SqliteScaffoldRepository } from "./infrastructure/methods/sqlite-scaffold-repository.js";
import { SqliteArtifactRepository } from "./infrastructure/methods/sqlite-artifact-repository.js";
import { FakeLlmProvider } from "./infrastructure/ai/fake-llm-provider.js";
import type { LlmProvider } from "./domain/ai/llm-provider.js";
import {
  AnswerStep,
  GetScaffoldState,
  ListMethods,
  MaterializeSkeleton,
  StartScaffold,
  SuggestForStep,
} from "./application/methods/use-cases.js";
import {
  CreateBinderItem,
  DeleteBinderItem,
  ListBinderTree,
  MoveBinderItem,
  ReorderBinderItems,
  UpdateBinderItem,
} from "./application/binder/use-cases.js";
import { RunTextAction } from "./application/binder/ai-actions.js";
import { SqliteBinderRepository } from "./infrastructure/binder/sqlite-binder-repository.js";
import type { BinderRepository } from "./domain/binder/ports.js";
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
  /** Override for tests; defaults to the fake provider. */
  llm?: LlmProvider;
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
  catalog: MethodDefinition[];
  engine: ScaffoldEngine;
  scaffold: ScaffoldRepository;
  artifacts: ArtifactRepository;
  llm: LlmProvider;
  listMethods: ListMethods;
  startScaffold: StartScaffold;
  answerStep: AnswerStep;
  getScaffoldState: GetScaffoldState;
  suggestForStep: SuggestForStep;
  binder: BinderRepository;
  listBinderTree: ListBinderTree;
  createBinderItem: CreateBinderItem;
  updateBinderItem: UpdateBinderItem;
  moveBinderItem: MoveBinderItem;
  reorderBinderItems: ReorderBinderItems;
  deleteBinderItem: DeleteBinderItem;
  runTextAction: RunTextAction;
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
  const catalog = loadCatalog(CATALOG_DIR);
  const engine = new ScaffoldEngine();
  const scaffoldRepo = new SqliteScaffoldRepository(db);
  const artifactRepo = new SqliteArtifactRepository(db);
  const llm: LlmProvider = config.llm ?? new FakeLlmProvider();
  const binder = new SqliteBinderRepository(db);
  const skeleton = new MaterializeSkeleton(binder, clock);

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
    catalog,
    engine,
    scaffold: scaffoldRepo,
    artifacts: artifactRepo,
    llm,
    listMethods: new ListMethods(catalog),
    startScaffold: new StartScaffold(books, scaffoldRepo, engine, catalog, clock),
    answerStep: new AnswerStep(scaffoldRepo, artifactRepo, engine, catalog, clock, skeleton),
    getScaffoldState: new GetScaffoldState(scaffoldRepo, artifactRepo),
    suggestForStep: new SuggestForStep(llm, catalog, scaffoldRepo),
    binder,
    listBinderTree: new ListBinderTree(binder),
    createBinderItem: new CreateBinderItem(binder, clock),
    updateBinderItem: new UpdateBinderItem(binder, clock),
    moveBinderItem: new MoveBinderItem(binder, clock),
    reorderBinderItems: new ReorderBinderItems(binder, clock),
    deleteBinderItem: new DeleteBinderItem(binder),
    runTextAction: new RunTextAction(llm, binder),
  };
}
