// Constants the generator reads. Kept apart from runtime.ts so the generator (which runs in Bun, with no build
// of core) does not load the runtime and, through it, `@hig-design/core`.

/** Name of the v-model prop. The emit is `update:<name>`. */
export const MODEL_PROP = 'modelValue';
