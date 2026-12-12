import type { StorybookConfig } from '@storybook/web-components-vite';

const config: StorybookConfig = {
  framework: '@storybook/web-components-vite',
  stories: ['../packages/core/src/**/*.stories.ts'],
  addons: ['@storybook/addon-a11y'],
};

export default config;
