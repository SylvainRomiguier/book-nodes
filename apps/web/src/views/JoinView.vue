<script setup lang="ts">
import { ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAuthStore } from "../stores/auth";
import { ApiError } from "../api/client";

const router = useRouter();
const route = useRoute();
const auth = useAuthStore();
const rawToken = ref(typeof route.query.token === "string" ? route.query.token : "");
const password = ref("");
const error = ref<string | null>(null);
const busy = ref(false);

async function submit(): Promise<void> {
  error.value = null;
  busy.value = true;
  try {
    await auth.acceptInvite(rawToken.value.trim(), password.value);
    await router.push("/books");
  } catch (e) {
    error.value =
      e instanceof ApiError && e.status === 404
        ? "This invite is invalid, expired or already used."
        : (e as Error).message;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <main class="page">
    <h1>Accept invitation</h1>
    <form class="card" @submit.prevent="submit">
      <label>
        Invite token
        <input v-model="rawToken" required />
      </label>
      <label>
        Choose a password
        <input v-model="password" type="password" required autocomplete="new-password" />
      </label>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <button type="submit" :disabled="busy">Join</button>
    </form>
  </main>
</template>

<style scoped>
.page {
  max-width: 24rem;
  margin: 4rem auto;
  padding: 0 1rem;
}
.card {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1.5rem;
  border: 1px solid #444;
  border-radius: 8px;
}
label {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
.error {
  color: #c0392b;
  margin: 0;
}
</style>
