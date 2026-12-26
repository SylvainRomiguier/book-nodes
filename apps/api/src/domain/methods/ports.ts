import type { Artifact, ScaffoldSession } from "./types.js";

/** Persistence for guided scaffold sessions (one active lineage per book). */
export interface ScaffoldRepository {
  save(session: ScaffoldSession): Promise<void>;
  findLatestByBook(userId: string, bookId: string): Promise<ScaffoldSession | null>;
}

/** Persistence for artifacts a scaffold step produces. */
export interface ArtifactRepository {
  save(artifact: Artifact, sessionId: string): Promise<void>;
  listByBook(userId: string, bookId: string): Promise<Artifact[]>;
}
