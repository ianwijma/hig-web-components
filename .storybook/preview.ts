import { setCustomElementsManifest, type Preview } from '@storybook/web-components-vite';
import { generateTokenStylesheet } from '../packages/core/src/tokens/generate';
import { applyGlobals, globalTypes, initialGlobals } from './globals';

// Page-level tokens (same CSS as dist/tokens.css), so story wrappers outside shadow roots can use them.
// Then read the colour scheme from the G3 channel: the OS by default, or the toolbar choice.
const style = document.createElement('style');
style.textContent = `${generateTokenStylesheet()}\n:root { color-scheme: var(--glass-color-scheme, light dark); }`;
document.head.append(style);

// Phone width only. Wide screens (and the visual tests) are not touched.
const phoneStyle = document.createElement('style');
phoneStyle.textContent = `
@media (max-width: 600px) {
  /* Docs pages: the wide args table and a wide story scroll inside their own box, not the whole page. */
  .sbdocs.sbdocs-wrapper { padding: 24px 16px; }
  .sbdocs .docblock-argstable { display: block; max-inline-size: 100%; overflow-x: auto; }
  .sbdocs .docs-story { overflow-x: auto; }
  .sbdocs :is(p, li) code { overflow-wrap: anywhere; white-space: normal; }
  body.sb-show-main.sb-main-padded { padding: 8px; }
}`;
document.head.append(phoneStyle);

// Stories lay their cells out with inline styles made for a wide screen. On a phone the cells
// stack: a grid becomes one column, a flex row wraps, and a fixed width is at most the screen.
// The Sizes grid of the story template has its own phone layout (stories/template.ts).
//
// These rules match on the style attribute, so they are in the document only while the window is
// phone width. Inside a media query that does not match they still changed how Chromium draws the
// text of an open popover (the popover snapshots of the visual suite caught it).
const stackStyle = document.createElement('style');
stackStyle.textContent = `
:is(#storybook-root, .docs-story) [style*="grid-template-columns"] { grid-template-columns: minmax(0, 1fr) !important; justify-items: start; }
:is(#storybook-root, .docs-story) [style*="display: flex"]:not([style*="flex-direction: column"]) { flex-wrap: wrap; }
:is(#storybook-root, .docs-story) [style*="inline-size"] { max-inline-size: 100%; min-inline-size: 0 !important; box-sizing: border-box; }`;
const phone = matchMedia('(max-width: 600px)');
const syncStack = () => (phone.matches ? document.head.append(stackStyle) : stackStyle.remove());
phone.addEventListener('change', syncStack);
syncStack();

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
