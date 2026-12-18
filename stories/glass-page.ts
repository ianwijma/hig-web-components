// Storybook only. Never import this from `packages/*/src`.
// The backdrop of the popover stories: two flat colour bands, as a `glass-backdrop` (so the WebGL renderer sees the same
// picture the page shows) or as plain CSS. Flat bands show the glass where it matters (the edge between two colours bends
// and blurs) and compress to a few KB in a PNG; a smooth gradient over the whole window is 5 to 10 times larger.
import { define } from '../packages/core/src/define';
import { registerRenderer } from '../packages/core/src/glass/registry';
import { webglRenderer } from '../packages/core/src/glass/renderer-webgl';
import { GlassBackdrop } from '../packages/core/src/components/backdrop/backdrop';

/**
 * Yellow, then indigo from 70% on: one hard edge, through the body of a popover (and not through the tip of its arrow,
 * which sits near the middle of a cell: a WebGL picture of a hard edge right at the tip changes with a fraction of a pixel).
 */
const EDGE = 0.7;
const STOPS: [number, string][] = [
  [0, '#ffd60a'],
  [EDGE, '#ffd60a'],
  [EDGE, '#5e5ce6'],
  [1, '#5e5ce6'],
];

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
