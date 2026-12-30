import {
  healthSchema,
  authResponseSchema,
  inviteResponseSchema,
  booksResponseSchema,
  bookResponseSchema,
  binderTreeResponseSchema,
  binderItemResponseSchema,
  binderItemsResponseSchema,
  scaffoldStateResponseSchema,
  scaffoldStartResponseSchema,
  suggestionResponseSchema,
  aiCandidateResponseSchema,
  type AiTextActionDto,
  methodsResponseSchema,
  type BookDto,
  type BinderItemDto,
  type BinderItemKindDto,
  type MethodDefinitionDto,
  type ScaffoldSessionDto,
  type StepAnswerDto,
} from "@book-nodes/shared";

/** Thrown for any non-2xx response; carries the HTTP status for UI branching. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

let token: string | null =
  typeof localStorage !== "undefined" ? localStorage.getItem("bn-token") : null;
let unauthorizedHandler: (() => void) | undefined;

/** Called by the router bootstrap so a 401 anywhere lands on the login view. */
export function setUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler;
}

export function getToken(): string | null {
  return token;
}

export function setToken(next: string | null): void {
  token = next;
  if (typeof localStorage !== "undefined") {
    if (next === null) localStorage.removeItem("bn-token");
    else localStorage.setItem("bn-token", next);
  }
}

async function request<T>(path: string, init: RequestInit, parse: (data: unknown) => T): Promise<T> {
  const headers: Record<string, string> = {};
  // Only advertise a JSON content-type when a body actually follows: sending it
  // on bodyless requests (GET/DELETE) makes Fastify reject them with
  // "Body cannot be empty when content-type is set to 'application/json'".
  if (init.body !== undefined) headers["content-type"] = "application/json";
  if (token !== null) headers.authorization = `Bearer ${token}`;

  const res = await fetch(`/api${path}`, { ...init, headers });
  if (res.status === 401) {
    setToken(null);
    unauthorizedHandler?.();
    throw new ApiError(401, "Not authenticated");
  }
  if (!res.ok) {
    // The API error contract is { error: { code, message } }; tolerate a plain
    // string too so a non-book-nodes backend on the same port stays readable.
    const body = (await res.json().catch(() => ({}))) as {
      error?: string | { code?: string; message?: string };
      message?: string;
    };
    const raw = body.error ?? body.message;
    const message = typeof raw === "string" ? raw : (raw?.message ?? `Request failed: ${res.status}`);
    throw new ApiError(res.status, message);
  }
  if (res.status === 204) return undefined as T;
  return parse(await res.json());
}

