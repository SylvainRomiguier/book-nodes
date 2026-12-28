import { describe, expect, it } from "vitest";
import { buildStepSuggestionPrompt } from "../src/application/methods/use-cases.js";
import type { MethodDefinition } from "../src/domain/methods/types.js";

const method: MethodDefinition = {
  id: "save-the-cat",
  slug: "save-the-cat",
  name: "Save the Cat",
  description: "d",
  steps: [
    { key: "opening-image", title: "Opening Image", guidance: "First visual.", example: "Ex.", input: { type: "longform", required: true }, produces: "beat" },
    { key: "setup", title: "Set-Up", guidance: "Ordinary world.", example: "Ex.", input: { type: "longform", required: true }, produces: "beat" },
    { key: "scene-list", title: "Scene List", guidance: "One line per scene.", example: "Ex.", input: { type: "list", required: true }, produces: "scene" },
    { key: "final-image", title: "Final Image", guidance: "Closing image.", prompt: "Suggest a final image that inverts the opening image.", example: "Ex.", input: { type: "longform", required: true }, produces: "beat" },
  ],
};

function step(key: string) {
  return method.steps.find((s) => s.key === key)!;
}

describe("buildStepSuggestionPrompt", () => {
  it("uses an explicit prompt verbatim", () => {
    const messages = buildStepSuggestionPrompt({ method, step: step("final-image"), priorAnswers: [] });
    expect(messages).toHaveLength(2);
    expect(messages[1]!.content).toBe("Suggest a final image that inverts the opening image.");
  });

  it("derives a prompt from method name, step title, guidance, and input kind", () => {
    const messages = buildStepSuggestionPrompt({ method, step: step("setup"), priorAnswers: [] });
    const user = messages[1]!.content;
    expect(user).toContain("Save the Cat");
    expect(user).toContain("Set-Up");
    expect(user).toContain("Ordinary world.");
    expect(user).toContain("longform");
    expect(user).not.toContain("Earlier answers:");
  });

  it("instructs one item per line for list steps", () => {
    const messages = buildStepSuggestionPrompt({ method, step: step("scene-list"), priorAnswers: [] });
    expect(messages[1]!.content).toContain("list");
    expect(messages[1]!.content).toContain("one item per line");
  });

  it("appends prior answers in method order, joining list values with '; '", () => {
    const messages = buildStepSuggestionPrompt({
      method,
      step: step("final-image"),
      priorAnswers: [
        { title: "Opening Image", value: "A frozen platform." },
        { title: "Scene List", value: ["scene one", "scene two"] },
      ],
    });
    const user = messages[1]!.content;
    expect(user).toContain("Earlier answers:");
    expect(user).toContain("Opening Image: A frozen platform.");
    expect(user).toContain("Scene List: scene one; scene two");
    expect(user.indexOf("Opening Image:")).toBeLessThan(user.indexOf("Scene List:"));
  });
});
