import { createRouter, createWebHistory } from "vue-router";
import LoginView from "../views/LoginView.vue";
import JoinView from "../views/JoinView.vue";
import BooksView from "../views/BooksView.vue";
import BookLayout from "../views/BookLayout.vue";
import ScaffoldView from "../views/ScaffoldView.vue";
import ManuscriptView from "../views/ManuscriptView.vue";
import { useAuthStore } from "../stores/auth";

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/login", component: LoginView },
    { path: "/join", component: JoinView },
    { path: "/books", component: BooksView, meta: { auth: true } },
    {
      path: "/books/:bookId",
      component: BookLayout,
      meta: { auth: true },
      children: [
        { path: "", redirect: (to) => `/books/${to.params.bookId}/manuscript` },
        { path: "scaffold", component: ScaffoldView },
        { path: "manuscript", component: ManuscriptView },
      ],
    },
    { path: "/", redirect: () => (useAuthStore().isAuthenticated ? "/books" : "/login") },
  ],
});

router.beforeEach((to) => {
  const auth = useAuthStore();
  if (to.meta.auth === true && !auth.isAuthenticated) {
    return { path: "/login", query: { redirect: to.fullPath } };
  }
  return true;
});
