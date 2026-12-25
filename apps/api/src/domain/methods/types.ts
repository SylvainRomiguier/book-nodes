/**
 * Domain shapes for the methods capability. Mirrors the wire schemas in
 * `packages/shared` structurally; the domain stays free of external imports
 * (enforced by test/boundary.test.ts).
 */

export type StepInputType = "text" | "longform" | "list" | "select";

export interface MethodStep {
  key: string;
  title: string;
  guidance: string;
  prompt?: string;
  input: {
    type: StepInputType;
    options?: string[];
    required: boolean;
  };
  produces?: string;
  suggestWithAi?: boolean;
}

export interface MethodDefinition {
  id: string;
  slug: string;
  name: string;
  description: string;
  steps: MethodStep[];
}

export interface StepAnswer {
  stepKey: string;
  value: unknown;
  answeredAt: string;
}

export interface ScaffoldSession {
  id: string;
  bookId: string;
  userId: string;
  methodId: string;
  currentStepKey: string | null;
  answers: StepAnswer[];
  status: "in-progress" | "completed";
}

export interface Artifact {
  id: string;
  bookId: string;
  userId: string;
  methodStepKey: string;
  kind: string;
  payload: unknown;
  linkedBinderItemId?: string;
}
