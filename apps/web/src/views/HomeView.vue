<script setup lang="ts">
import { onMounted, ref } from "vue";
import { fetchHealth } from "../api/client";

const status = ref("…");

onMounted(async () => {
  try {
    status.value = (await fetchHealth()).status;
  } catch (error) {
    status.value = String(error);
  }
});
</script>

<template>
  <main>
    <h1>book-nodes</h1>
    <p>api health: {{ status }}</p>
  </main>
</template>
