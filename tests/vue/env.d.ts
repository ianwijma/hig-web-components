// Lets the type check of the .ts files (root tsc) import the fixture components. The .vue files themselves are
// checked by vue-tsc (packages/vue typecheck, tests/vue/tsconfig.json).
declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent;
  export default component;
}
