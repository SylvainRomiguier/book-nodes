<script setup lang="ts">
import { computed, ref } from "vue";
import type { BinderItemDto } from "@book-nodes/shared";
import { useBinderStore } from "../stores/binder";
import AiPanel from "../components/AiPanel.vue";

const binder = useBinderStore();
const selectedId = ref<string | null>(null);
const draft = ref("");
const saveError = ref<string | null>(null);

const documents = computed(() => binder.items.filter((item) => item.kind === "document"));
const selected = computed(() => binder.items.find((item) => item.id === selectedId.value) ?? null);

function select(item: BinderItemDto): void {
  selectedId.value = item.id;
  draft.value = item.content ?? "";
  saveError.value = null;
}

/** Explicit save: the only path that writes content back. */
async function save(): Promise<void> {
  if (selected.value === null) return;
  saveError.value = null;
  try {
    await binder.saveContent(selected.value.id, draft.value);
  } catch (e) {
    saveError.value = (e as Error).message;
  }
}

/** Accepting a candidate is an explicit user action, never automatic. */
function acceptCandidate(candidate: string): void {
  draft.value = draft.value === "" ? candidate : `${draft.value}\n\n${candidate}`;
}
</script>

<template>
  <section class="editor">
    <h1>Manuscript</h1>
    <div class="grid">
      <ul class="doc-list">
        <li v-for="doc in documents" :key="doc.id">
          <button
            type="button"
            class="doc-button"
            :class="{ active: doc.id === selectedId }"
            @click="select(doc)"
          >
            {{ doc.title }}
          </button>
        </li>
        <li v-if="documents.length === 0" class="muted empty-note">No documents yet — add one in the tree.</li>
      </ul>

      <div v-if="selected" class="pane">
        <textarea v-model="draft" rows="20" :aria-label="`Content of ${selected.title}`" />
        <div class="actions">
          <button type="button" class="btn-primary" :disabled="draft === (selected.content ?? '')" @click="save">Save</button>
          <span v-if="saveError" class="error" role="alert">{{ saveError }}</span>
        </div>
        <AiPanel :item-id="selected.id" @candidate="acceptCandidate" />
      </div>
      <p v-else class="muted">Select a document on the left.</p>
    </div>
  </section>
</template>

<style scoped>
.grid {
  display: grid;
  grid-template-columns: 14rem 1fr;
  gap: 1.25rem;
  max-width: 64rem;
}
.doc-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}
.doc-button {
  width: 100%;
  text-align: left;
  border-color: transparent;
  background: transparent;
  border-radius: var(--bn-radius-md);
  padding: 0.5rem 0.75rem;
}
.doc-button.active {
  background: var(--bn-primary-soft);
  border-color: var(--bn-sage);
  color: var(--bn-primary-strong);
  font-weight: 600;
}
.empty-note {
  padding: 0.5rem 0.75rem;
}
.pane {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.pane textarea {
  width: 100%;
  background: var(--bn-surface);
  border-radius: var(--bn-radius-lg);
  box-shadow: var(--bn-shadow-inset);
  resize: vertical;
}
.actions {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}
</style>
