<script setup lang="ts">
import { ref } from "vue";
import { api, ApiError } from "../api/client";

type Action = "generate" | "continue" | "rewrite" | "critique";

const props = defineProps<{ itemId: string }>();
const emit = defineEmits<{ (e: "candidate", candidate: string): void }>();

const candidate = ref<string | null>(null);
const error = ref<string | null>(null);
const busy = ref(false);

async function run(action: Action): Promise<void> {
  busy.value = true;
  error.value = null;
  try {
    candidate.value = await api.aiAction(props.itemId, action);
  } catch (e) {
    error.value =
      e instanceof ApiError && e.status === 502
        ? "The language model is unavailable. Check that LM Studio is running."
        : (e as Error).message;
    candidate.value = null;
  } finally {
    busy.value = false;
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
      <button type="button" :disabled="busy" @click="run('generate')">Generate</button>
      <button type="button" :disabled="busy" @click="run('continue')">Continue</button>
      <button type="button" :disabled="busy" @click="run('rewrite')">Rewrite</button>
      <button type="button" :disabled="busy" @click="run('critique')">Critique</button>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <div v-if="candidate !== null" class="candidate">
      <h4>Candidate</h4>
      <p>{{ candidate }}</p>
      <div class="buttons">
        <button type="button" @click="accept">Accept into draft</button>
        <button type="button" @click="discard">Discard</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.panel {
  border: 1px dashed #666;
  border-radius: 8px;
  padding: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.buttons {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}
.candidate {
  border-left: 3px solid #666;
  padding-left: 0.75rem;
}
.error {
  color: #c0392b;
  margin: 0;
}
.muted {
  color: #888;
  margin: 0;
}
</style>
