// CEM analyzer config for Storybook only. The package build has its own in packages/core.
// Paths are relative to the repo root, where main.ts runs the analyzer.
export default {
  globs: ['packages/core/src/**/*.ts', 'stories/story-test/story-test.ts'],
  exclude: ['**/*.stories.ts', 'packages/core/src/icons/tabler.generated.ts'],
  outdir: '.storybook/generated',
  // Do not add a `customElements` entry to the root package.json.
  packagejson: false,
};
