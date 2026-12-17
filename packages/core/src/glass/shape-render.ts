import type { GlassSurfaceHandle, ResolvedGlassSurfaceParams } from './renderer';
import { createShape, shapeField, shapePath } from './shape';
import type { GlassShape } from './shape';
import { createOutline, outlineStyles, refreshOutlineTokens, updateOutline } from './shape-outline';
import { setShapeSupport } from './shape-support';

/** The clip a node got last, by node: what shape, size and offset it was made for. Keeps a still shape from being set again every frame. */
let appliedClips: WeakMap<Element, string> | undefined;

/**
 * Sets `clip-path` on `node` to the shape's outline (S01). `offset` is how far the node's top-left lies outside the surface box
 * (the svg renderer's lens is larger than the surface by its overscan), so the same path is cut for the node's own box.
 */
function clipTo(node: HTMLElement, shape: GlassShape, width: number, height: number, offset: number): void {
  const quality = shape.quality ?? 'rest';
  const key = `${shape.key}|${width}|${height}|${offset}|${quality}`;
  appliedClips ??= new WeakMap();
  if (appliedClips.get(node) === key && node.style.clipPath) return;
  appliedClips.set(node, key);
  const moved = offset === 0 ? shape : createShape(shape.rects.map((rect) => ({ ...rect, x: rect.x + offset, y: rect.y + offset })), shape.k, quality);
  node.style.setProperty('clip-path', `path(evenodd, '${shapePath(moved, width + 2 * offset, height + 2 * offset, quality)}')`);
}

/**
 * Gives the outline its rules: the sheet is adopted into the surface's shadow root once (the renderers' own styles do not hold
 * them, so a page without a group does not ship them). Without constructable stylesheets a `<style>` goes into the outline.
 */
function styleOutline(layer: HTMLElement, outline: SVGSVGElement): void {
  const root = layer.getRootNode();
  const sheet = outlineStyles.styleSheet;
  if (sheet && root instanceof ShadowRoot) {
    if (!root.adoptedStyleSheets.includes(sheet)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
    return;
  }
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = outlineStyles.cssText;
  outline.prepend(style);
}

/**
 * The shaped and member modes of a surface (S01), shared by the three renderers (they call it through `getShapeSupport()`).
 *
 * - `shape`: layer class `shaped`; `clip-path` on the lens, dim and glow themselves (never on the layer or an ancestor of the
 *   lens: that makes a Backdrop Root and the blur would see nothing); the outline svg draws rim, shadow and contrast border.
 * - `member`: layer class `member`; only the press glow is drawn.
 *
 * `lensOffset` is the distance the lens reaches beyond the layer on every side (the svg renderer's overscan).
 */
function applyShape(surface: GlassSurfaceHandle, params: ResolvedGlassSurfaceParams, lensOffset: number): void {
  const { layer } = surface;
  const { shape, member } = params;
  layer.classList.toggle('shaped', shape !== null);
  layer.classList.toggle('member', member);
  const lens = (surface.state.lens as HTMLElement | undefined) ?? null;
  const dim = layer.querySelector<HTMLElement>(':scope > .dim');
  const glow = layer.querySelector<HTMLElement>(':scope > .glow');
  let outline = layer.querySelector<SVGSVGElement>(':scope > .outline');
  if (!shape) {
    for (const node of [lens, dim, glow]) {
      if (!node?.style.clipPath) continue;
      node.style.removeProperty('clip-path');
      // Back to the node as it was made: no empty `style` attribute.
      if (!node.getAttribute('style')) node.removeAttribute('style');
    }
    outline?.remove();
    return;
  }
  const { width, height } = params;
  if (lens) clipTo(lens, shape, width, height, lensOffset);
  if (dim) clipTo(dim, shape, width, height, 0);
  if (glow) clipTo(glow, shape, width, height, 0);
  if (!outline) {
    layer.append((outline = createOutline()));
    styleOutline(layer, outline);
  }
  updateOutline(outline, shapePath(shape, width, height, shape.quality ?? 'rest'), width, height, params);
}

/**
 * Installs the shape code the renderers call for a `shape` or a `member` (S01). The group element calls it; an app that never
 * uses a group never imports this module, so its bundle holds no shape code. Safe to call more than once.
 */
export function installShapeSupport(): void {
  setShapeSupport({ applyShape, shapeField, refreshTokens: refreshOutlineTokens });
}
