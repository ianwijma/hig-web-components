// Storybook only. Never import this from `packages/*/src`.
// The colourful page of the popover stories as a `glass-backdrop`, so the WebGL renderer sees the same picture the page shows.
import { define } from '../packages/core/src/define';
import { registerRenderer } from '../packages/core/src/glass/registry';
import { webglRenderer } from '../packages/core/src/glass/renderer-webgl';
import { GlassBackdrop } from '../packages/core/src/components/backdrop/backdrop';

/** Yellow, pink and indigo at 135 degrees: the same gradient as the css `BACKDROP` of the stories. */
const GRADIENT = '{"type":"linear","angle":135,"stops":[[0,"#ffd60a"],[0.55,"#ff375f"],[1,"#5e5ce6"]]}';

/** Registers what the page needs. The WebGL renderer registers when a story asks for it, never on import (Q24). */
export function registerGlassPage(): void {
  define(GlassBackdrop);
  registerRenderer(webglRenderer);
}

/** A `glass-backdrop` with the gradient; the caller sets the layout style and appends the cells. */
export function glassPage(): HTMLElement {
  registerGlassPage();
  const page = document.createElement('glass-backdrop');
  page.setAttribute('gradient', GRADIENT);
  return page;
}
