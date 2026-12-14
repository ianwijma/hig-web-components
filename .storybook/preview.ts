import { setCustomElementsManifest, type Preview } from '@storybook/web-components-vite';
import { generateTokenStylesheet } from '../packages/core/src/tokens/generate';
import { applyGlobals, globalTypes, initialGlobals } from './globals';

// Page-level tokens (same CSS as dist/tokens.css), so story wrappers outside shadow roots can use them.
// Then read the colour scheme from the G3 channel: the OS by default, or the toolbar choice.
const style = document.createElement('style');
style.textContent = `${generateTokenStylesheet()}\n:root { color-scheme: var(--glass-color-scheme, light dark); }`;
document.head.append(style);

// main.ts generates the manifest (gitignored). A glob import keeps typecheck working before it exists.
const manifests = import.meta.glob<unknown>('./generated/custom-elements.json', { eager: true, import: 'default' });
setCustomElementsManifest(manifests['./generated/custom-elements.json']);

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
