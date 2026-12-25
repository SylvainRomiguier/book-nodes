/**
 * Lets plain tsserver (editors, diagnostics) resolve SFC imports.
 * The project's authoritative typecheck (`pnpm typecheck`) runs vue-tsc,
 * which resolves SFCs natively; this shim is a fallback for non-vue tooling.
 */
declare module "*.vue" {
  import type { DefineComponent } from "vue";
  const component: DefineComponent<
    Record<string, unknown>,
    Record<string, unknown>,
    unknown
  >;
  export default component;
}
