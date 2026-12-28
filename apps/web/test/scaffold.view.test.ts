import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import ScaffoldView from "../src/views/ScaffoldView.vue";
import { useScaffoldStore } from "../src/stores/scaffold";
import type { MethodDefinitionDto, ScaffoldSessionDto } from "@book-nodes/shared";

const method: MethodDefinitionDto = {
  id: "snowflake",
  slug: "snowflake",
  name: "Snowflake Method",
  description: "d",
  steps: [
    {
      key: "logline",
      title: "Logline",
      guidance: "One sentence.",
      example: "A keeper must relight the beacon.",
      input: { type: "text", required: true },
      produces: "logline",
    },
    {
      key: "scene-list",
      title: "Scene List",
      guidance: "One line per scene.",
      example: "Keeper finds the beacon dark.",
      input: { type: "list", required: true },
      produces: "scene",
    },
  ],
};

const session: ScaffoldSessionDto = {
  id: "s1",
  bookId: "b1",
  userId: "u1",
  methodId: "snowflake",
  currentStepKey: "logline",
  answers: [],
  status: "in-progress",
};

async function mountWizard() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/methods")) {
        return new Response(JSON.stringify({ methods: [method] }), { status: 200 });
      }
      if (init?.method === "POST") {
        return new Response(JSON.stringify({ session }), { status: 200 });
      }
      return new Response(JSON.stringify({ session, answers: [], artifacts: [] }), { status: 200 });
    }),
  );
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: "/books/:bookId/scaffold", component: ScaffoldView }],
  });
  await router.push("/books/b1/scaffold");
  const wrapper = mount(ScaffoldView, { global: { plugins: [router] } });
  await flushPromises();
  const scaffold = useScaffoldStore();
  scaffold.method = method;
  scaffold.session = session;
  await flushPromises();
  return { wrapper, scaffold };
}

beforeEach(() => {
  setActivePinia(createPinia());
  vi.unstubAllGlobals();
});

describe("ScaffoldView", () => {
  it("renders the example block and Suggest button on a prompt-less step", async () => {
    const { wrapper } = await mountWizard();
    expect(wrapper.text()).toContain("Example");
    expect(wrapper.text()).toContain("A keeper must relight the beacon.");
    expect(wrapper.findAll("button").some((b) => b.text() === "Suggest with AI")).toBe(true);
  });

  it("splices a suggestion at the caret instead of replacing the input", async () => {
    const { wrapper, scaffold } = await mountWizard();
    scaffold.lastSuggestion = "brave";
    const input = wrapper.find("input");
    await input.setValue("a  hero");
    const el = input.element as HTMLInputElement;
    el.focus();
    el.setSelectionRange(2, 2);
    await wrapper.findAll("button").find((b) => b.text() === "Insert suggestion")!.trigger("click");
    expect((wrapper.find("input").element as HTMLInputElement).value).toBe("a brave hero");
  });

  it("submits a list step as a trimmed array, dropping blank lines", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/methods")) {
        return new Response(JSON.stringify({ methods: [method] }), { status: 200 });
      }
      if (init?.method === "POST" && url.includes("/answer")) {
        return new Response(JSON.stringify({ session: { ...session, currentStepKey: "scene-list" } }), { status: 200 });
      }
      if (init?.method === "POST") {
        return new Response(JSON.stringify({ session }), { status: 200 });
      }
      return new Response(JSON.stringify({ session, answers: [], artifacts: [] }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: "/books/:bookId/scaffold", component: ScaffoldView }],
    });
    await router.push("/books/b1/scaffold");
    const wrapper = mount(ScaffoldView, { global: { plugins: [router] } });
    await flushPromises();
    const scaffold = useScaffoldStore();
    scaffold.method = method;
    scaffold.session = { ...session, currentStepKey: "scene-list" };
    await flushPromises();

    const textarea = wrapper.find("textarea");
    expect(textarea.exists()).toBe(true);
    await textarea.setValue("  scene one  \n\nscene two\n");
    await wrapper.findAll("button").find((b) => b.text().includes("Save & continue"))!.trigger("click");
    await flushPromises();
    const answerCall = fetchMock.mock.calls.find(
      ([url, init]) => String(url).includes("/answer") && (init as RequestInit)?.method === "POST",
    )!;
    expect(JSON.parse((answerCall[1] as RequestInit).body as string)).toEqual({
      stepKey: "scene-list",
      value: ["scene one", "scene two"],
    });
  });
});
