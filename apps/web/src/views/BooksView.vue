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
      <button type="submit">Create</button>
    </form>
    <ul class="list">
      <li v-for="book in books" :key="book.id">
        <RouterLink :to="`/books/${book.id}/manuscript`">{{ book.title }}</RouterLink>
        <button type="button" @click="remove(book)">Delete</button>
      </li>
    </ul>
    <p v-if="books.length === 0" class="muted">No books yet.</p>
  </main>
</template>

<style scoped>
.page {
  max-width: 40rem;
  margin: 2rem auto;
  padding: 0 1rem;
}
header {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
}
.row {
  display: flex;
  gap: 0.5rem;
  margin: 1rem 0;
}
.row input {
  flex: 1;
}
.list {
  list-style: none;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.list li {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border: 1px solid #444;
  border-radius: 6px;
  padding: 0.5rem 0.75rem;
}
.error {
  color: #c0392b;
}
.muted {
  color: #888;
}
.link {
  background: none;
  border: none;
  color: inherit;
  text-decoration: underline;
  cursor: pointer;
}
</style>