export const api = {
  // identity
  login: (login: string, password: string): Promise<string> =>
    request("/auth/login", { method: "POST", body: JSON.stringify({ login, password }) }, (d) =>
      authResponseSchema.parse(d).token,
    ),
  acceptInvite: (rawToken: string, password: string): Promise<string> =>
    request("/auth/accept-invite", { method: "POST", body: JSON.stringify({ rawToken, password }) }, (d) =>
      authResponseSchema.parse(d).token,
    ),
  createInvite: (login: string): Promise<z$invite> =>
    request("/admin/invites", { method: "POST", body: JSON.stringify({ login }) }, (d) =>
      inviteResponseSchema.parse(d),
    ),

  // books
  listBooks: (): Promise<BookDto[]> =>
    request("/books", { method: "GET" }, (d) => booksResponseSchema.parse(d).books),
  createBook: (title: string): Promise<BookDto> =>
    request("/books", { method: "POST", body: JSON.stringify({ title }) }, (d) =>
      bookResponseSchema.parse(d).book,
    ),
  getBook: (id: string): Promise<BookDto> =>
    request(`/books/${id}`, { method: "GET" }, (d) => bookResponseSchema.parse(d).book),
  deleteBook: (id: string): Promise<void> =>
    request(`/books/${id}`, { method: "DELETE" }, (): void => undefined),

  // methods
  listMethods: (): Promise<MethodDefinitionDto[]> =>
    request("/methods", { method: "GET" }, (d) => methodsResponseSchema.parse(d).methods),
  getMethod: (slug: string): Promise<MethodDefinitionDto> =>
    request(`/methods/${slug}`, { method: "GET" }, (d) => (d as { method: MethodDefinitionDto }).method),

  // scaffold
  getScaffoldState: (bookId: string): Promise<{ session: ScaffoldSessionDto | null; answers: StepAnswerDto[] }> =>
    request(`/books/${bookId}/scaffold`, { method: "GET" }, (d) => {
      const parsed = scaffoldStateResponseSchema.parse(d);
      return { session: parsed.session ?? null, answers: parsed.answers };
    }),
  startScaffold: (bookId: string, methodSlug: string): Promise<ScaffoldSessionDto> =>
    request(`/books/${bookId}/scaffold`, { method: "POST", body: JSON.stringify({ methodSlug }) }, (d) =>
      scaffoldStartResponseSchema.parse(d).session,
    ),
  answerStep: (bookId: string, stepKey: string, value: unknown): Promise<ScaffoldSessionDto> =>
    request(`/books/${bookId}/scaffold/answer`, { method: "POST", body: JSON.stringify({ stepKey, value }) }, (d) =>
      scaffoldStartResponseSchema.parse(d).session,
    ),
  suggestStep: (bookId: string, stepKey: string): Promise<string> =>
    request(`/books/${bookId}/scaffold/suggest`, { method: "POST", body: JSON.stringify({ stepKey }) }, (d) =>
      suggestionResponseSchema.parse(d).suggestion,
    ),

  // binder
  listBinderTree: (bookId: string): Promise<BinderItemDto[]> =>
    request(`/books/${bookId}/binder/tree`, { method: "GET" }, (d) => binderTreeResponseSchema.parse(d).items),
  createBinderItem: (bookId: string, input: { parentId?: string | null; kind: BinderItemKindDto; title: string }): Promise<BinderItemDto> =>
    request(`/books/${bookId}/binder/items`, { method: "POST", body: JSON.stringify(input) }, (d) =>
      binderItemResponseSchema.parse(d).item,
    ),
  updateBinderItem: (id: string, input: { title?: string; content?: string | null }): Promise<BinderItemDto> =>
    request(`/binder/items/${id}`, { method: "PATCH", body: JSON.stringify(input) }, (d) =>
      binderItemResponseSchema.parse(d).item,
    ),
  moveBinderItem: (id: string, newParentId: string | null): Promise<BinderItemDto> =>
    request(`/binder/items/${id}/move`, { method: "POST", body: JSON.stringify({ parentId: newParentId }) }, (d) =>
      binderItemResponseSchema.parse(d).item,
    ),
  reorderBinderItem: (id: string, position: number): Promise<BinderItemDto[]> =>
    request(`/binder/items/${id}/reorder`, { method: "POST", body: JSON.stringify({ position }) }, (d) =>
      binderItemsResponseSchema.parse(d).items,
    ),
  deleteBinderItem: (id: string, cascade: boolean): Promise<void> =>
    request(`/binder/items/${id}${cascade ? "?cascade=true" : ""}`, { method: "DELETE" }, (): void => undefined),

  // ai assist (candidate only; applying is an explicit save elsewhere)
  aiAction: (
    itemId: string,
    action: AiTextActionDto,
    options: { selection?: string; targetWords?: number } = {},
  ): Promise<string> =>
    request(
      `/binder/items/${itemId}/ai`,
      { method: "POST", body: JSON.stringify({ action, ...options }) },
      (d) => aiCandidateResponseSchema.parse(d).candidate,
    ),
};

/** Narrow alias kept local so the invite DTO type is importable without a cycle. */
type z$invite = { rawToken: string; expiresAt: string; login: string };

export async function fetchHealth(): Promise<{ status: string }> {
  return request("/health", { method: "GET" }, (d) => healthSchema.parse(d));
}
