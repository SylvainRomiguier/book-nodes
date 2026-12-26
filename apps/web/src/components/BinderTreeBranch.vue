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
      <button v-else type="button" class="title" :title="`Rename ${item.title}`" @click="emit('rename-start', item)">
        {{ item.title }}
      </button>
      <span class="kind">{{ item.kind }}</span>
      <button type="button" class="danger" @click="emit('remove', item)">×</button>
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
  gap: 0.25rem;
  align-items: center;
}
.title {
  flex: 1;
  text-align: left;
  background: none;
  border: none;
  color: inherit;
  cursor: text;
}
.kind {
  color: #888;
  font-size: 0.75rem;
}
.danger {
  background: none;
  border: none;
  color: #c0392b;
  cursor: pointer;
}
</style>
