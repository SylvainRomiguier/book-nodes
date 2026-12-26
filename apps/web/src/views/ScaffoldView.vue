<script setup lang="ts">
import { onMounted, ref, computed } from "vue";
import { useRoute } from "vue-router";
import { useScaffoldStore } from "../stores/scaffold";
import { api } from "../api/client";

const route = useRoute();
const scaffold = useScaffoldStore();
const selectedMethod = ref("");
const stepValue = ref<unknown>("");
const suggestError = ref<string | null>(null);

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

async function submitAnswer(): Promise<void> {
  if (step.value === null) return;
  suggestError.value = null;
  await scaffold.answer(bookId.value, step.value.key, stepValue.value);
  stepValue.value = "";
}

async function suggest(): Promise<void> {
  if (step.value === null) return;
  suggestError.value = null;
  try {
    await scaffold.suggest(bookId.value, step.value.key);
  } catch (e) {
    suggestError.value = (e as Error).message;
  }
}

function useSuggestion(): void {
  if (scaffold.lastSuggestion !== null) stepValue.value = scaffold.lastSuggestion;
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
      <button type="submit" :disabled="selectedMethod === ''">Start</button>
    </form>

    <div v-else>
      <p class="muted">
        Method: {{ scaffold.method.name }} —
        {{ scaffold.session?.status === "completed" ? "completed" : "in progress" }}
      </p>

      <div v-if="completed" class="done" role="status">
        Scaffold complete. Your skeleton is in the binder.
      </div>

      <div v-else-if="step" class="step card">
        <h2>{{ step.title }}</h2>
        <p class="guidance">{{ step.guidance }}</p>
        <p v-if="step.prompt" class="prompt">{{ step.prompt }}</p>

        <label v-if="step.input.type === 'text'">
          Answer
          <input :value="inputValue(stepValue)" @input="stepValue = ($event.target as HTMLInputElement).value" />
        </label>
        <label v-else-if="step.input.type === 'longform'">
          Answer
          <textarea :value="inputValue(stepValue)" rows="8" @input="stepValue = ($event.target as HTMLTextAreaElement).value" />
        </label>
        <label v-else-if="step.input.type === 'select'">
          Answer
          <select :value="inputValue(stepValue)" @change="stepValue = ($event.target as HTMLSelectElement).value">
            <option value="" disabled>Select…</option>
            <option v-for="opt in step.input.options ?? []" :key="opt" :value="opt">{{ opt }}</option>
          </select>
        </label>

        <div class="actions">
          <button v-if="step.suggestWithAi" type="button" @click="suggest">Suggest with AI</button>
          <button
            type="button"
            :disabled="step.input.required && inputValue(stepValue) === ''"
            @click="submitAnswer"
          >
            Save &amp; continue
          </button>
        </div>

        <div v-if="suggestError" class="error" role="alert">{{ suggestError }}</div>
        <div v-if="scaffold.lastSuggestion !== null" class="candidate">
          <h3>AI candidate</h3>
          <p>{{ scaffold.lastSuggestion }}</p>
          <button type="button" @click="useSuggestion">Use as answer</button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.card {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1rem;
  border: 1px solid #444;
  border-radius: 8px;
  max-width: 40rem;
}
label {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
.actions {
  display: flex;
  gap: 0.5rem;
}
.candidate {
  border-left: 3px solid #666;
  padding-left: 0.75rem;
}
.error {
  color: #c0392b;
}
.muted {
  color: #888;
}
.done {
  border: 1px solid #2e7d32;
  border-radius: 8px;
  padding: 1rem;
  max-width: 40rem;
}
</style>
