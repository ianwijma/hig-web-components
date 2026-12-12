import type { Preview } from '@storybook/web-components-vite';

// Follow the OS color scheme so light-dark() resolves in every story.
document.documentElement.style.colorScheme = 'light dark';

const preview: Preview = {
  parameters: {
    a11y: {
      // axe violations fail the story instead of only warning.
      test: 'error',
    },
  },
};

export default preview;
