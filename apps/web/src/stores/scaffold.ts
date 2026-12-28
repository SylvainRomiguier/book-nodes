import { defineStore } from "pinia";
import type { MethodDefinitionDto, ScaffoldSessionDto, StepAnswerDto } from "@book-nodes/shared";
import { api } from "../api/client";

/** Guided scaffold state for one book: method, session, answers, last suggestion. */
export const useScaffoldStore = defineStore("scaffold", {
  state: () => ({
    methods: [] as MethodDefinitionDto[],
    method: null as MethodDefinitionDto | null,
    session: null as ScaffoldSessionDto | null,
    answers: [] as StepAnswerDto[],
    lastSuggestion: null as string | null,
  }),
  getters: {
    answeredKeys: (state): Set<string> => new Set(state.answers.map((answer) => answer.stepKey)),
    currentStep(state): MethodDefinitionDto["steps"][number] | null {
      if (this.method === null) return null;
      if (state.session === null) return this.method.steps[0] ?? null;
      const key = state.session.currentStepKey;
      if (key === null || key === undefined) return this.method.steps[0] ?? null;
      return this.method.steps.find((step) => step.key === key) ?? null;
    },
  },
  actions: {
    async loadMethods(): Promise<void> {
      this.methods = await api.listMethods();
    },
    async start(bookId: string, methodSlug: string): Promise<void> {
      this.lastSuggestion = null;
      await api.startScaffold(bookId, methodSlug);
      this.method = this.methods.find((m) => m.slug === methodSlug) ?? null;
      const state = await api.getScaffoldState(bookId);
      this.session = state.session;
      this.answers = state.answers;
    },
    async answer(bookId: string, stepKey: string, value: unknown): Promise<void> {
      this.session = await api.answerStep(bookId, stepKey, value);
      const state = await api.getScaffoldState(bookId);
      this.answers = state.answers;
      // The candidate belonged to the step just answered; the next step
      // must not inherit it.
      this.lastSuggestion = null;
    },
    async suggest(bookId: string, stepKey: string): Promise<string> {
      this.lastSuggestion = await api.suggestStep(bookId, stepKey);
      return this.lastSuggestion;
    },
    async reset(): Promise<void> {
      this.method = null;
      this.session = null;
      this.answers = [];
      this.lastSuggestion = null;
    },
  },
});
