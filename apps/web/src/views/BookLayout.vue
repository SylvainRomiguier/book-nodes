<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import type { BookDto } from "@book-nodes/shared";
import { api } from "../api/client";
import { useAuthStore } from "../stores/auth";
import { useBinderStore } from "../stores/binder";
import BinderTree from "../components/BinderTree.vue";

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const binder = useBinderStore();
const book = ref<BookDto | null>(null);
const error = ref<string | null>(null);

onMounted(async () => {
  const bookId = route.params.bookId as string;
  try {
    book.value = await api.getBook(bookId);
    await binder.load(bookId);
  } catch (e) {
    error.value = (e as Error).message;
  }
});
</script>

<template>
  <main class="layout">
    <aside class="sidebar">
      <header>
        <RouterLink to="/books">← Books</RouterLink>
        <strong v-if="book">{{ book.title }}</strong>
      </header>
      <nav class="tabs" aria-label="Book sections">
        <RouterLink :to="`/books/${route.params.bookId}/scaffold`">Structure</RouterLink>
        <RouterLink :to="`/books/${route.params.bookId}/manuscript`">Manuscript</RouterLink>
      </nav>
      <BinderTree />
      <button type="button" class="btn-ghost signout" @click="auth.logout(); router.push('/login')">Sign out</button>
    </aside>
    <section class="content">
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <RouterView />
    </section>
  </main>
</template>

<style scoped>
.layout {
  display: grid;
  grid-template-columns: 18rem 1fr;
  min-height: 100vh;
}
.sidebar {
  background: var(--bn-surface);
  border-right: 1px solid var(--bn-border);
  padding: 1.25rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.sidebar header {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
.sidebar header a {
  font-size: 0.8125rem;
  font-weight: 600;
}
.sidebar header strong {
  font-size: 1.0625rem;
  font-weight: 700;
}
/* Pill tabs, like the design guide's TABS control */
.tabs {
  display: flex;
  gap: 0.25rem;
  padding: 0.25rem;
  background: var(--bn-inset);
  border-radius: var(--bn-radius-pill);
  box-shadow: var(--bn-shadow-inset);
}
.tabs a {
  flex: 1;
  text-align: center;
  padding: 0.375rem 0.75rem;
  border-radius: var(--bn-radius-pill);
  color: var(--bn-text-muted);
  font-size: 0.875rem;
  font-weight: 600;
  transition:
    background 0.15s ease,
    color 0.15s ease;
}
.tabs a:hover {
  color: var(--bn-text);
  text-decoration: none;
}
.tabs a.router-link-active {
  background: var(--bn-primary);
  color: #fdfcf8;
}
.content {
  padding: 2rem;
}
.signout {
  margin-top: auto;
  align-self: flex-start;
}
</style>
