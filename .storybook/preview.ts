import { setCustomElementsManifest, type Preview } from '@storybook/web-components-vite';
import manifest from './generated/custom-elements.json';
import { applyGlobals, globalTypes, initialGlobals } from './globals';

// Read the colour scheme from the G3 channel: the OS by default, or the toolbar choice.
const style = document.createElement('style');
style.textContent = ':root { color-scheme: var(--glass-color-scheme, light dark); }';
document.head.append(style);

setCustomElementsManifest(manifest);

const preview: Preview = {
  globalTypes,
  initialGlobals,
  decorators: [applyGlobals],
  parameters: {
    a11y: {
      // axe violations fail the story instead of only warning.
      test: 'error',
    },
  },
};

export default preview;
