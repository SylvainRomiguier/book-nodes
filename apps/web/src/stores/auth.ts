import { defineStore } from "pinia";
import { api, getToken, setToken } from "../api/client";

/** Auth state: a bearer token in localStorage, nothing more. */
export const useAuthStore = defineStore("auth", {
  state: () => ({ token: getToken() }),
  getters: {
    isAuthenticated: (state): boolean => state.token !== null,
  },
  actions: {
    async login(login: string, password: string): Promise<void> {
      const token = await api.login(login, password);
      this.token = token;
      setToken(token);
    },
    async acceptInvite(rawToken: string, password: string): Promise<void> {
      const token = await api.acceptInvite(rawToken, password);
      this.token = token;
      setToken(token);
    },
    logout(): void {
      this.token = null;
      setToken(null);
    },
  },
});
