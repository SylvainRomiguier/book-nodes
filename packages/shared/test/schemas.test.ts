import { describe, expect, it } from "vitest";
import { healthSchema } from "../src/index.js";

describe("shared schemas", () => {
  it("accepts a valid health payload", () => {
    expect(healthSchema.parse({ status: "ok" })).toEqual({ status: "ok" });
  });

  it("rejects an invalid health payload", () => {
    expect(() => healthSchema.parse({ status: 42 })).toThrow();
  });
});
