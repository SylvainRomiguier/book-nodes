import { createApp } from "vue";
import { createPinia } from "pinia";
import App from "./App.vue";
import "./styles/calm.css";
import { router } from "./router/index";
import { setUnauthorizedHandler } from "./api/client";

const app = createApp(App);
app.use(createPinia());
app.use(router);
setUnauthorizedHandler(() => {
  void router.push({ path: "/login" });
});
app.mount("#app");
