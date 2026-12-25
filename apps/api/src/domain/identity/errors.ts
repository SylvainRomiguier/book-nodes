export class DomainError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "DomainError";
  }
}

export class DomainInvariantError extends DomainError {
  constructor(message: string) {
    super(message);
    this.name = "DomainInvariantError";
  }
}

export class InvalidCredentialsError extends DomainError {
  constructor() {
    super("Invalid login or password");
    this.name = "InvalidCredentialsError";
  }
}

export class DuplicateLoginError extends DomainError {
  constructor(login: string) {
    super(`Login already taken: ${login}`);
    this.name = "DuplicateLoginError";
  }
}

export class InviteExpiredError extends DomainError {
  constructor() {
    super("Invite token has expired");
    this.name = "InviteExpiredError";
  }
}

export class InviteUsedError extends DomainError {
  constructor() {
    super("Invite token has already been used");
    this.name = "InviteUsedError";
  }
}

export class InvalidInviteError extends DomainError {
  constructor() {
    super("Invite token is not valid");
    this.name = "InvalidInviteError";
  }
}

export class InvalidTokenError extends DomainError {
  constructor() {
    super("Authentication token is not valid");
    this.name = "InvalidTokenError";
  }
}

export class AccessDeniedError extends DomainError {
  constructor() {
    super("Insufficient permissions");
    this.name = "AccessDeniedError";
  }
}

export class AlreadyBootstrappedError extends DomainError {
  constructor() {
    super("An instance has already been bootstrapped");
    this.name = "AlreadyBootstrappedError";
  }
}

export class NotFoundError extends DomainError {
  constructor(what: string) {
    super(`${what} not found`);
    this.name = "NotFoundError";
  }
}
