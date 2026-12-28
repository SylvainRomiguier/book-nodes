<script setup lang="ts">
import { computed, ref } from "vue";
import type { BinderItemDto } from "@book-nodes/shared";
import { useBinderStore } from "../stores/binder";
import BinderTreeBranch from "./BinderTreeBranch.vue";

const binder = useBinderStore();
const renamingId = ref<string | null>(null);
const renameValue = ref("");
const error = ref<string | null>(null);

const roots = computed(() => binder.childrenOf(null));

function startRename(item: BinderItemDto): void {
  renamingId.value = item.id;
  renameValue.value = item.title;
  error.value = null;
}

async function commitRename(item: BinderItemDto): Promise<void> {
  const title = renameValue.value.trim();
  renamingId.value = null;
  if (title === "" || title === item.title) return;
  try {
    await binder.rename(item.id, title);
  } catch (e) {
    error.value = (e as Error).message;
  }
}

async function move(item: BinderItemDto, newParentId: string | null): Promise<void> {
  error.value = null;
  try {
    await binder.move(item.id, newParentId);
  } catch (e) {
    error.value = (e as Error).message;
  }
}

async function remove(item: BinderItemDto): Promise<void> {
  const hasChildren = binder.childrenOf(item.id).length > 0;
  if (hasChildren && !window.confirm(`"${item.title}" contains items. Delete the whole subtree?`)) return;
  if (!hasChildren && !window.confirm(`Delete "${item.title}"?`)) return;
  error.value = null;
  try {
    await binder.remove(item.id, hasChildren);
  } catch (e) {
    error.value = (e as Error).message;
  }
}

async function createItem(kind: "folder" | "document" | "note"): Promise<void> {
  error.value = null;
  const titles: Record<typeof kind, string> = {
    folder: "New folder",
    document: "New document",
    note: "New note",
  };
  try {
    await binder.create({ parentId: null, kind, title: titles[kind] });
  } catch (e) {
    error.value = (e as Error).message;
  }
}

function draggedId(event: DragEvent): string | null {
  return event.dataTransfer?.getData("text/binder-item") || null;
}

/** Drop onto a folder moves the dragged item inside it. */
async function onDropOnFolder(event: DragEvent, folder: BinderItemDto): Promise<void> {
  const dragged = draggedId(event);
  if (dragged === null || dragged === folder.id) return;
  const item = binder.items.find((i) => i.id === dragged);
  if (item === undefined) return;
  await move(item, folder.id);
}

/** Drop onto a non-folder row reorders the dragged item beside it. */
async function onDropOnRow(event: DragEvent, row: BinderItemDto): Promise<void> {
  const dragged = draggedId(event);
  if (dragged === null || dragged === row.id) return;
  const item = binder.items.find((i) => i.id === dragged);
  if (item === undefined) return;
  const parentId = row.parentId ?? null;
  if (item.parentId !== parentId) {
    await move(item, parentId);
  }
  const siblings = binder.childrenOf(parentId);
  const index = siblings.findIndex((i) => i.id === row.id);
  const position = index === -1 ? siblings.length : index + 1;
  try {
    await binder.reorder(dragged, position);
  } catch (e) {
    error.value = (e as Error).message;
  }
}

/** Drop on the sidebar background lifts the dragged item to root level. */
async function onDropToRoot(event: DragEvent): Promise<void> {
  const dragged = draggedId(event);
  if (dragged === null) return;
  const item = binder.items.find((i) => i.id === dragged);
  if (item === undefined || item.parentId === null) return;
  await move(item, null);
}
</script>

<template>
  <div class="tree" @dragover.prevent @drop.prevent="onDropToRoot">
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <BinderTreeBranch
      v-for="item in roots"
      :key="item.id"
      :item="item"
      :renaming-id="renamingId"
      :rename-value="renameValue"
      @rename-start="startRename"
      @rename-input="renameValue = $event"
      @rename-commit="commitRename"
      @remove="remove"
      @drop-on-folder="onDropOnFolder"
      @drop-on-row="onDropOnRow"
    />
    <div class="add-row">
      <button type="button" class="btn-ghost add-item" @click="createItem('folder')">+ Folder</button>
      <button type="button" class="btn-ghost add-item" @click="createItem('document')">+ Document</button>
      <button type="button" class="btn-ghost add-item" @click="createItem('note')">+ Note</button>
    </div>
  </div>
</template>

<style scoped>
.tree {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
.add-row {
  display: flex;
  gap: 0.25rem;
}
.add-item {
  align-self: flex-start;
  font-size: 0.8125rem;
  padding: 0.25rem 0.75rem;
}
</style>
