import { describe, expect, it } from "vitest";
import { ScaffoldEngine, validateValue } from "../src/domain/methods/scaffold-engine.js";
import { loadCatalog } from "../src/methods/catalog/loader.js";
import { CATALOG_DIR } from "../src/config/paths.js";
import type { MethodDefinition } from "../src/domain/methods/types.js";
import { StepValidationError } from "../src/domain/methods/errors.js";

const clock = new Date("2026-01-01T00:00:00.000Z");

function sampleValue(method: MethodDefinition, stepIndex: number): unknown {
  const step = method.steps[stepIndex]!;
  switch (step.input.type) {
    case "text":
      return "one sentence";
    case "longform":
      return "a paragraph of prose";
    case "list":
      return ["scene one", "scene two"];
    case "select":
      return step.input.options?.[0] ?? "option-a";
  }
}

/**
 * The contract test: the engine must run every catalog method — and a synthetic
 * sixth — with zero method-specific code.
 */
function runContract(method: MethodDefinition): void {
  const engine = new ScaffoldEngine();
  const session = engine.startSession({
    bookId: "book-1",
    userId: "user-1",
    method,
    now: clock,
  });
  expect(session.currentStepKey).toBe(method.steps[0]!.key);
  expect(session.status).toBe("in-progress");

  const artifacts: { kind: string; methodStepKey: string }[] = [];
  method.steps.forEach((step, index) => {
    expect(session.currentStepKey).toBe(step.key);
    artifacts.push(
      ...engine.answer(session, method, step.key, sampleValue(method, index), clock),
    );
  });

  expect(session.status).toBe("completed");
  expect(session.currentStepKey).toBeNull();
  expect(session.answers).toHaveLength(method.steps.length);

  const expectedKinds = method.steps
    .filter((s) => s.produces !== undefined)
    .map((s) => s.produces);
  expect(artifacts.map((a) => a.kind).sort()).toEqual(expectedKinds.sort());
}

describe("ScaffoldEngine contract", () => {
  it("runs every catalog method end to end", () => {
    for (const method of loadCatalog(CATALOG_DIR)) runContract(method);
  });

  it("runs a synthetic sixth method unchanged (open/closed)", () => {
    runContract({
      id: "synthetic-sixth",
      slug: "synthetic-sixth",
      name: "Synthetic Sixth",
      description: "Proves adding a method needs no engine change.",
      steps: [
        { key: "one", title: "One", guidance: "g", example: "Example.", input: { type: "text", required: true }, produces: "thing" },
        { key: "two", title: "Two", guidance: "g", example: "Example.", input: { type: "select", required: true, options: ["a", "b"] }, produces: "thing" },
        { key: "three", title: "Three", guidance: "g", example: "Example.", input: { type: "list", required: true } },
      ],
    });
  });
});

describe("ScaffoldEngine validation", () => {
  const method: MethodDefinition = {
    id: "m",
    slug: "m",
    name: "M",
    description: "d",
    steps: [
      { key: "title", title: "T", guidance: "g", example: "Example.", input: { type: "text", required: true } },
      { key: "pick", title: "P", guidance: "g", example: "Example.", input: { type: "select", required: true, options: ["a", "b"] } },
      { key: "items", title: "I", guidance: "g", example: "Example.", input: { type: "list", required: true } },
      { key: "optional", title: "O", guidance: "g", example: "Example.", input: { type: "longform", required: false } },
    ],
  };

  it("rejects invalid values with field-level issues", () => {
    const engine = new ScaffoldEngine();
    const session = engine.startSession({ bookId: "b", userId: "u", method, now: clock });

    expect(() => engine.answer(session, method, "title", "", clock)).toThrow(StepValidationError);
    expect(() => engine.answer(session, method, "title", "   ", clock)).toThrow(StepValidationError);
    expect(() => engine.answer(session, method, "pick", "c", clock)).toThrow(StepValidationError);
    expect(() => engine.answer(session, method, "items", "not-an-array", clock)).toThrow(StepValidationError);
    expect(() => engine.answer(session, method, "items", ["ok", 42], clock)).toThrow(StepValidationError);
    expect(() => engine.answer(session, method, "missing-step", "x", clock)).toThrow(StepValidationError);
  });

  it("accepts a blank optional answer and replaces re-answered steps", () => {
    const engine = new ScaffoldEngine();
    const session = engine.startSession({ bookId: "b", userId: "u", method, now: clock });

    engine.answer(session, method, "title", "first", clock);
    engine.answer(session, method, "title", "second", clock);
    expect(session.answers.filter((a) => a.stepKey === "title")).toHaveLength(1);

    engine.answer(session, method, "pick", "a", clock);
    engine.answer(session, method, "items", ["x"], clock);
    engine.answer(session, method, "optional", undefined, clock);
    expect(session.status).toBe("completed");
    expect(validateValue(method.steps[3]!, undefined)).toEqual([]);
  });

  it("refuses answers once the session is completed", () => {
    const engine = new ScaffoldEngine();
    const session = engine.startSession({ bookId: "b", userId: "u", method, now: clock });
    engine.answer(session, method, "title", "t", clock);
    engine.answer(session, method, "pick", "a", clock);
    engine.answer(session, method, "items", ["x"], clock);
    engine.answer(session, method, "optional", "o", clock);
    expect(session.status).toBe("completed");
    expect(() => engine.answer(session, method, "title", "again", clock)).toThrow(StepValidationError);
  });
});
