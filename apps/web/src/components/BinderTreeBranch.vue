<script setup lang="ts">
import { computed } from "vue";
import type { BinderItemDto } from "@book-nodes/shared";
import { useBinderStore } from "../stores/binder";

const props = defineProps<{
  item: BinderItemDto;
  renamingId: string | null;
  renameValue: string;
}>();
const emit = defineEmits<{
  (e: "rename-start", item: BinderItemDto): void;
  (e: "rename-input", value: string): void;
  (e: "rename-commit", item: BinderItemDto): void;
  (e: "remove", item: BinderItemDto): void;
  (e: "drop-on-folder", event: DragEvent, item: BinderItemDto): void;
  (e: "drop-on-row", event: DragEvent, item: BinderItemDto): void;
}>();

const binder = useBinderStore();
const children = computed(() => binder.childrenOf(props.item.id));
const isRenaming = computed(() => props.renamingId === props.item.id);
const kindClass = computed(() =>
  props.item.kind === "folder" ? "" : props.item.kind === "note" ? "peach" : "cream",
);

function onDragStart(event: DragEvent): void {
  event.dataTransfer?.setData("text/binder-item", props.item.id);
}

function onDrop(event: DragEvent): void {
  if (props.item.kind === "folder") emit("drop-on-folder", event, props.item);
  else emit("drop-on-row", event, props.item);
}
</script>

<template>
  <li class="branch" draggable="true" @dragstart="onDragStart" @dragover.prevent @drop.prevent="onDrop">
    <div class="row">
      <input
        v-if="isRenaming"
        :value="renameValue"
        @input="emit('rename-input', ($event.target as HTMLInputElement).value)"
        @keyup.enter="emit('rename-commit', item)"
        @blur="emit('rename-commit', item)"
      />
      <button
        v-else
        type="button"
        class="title"
        :title="`${item.title} — click to rename`"
        @click="emit('rename-start', item)"
      >
        {{ item.title }}
      </button>
      <span class="badge" :class="kindClass">{{ item.kind }}</span>
      <button type="button" class="btn-danger" :title="`Delete ${item.title}`" @click="emit('remove', item)">×</button>
    </div>
    <ul v-if="children.length > 0">
      <BinderTreeBranch
        v-for="child in children"
        :key="child.id"
        :item="child"
        :renaming-id="renamingId"
        :rename-value="renameValue"
        @rename-start="emit('rename-start', $event)"
        @rename-input="emit('rename-input', $event)"
        @rename-commit="emit('rename-commit', $event)"
        @remove="emit('remove', $event)"
        @drop-on-folder="emit('drop-on-folder', $event, child)"
        @drop-on-row="emit('drop-on-row', $event, child)"
      />
    </ul>
  </li>
</template>

<style scoped>
.branch {
  list-style: none;
}
.row {
  display: flex;
  gap: 0.375rem;
  align-items: center;
  border-radius: var(--bn-radius-sm);
  transition: background 0.15s ease;
}
.row:hover {
  background: var(--bn-inset);
}
.title {
  flex: 1;
  min-width: 0;
  text-align: left;
  background: none;
  border: none;
  border-radius: var(--bn-radius-sm);
  color: inherit;
  cursor: text;
  padding: 0.25rem 0.375rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* Compact icon button so long titles keep their space */
button.btn-danger {
  padding: 0.25rem 0.625rem;
}
.title:hover {
  background: transparent;
  box-shadow: none;
}
.row input {
  flex: 1;
  min-width: 0;
  padding: 0.25rem 0.5rem;
}
.badge {
  flex-shrink: 0;
}
</style>
