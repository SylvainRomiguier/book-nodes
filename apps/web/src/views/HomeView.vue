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
  <main class="page">
    <div class="card">
      <div class="brand">
        <span class="logo" aria-hidden="true"></span>
        <h1>book-nodes</h1>
      </div>
      <p class="muted">api health: {{ status }}</p>
    </div>
  </main>
</template>

<style scoped>
.page {
  max-width: 24rem;
  margin: 4rem auto;
  padding: 0 1rem;
}
.card {
  padding: 2rem;
}
.brand {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 1rem;
}
.logo {
  width: 2rem;
  height: 2rem;
  border-radius: var(--bn-radius-sm);
  background: var(--bn-primary);
  box-shadow:
    inset -0.375rem -0.375rem 0 var(--bn-sage),
    var(--bn-shadow-1);
}
</style>