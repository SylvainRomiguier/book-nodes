import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { methodDefinitionSchema, type MethodDefinitionDto } from "@book-nodes/shared";
import type { MethodDefinition } from "../../domain/methods/types.js";

/**
 * Loads and validates every catalog fixture at boot. An invalid fixture fails
 * loudly here rather than surfacing as a runtime surprise later.
 */
export function loadCatalog(dir: string): MethodDefinition[] {
  const files = readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (files.length === 0) throw new Error(`method catalog directory is empty: ${dir}`);

  const methods: MethodDefinition[] = [];
  for (const file of files) {
    const path = join(dir, file);
    let json: unknown;
    try {
      json = JSON.parse(readFileSync(path, "utf8"));
    } catch (cause) {
      throw new Error(`method fixture ${file} is not valid JSON`, { cause });
    }
    const parsed = methodDefinitionSchema.safeParse(json);
    if (!parsed.success) {
      const issues = parsed.error.issues
        .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
        .join("\n");
      throw new Error(`method fixture ${file} failed validation:\n${issues}`);
    }
    const definition: MethodDefinitionDto = parsed.data;
    const keys = new Set<string>();
    for (const step of definition.steps) {
      if (keys.has(step.key)) {
        throw new Error(`method fixture ${file} has duplicate step key: ${step.key}`);
      }
      keys.add(step.key);
      if (step.input.type === "select" && (step.input.options === undefined || step.input.options.length === 0)) {
        throw new Error(`method fixture ${file} step ${step.key}: select input requires options`);
      }
    }
    methods.push(definition);
  }
  return methods;
}
