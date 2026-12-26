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
      <nav>
        <RouterLink :to="`/books/${route.params.bookId}/scaffold`">Structure</RouterLink>
        <RouterLink :to="`/books/${route.params.bookId}/manuscript`">Manuscript</RouterLink>
      </nav>
      <BinderTree />
      <button type="button" class="link" @click="auth.logout(); router.push('/login')">Sign out</button>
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
  border-right: 1px solid #444;
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.sidebar header {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
.sidebar nav {
  display: flex;
  gap: 0.75rem;
}
.content {
  padding: 1.5rem;
}
.error {
  color: #c0392b;
}
.link {
  background: none;
  border: none;
  color: inherit;
  text-decoration: underline;
  cursor: pointer;
  align-self: flex-start;
}
</style>
