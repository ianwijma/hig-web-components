import type { StorybookConfig } from '@storybook/web-components-vite';
import { babelDecorators } from '../build/babel-decorators';

const config: StorybookConfig = {
  framework: '@storybook/web-components-vite',
  stories: ['../packages/core/src/**/*.stories.ts'],
  addons: ['@storybook/addon-a11y'],
  // Standard decorators are converted by Babel (D: G2-a).
  viteFinal: async (viteConfig) => ({
    ...viteConfig,
    plugins: [...(viteConfig.plugins ?? []), babelDecorators()],
  }),
};

export default config;
