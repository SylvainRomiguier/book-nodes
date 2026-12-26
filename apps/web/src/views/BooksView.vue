<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import type { BookDto } from "@book-nodes/shared";
import { api } from "../api/client";
import { useAuthStore } from "../stores/auth";

const router = useRouter();
const auth = useAuthStore();
const books = ref<BookDto[]>([]);
const newTitle = ref("");
const error = ref<string | null>(null);

async function load(): Promise<void> {
  try {
    books.value = await api.listBooks();
    error.value = null;
  } catch (e) {
    error.value = (e as Error).message;
  }
}

async function create(): Promise<void> {
  const title = newTitle.value.trim();
  if (title === "") return;
  try {
    const book = await api.createBook(title);
    newTitle.value = "";
    books.value = [...books.value, book];
  } catch (e) {
    error.value = (e as Error).message;
  }
}

async function remove(book: BookDto): Promise<void> {
  if (!window.confirm(`Delete "${book.title}" and everything inside it?`)) return;
  try {
    await api.deleteBook(book.id);
    books.value = books.value.filter((b) => b.id !== book.id);
  } catch (e) {
    error.value = (e as Error).message;
  }
}

onMounted(load);
</script>

<template>
  <main class="page">
    <header>
      <h1>Books</h1>
      <button type="button" class="link" @click="auth.logout(); router.push('/login')">Sign out</button>
    </header>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <form class="row" @submit.prevent="create">
      <input v-model="newTitle" placeholder="New book title" aria-label="New book title" />
      <button type="submit" class="btn-primary">Create</button>
    </form>
    <ul class="list">
      <li v-for="book in books" :key="book.id" class="list-item">
        <RouterLink class="book-title" :to="`/books/${book.id}/manuscript`">{{ book.title }}</RouterLink>
        <button type="button" class="btn-danger" @click="remove(book)">Delete</button>
      </li>
    </ul>
    <div v-if="books.length === 0" class="empty">
      <p class="muted">No books yet — create your first one above.</p>
    </div>
  </main>
</template>

<style scoped>
.page {
  max-width: 40rem;
  margin: 2.5rem auto;
  padding: 0 1rem;
}
header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1.25rem;
}
.row {
  display: flex;
  gap: 0.5rem;
  margin: 0 0 1.25rem;
}
.row input {
  flex: 1;
}
.list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
}
.list-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: var(--bn-surface);
  border: 1px solid var(--bn-border);
  border-radius: var(--bn-radius-lg);
  padding: 0.75rem 1rem;
  box-shadow: var(--bn-shadow-1);
  transition: box-shadow 0.15s ease;
}
.list-item:hover {
  box-shadow: var(--bn-shadow-2);
}
.book-title {
  font-weight: 600;
}
.empty {
  padding: 2rem;
  text-align: center;
  border: 1px dashed var(--bn-border-strong);
  border-radius: var(--bn-radius-xl);
}
</style>
