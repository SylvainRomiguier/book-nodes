<script setup lang="ts">
import { ref } from "vue";
import { api, ApiError } from "../api/client";

type Action = "generate" | "continue" | "rewrite" | "critique" | "expand";

const props = defineProps<{ itemId: string }>();
const emit = defineEmits<{ (e: "candidate", candidate: string): void }>();

const candidate = ref<string | null>(null);
const error = ref<string | null>(null);
/** The action currently in flight, or null: drives spinner + busy labels. */
const busyAction = ref<Action | null>(null);
/** Word target for the expand action (SPEC-ai-assist.md); 25–5000, default 300. */
const targetWords = ref(300);
const MIN_WORDS = 25;
const MAX_WORDS = 5000;

const actions: readonly Action[] = ["generate", "continue", "rewrite", "critique", "expand"];
const LABELS: Record<Action, string> = {
  generate: "Generate",
  continue: "Continue",
  rewrite: "Rewrite",
  critique: "Critique",
  expand: "Expand",
};
const ONGOING: Record<Action, string> = {
  generate: "Generating…",
  continue: "Continuing…",
  rewrite: "Rewriting…",
  critique: "Critiquing…",
  expand: "Expanding…",
};

async function run(action: Action): Promise<void> {
  busyAction.value = action;
  error.value = null;
  try {
    candidate.value = await api.aiAction(props.itemId, action, {
      ...(action === "expand" ? { targetWords: targetWords.value } : {}),
    });
  } catch (e) {
    error.value =
      e instanceof ApiError && e.status === 502
        ? "The language model is unavailable. Check that LM Studio is running."
        : (e as Error).message;
    candidate.value = null;
  } finally {
    busyAction.value = null;
  }
}

function accept(): void {
  if (candidate.value !== null) emit("candidate", candidate.value);
}

function discard(): void {
  candidate.value = null;
}
</script>

<template>
  <div class="panel">
    <h3>AI assist</h3>
    <p class="muted">Candidates are suggestions only — nothing is written until you accept.</p>
    <div class="buttons">
      <button
        v-for="action in actions"
        :key="action"
        type="button"
        :class="action === 'generate' ? 'btn-primary' : ''"
        :disabled="busyAction !== null"
        :aria-busy="busyAction === action"
        @click="run(action)"
      >
        <span v-if="busyAction === action" class="spinner" aria-hidden="true"></span>
        {{ busyAction === action ? ONGOING[action] : LABELS[action] }}
      </button>
    </div>
    <label class="length">
      <span>Expand length (words)</span>
      <input
        v-model.number="targetWords"
        type="number"
        :min="MIN_WORDS"
        :max="MAX_WORDS"
        step="25"
        :disabled="busyAction !== null && busyAction !== 'expand'"
      />
    </label>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <div v-if="candidate !== null" class="candidate">
      <h4>Candidate <span class="badge">suggestion</span></h4>
      <p>{{ candidate }}</p>
      <div class="buttons">
        <button type="button" class="btn-primary" @click="accept">Accept into draft</button>
        <button type="button" class="btn-ghost" @click="discard">Discard</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.panel {
  background: var(--bn-surface);
  border: 1px solid var(--bn-border);
  border-radius: var(--bn-radius-lg);
  box-shadow: var(--bn-shadow-1);
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
}
.buttons {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}
.candidate {
  border-left: 3px solid var(--bn-sage);
  padding-left: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  align-items: flex-start;
}
.candidate h4 {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.candidate p {
  margin: 0;
}
.length {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.875rem;
  color: var(--bn-text-muted);
}
.length input {
  width: 6rem;
  padding: 0.25rem 0.5rem;
  border: 1px solid var(--bn-border);
  border-radius: var(--bn-radius-sm);
  background: var(--bn-surface);
  color: inherit;
}
</style>
