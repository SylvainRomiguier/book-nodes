<script setup lang="ts">
import { ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAuthStore } from "../stores/auth";
import { ApiError } from "../api/client";

const router = useRouter();
const route = useRoute();
const auth = useAuthStore();
const login = ref("");
const password = ref("");
const error = ref<string | null>(null);
const busy = ref(false);

async function submit(): Promise<void> {
  error.value = null;
  busy.value = true;
  try {
    await auth.login(login.value, password.value);
    const redirect = typeof route.query.redirect === "string" ? route.query.redirect : "/books";
    await router.push(redirect);
  } catch (e) {
    error.value =
      e instanceof ApiError && e.status === 401 ? "Invalid login or password." : (e as Error).message;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <main class="page">
    <div class="brand">
      <span class="logo" aria-hidden="true"></span>
      <h1>book-nodes</h1>
    </div>
    <form class="card" @submit.prevent="submit">
      <h2>Sign in</h2>
      <label>
        Login
        <input v-model="login" required autocomplete="username" />
      </label>
      <label>
        Password
        <input v-model="password" type="password" required autocomplete="current-password" />
      </label>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <button type="submit" class="btn-primary" :disabled="busy">Sign in</button>
    </form>
  </main>
</template>

<style scoped>
.page {
  max-width: 24rem;
  margin: 4rem auto;
  padding: 0 1rem;
}
.brand {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 1.5rem;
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
.card {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
  padding: 2rem;
}
</style>
