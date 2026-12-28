<script setup lang="ts">
import { onMounted, ref, computed, watch } from "vue";
import { useRoute } from "vue-router";
import { useScaffoldStore } from "../stores/scaffold";
import { api } from "../api/client";

const route = useRoute();
const scaffold = useScaffoldStore();
const selectedMethod = ref("");
const stepValue = ref<unknown>("");
const suggestError = ref<string | null>(null);
const answerField = ref<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null>(null);
const suggestInFlight = ref(false);

const bookId = computed(() => route.params.bookId as string);
const step = computed(() => scaffold.currentStep);
const completed = computed(() => scaffold.session?.status === "completed");

onMounted(async () => {
  await scaffold.loadMethods();
  const state = await api.getScaffoldState(bookId.value);
  scaffold.session = state.session;
  scaffold.answers = state.answers;
  if (state.session !== null) {
    scaffold.method = scaffold.methods.find((m) => m.id === state.session?.methodId) ?? null;
  }
});

async function start(): Promise<void> {
  suggestError.value = null;
  await scaffold.start(bookId.value, selectedMethod.value);
}

function parseListInput(raw: string): string[] {
  return raw.split("\n").map((line) => line.trim()).filter((line) => line.length > 0);
}

function isAnswerEmpty(): boolean {
  if (step.value?.input.type === "list") return parseListInput(inputValue(stepValue.value)).length === 0;
  return inputValue(stepValue.value) === "";
}

async function submitAnswer(): Promise<void> {
  if (step.value === null) return;
  suggestError.value = null;
  const value =
    step.value.input.type === "list" ? parseListInput(inputValue(stepValue.value)) : stepValue.value;
  await scaffold.answer(bookId.value, step.value.key, value);
  stepValue.value = "";
}

async function suggest(): Promise<void> {
  if (step.value === null) return;
  suggestError.value = null;
  suggestInFlight.value = true;
  try {
    await scaffold.suggest(bookId.value, step.value.key);
  } catch (e) {
    suggestError.value = (e as Error).message;
  } finally {
    suggestInFlight.value = false;
  }
}

// A candidate belongs to the step it was requested for; never carry it
// into another step.
watch(
  () => step.value?.key,
  () => {
    scaffold.lastSuggestion = null;
  },
);

function insertSuggestion(): void {
  const suggestion = scaffold.lastSuggestion;
  if (suggestion === null || step.value === null) return;
  const field = answerField.value;
  const separator = step.value.input.type === "longform" || step.value.input.type === "list" ? "\n" : " ";
  // Clicking this button blurs the field, so do not require focus: the
  // caret position is retained on blur and still identifies the spot.
  if (field !== null && "selectionStart" in field && typeof field.selectionStart === "number") {
    field.setRangeText(suggestion, field.selectionStart, field.selectionEnd ?? field.selectionStart, "end");
    stepValue.value = field.value;
    field.focus();
    return;
  }
  const current = inputValue(stepValue.value);
  stepValue.value = current === "" ? suggestion : `${current}${separator}${suggestion}`;
  if (field !== null && "setSelectionRange" in field) {
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  }
}

function inputValue(v: unknown): string {
  return typeof v === "string" ? v : v === undefined || v === null ? "" : String(v);
}
</script>

<template>
  <section>
    <h1>Structure wizard</h1>

    <form v-if="scaffold.method === null" class="card" @submit.prevent="start">
      <label>
        Story method
        <select v-model="selectedMethod" required>
          <option value="" disabled>Select a method…</option>
          <option v-for="m in scaffold.methods" :key="m.slug" :value="m.slug">
            {{ m.name }} ({{ m.steps.length }} steps)
          </option>
        </select>
      </label>
      <button type="submit" class="btn-primary" :disabled="selectedMethod === ''">Start</button>
    </form>

    <div v-else>
      <p class="muted">
        Method: {{ scaffold.method.name }} —
        {{ scaffold.session?.status === "completed" ? "completed" : "in progress" }}
      </p>

      <div v-if="completed" class="success" role="status">
        ✓ Scaffold complete. Your skeleton is in the binder.
      </div>

      <div v-else-if="step" class="step card">
        <h2>{{ step.title }}</h2>
        <p class="guidance">{{ step.guidance }}</p>
        <p v-if="step.prompt" class="prompt">{{ step.prompt }}</p>
        <div class="example">
          <h3>Example</h3>
          <p>{{ step.example }}</p>
        </div>

        <label v-if="step.input.type === 'text'">
          Answer
          <input
            ref="answerField"
            :value="inputValue(stepValue)"
            @input="stepValue = ($event.target as HTMLInputElement).value"
          />
        </label>
        <label v-else-if="step.input.type === 'longform' || step.input.type === 'list'">
          Answer
          <textarea
            ref="answerField"
            :value="inputValue(stepValue)"
            rows="8"
            @input="stepValue = ($event.target as HTMLTextAreaElement).value"
          />
        </label>
        <label v-else-if="step.input.type === 'select'">
          Answer
          <select ref="answerField" :value="inputValue(stepValue)" @change="stepValue = ($event.target as HTMLSelectElement).value">
            <option value="" disabled>Select…</option>
            <option v-for="opt in step.input.options ?? []" :key="opt" :value="opt">{{ opt }}</option>
          </select>
        </label>

        <div class="actions">
          <button
            type="button"
            :disabled="suggestInFlight"
            :aria-busy="suggestInFlight"
            @click="suggest"
          >
            <span v-if="suggestInFlight" class="spinner" aria-hidden="true"></span>
            {{ suggestInFlight ? "Suggesting…" : "Suggest with AI" }}
          </button>
          <button
            type="button"
            class="btn-primary"
            :disabled="step.input.required && isAnswerEmpty()"
            @click="submitAnswer"
          >
            Save &amp; continue
          </button>
        </div>

        <div v-if="suggestError" class="error" role="alert">{{ suggestError }}</div>
        <div v-if="scaffold.lastSuggestion !== null" class="candidate">
          <h3>
            AI candidate <span class="badge">suggestion</span>
          </h3>
          <p>{{ scaffold.lastSuggestion }}</p>
          <button type="button" class="btn-primary" @click="insertSuggestion">Insert suggestion</button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.card {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
  padding: 1.5rem;
  max-width: 44rem;
}
.step {
  gap: 0.875rem;
}
.actions {
  display: flex;
  gap: 0.5rem;
}
.guidance {
  margin: 0;
  color: var(--bn-text-muted);
}
.prompt {
  margin: 0;
  padding: 0.75rem 1rem;
  background: var(--bn-inset);
  border-radius: var(--bn-radius-md);
  box-shadow: var(--bn-shadow-inset);
  font-style: italic;
  color: var(--bn-text-muted);
}
.example {
  margin: 0;
  padding: 0.75rem 1rem;
  background: var(--bn-inset);
  border-radius: var(--bn-radius-md);
  box-shadow: var(--bn-shadow-inset);
  color: var(--bn-text-muted);
}
.example h3 {
  margin: 0 0 0.25rem;
  font-size: 0.8125rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.example p {
  margin: 0;
}
.candidate {
  border-left: 3px solid var(--bn-sage);
  padding-left: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  align-items: flex-start;
}
.candidate h3 {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.spinner {
  display: inline-block;
  width: 0.875rem;
  height: 0.875rem;
  border: 2px solid var(--bn-border-strong);
  border-top-color: var(--bn-primary);
  border-radius: var(--bn-radius-pill);
  animation: bn-spin 0.8s linear infinite;
  vertical-align: -0.125em;
  margin-right: 0.375rem;
}
@keyframes bn-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
