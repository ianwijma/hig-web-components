// Storybook only. Never import this from `packages/*/src`.
// The backdrop of the popover stories: two flat colour bands, as a `glass-backdrop` (so the WebGL renderer sees the same
// picture the page shows) or as plain CSS. Flat bands show the glass where it matters (the edge between two colours bends
// and blurs) and compress to a few KB in a PNG; a smooth gradient over the whole window is 5 to 10 times larger.
import { define } from '../packages/core/src/define';
import { registerRenderer } from '../packages/core/src/glass/registry';
import { webglRenderer } from '../packages/core/src/glass/renderer-webgl';
import { GlassBackdrop } from '../packages/core/src/components/backdrop/backdrop';

/** Yellow and indigo, left to right: one hard edge, under the middle of a cell, where the popover and its arrow are. */
const BANDS = ['#ffd60a', '#5e5ce6'] as const;

/** The bands as gradient stops with hard edges. */
const STOPS: [number, string][] = BANDS.flatMap((colour, index): [number, string][] => [
  [index / BANDS.length, colour],
  [(index + 1) / BANDS.length, colour],
]);

/** The `gradient` attribute of the `glass-backdrop`. */
const GRADIENT = JSON.stringify({ type: 'linear', angle: 90, stops: STOPS });

/** The same bands as a CSS background, for the stories whose page is not a `glass-backdrop`. */
export const BAND_BACKGROUND = `background: linear-gradient(90deg, ${STOPS.map(([offset, colour]) => `${colour} ${(offset * 100).toFixed(2)}%`).join(', ')});`;

/** Registers what the page needs. The WebGL renderer registers when a story asks for it, never on import (Q24). */
export function registerGlassPage(): void {
  define(GlassBackdrop);
  registerRenderer(webglRenderer);
}

/** A `glass-backdrop` with the bands; the caller sets the layout style and appends what goes over it. */
export function glassPage(): HTMLElement {
  registerGlassPage();
  const page = document.createElement('glass-backdrop');
  page.setAttribute('gradient', GRADIENT);
  return page;
}
