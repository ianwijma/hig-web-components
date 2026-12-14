import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import type { StorybookConfig } from '@storybook/web-components-vite';
import { babelDecorators } from '../build/babel-decorators';

// Build the custom elements manifest for the docs pages, so dev, build and the docker scripts all see a fresh one.
const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const analyzer = createRequire(import.meta.url).resolve('@custom-elements-manifest/analyzer/cem.js');
execFileSync(process.execPath, [analyzer, 'analyze', '--config', '.storybook/cem.config.mjs'], {
  cwd: repoRoot,
  stdio: 'inherit',
});

const config: StorybookConfig = {
  framework: '@storybook/web-components-vite',
  stories: ['../packages/core/src/**/*.stories.ts', '../stories/**/*.stories.ts'],
  addons: ['@storybook/addon-a11y', '@storybook/addon-docs'],
  // Standard decorators are converted by Babel (D: G2-a).
  viteFinal: async (viteConfig) => ({
    ...viteConfig,
    plugins: [...(viteConfig.plugins ?? []), babelDecorators()],
  }),
};

export default config;
