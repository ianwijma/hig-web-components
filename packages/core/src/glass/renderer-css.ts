import { css } from 'lit';
import { GLASS_LENS_OVERSCAN } from '../tokens/material';
import { resolveSurfaceParams } from './renderer';
import { surfacePath } from './surface-tail';
import type { GlassRenderer, GlassSurfaceHandle, GlassSurfaceParams, ResolvedGlassSurfaceParams } from './renderer';
import { devWarn } from '../config/dev';
import { getShapeSupport } from './shape-support';

const TINT_PROPERTY = '--_glass-tint';
const BLUR_PROPERTY = '--_glass-blur';
const DIM_PROPERTY = '--_glass-dim';
const BRIGHTNESS_PROPERTY = '--_glass-brightness';
const PRESS_X_PROPERTY = '--_glass-press-x';
const PRESS_Y_PROPERTY = '--_glass-press-y';
const REFRACT_DEPTH_PROPERTY = '--_glass-refract-depth';
const REFRACT_SHIFT_PROPERTY = '--_glass-refract-shift';
/** The outline of a surface with a tail as a `clip-path` value; the shadow's cut-out (the same outline inside a big box, even-odd); the shadow's shape (a pixel smaller). */
const TAIL_CLIP_PROPERTY = '--_glass-tail-clip';
const TAIL_CUT_PROPERTY = '--_glass-tail-cut';
const TAIL_INNER_PROPERTY = '--_glass-tail-inner';
/** The outline for the lens of the svg renderer, which is larger than the box by the overscan on every side. */
const TAIL_LENS_PROPERTY = '--_glass-tail-lens';
const TAIL_PROPERTIES = [TAIL_CLIP_PROPERTY, TAIL_CUT_PROPERTY, TAIL_INNER_PROPERTY, TAIL_LENS_PROPERTY];
const PROPERTIES = [
  ...TAIL_PROPERTIES,
  TAIL_CUT_PROPERTY,
  TAIL_INNER_PROPERTY,
  TINT_PROPERTY,
  BLUR_PROPERTY,
  DIM_PROPERTY,
  BRIGHTNESS_PROPERTY,
  PRESS_X_PROPERTY,
  PRESS_Y_PROPERTY,
  REFRACT_DEPTH_PROPERTY,
  REFRACT_SHIFT_PROPERTY,
];
const CLASSES = ['glass', 'reduced-transparency', 'more-contrast', 'pressed', 'shaped', 'member', 'tailed'];
const SVG_NS = 'http://www.w3.org/2000/svg';
/** How far the shadow of a tailed surface reaches past the box, in px: the cut-out is this much bigger than the box on every side. */
const TAIL_SHADOW_REACH = 400;

/** Counter for the gradient id of every tailed rim. */
let nextTailId = 0;

/** What the css renderer keeps for the tail of a surface in `surface.state`. Nothing exists until the first tail. */
interface TailState {
  /** What the nodes were built for. `''` is no tail. */
  tailKey?: string;
  tailNodes?: { shadows: HTMLElement[]; rim: SVGSVGElement; paths: SVGPathElement[]; gradient: SVGLinearGradientElement };
}

function removeTail(surface: GlassSurfaceHandle): void {
  const state = surface.state as TailState;
  state.tailNodes?.shadows.forEach((node) => node.remove());
  state.tailNodes?.rim.remove();
  state.tailNodes = undefined;
  surface.layer.classList.remove('tailed');
  for (const name of TAIL_PROPERTIES) surface.layer.style.removeProperty(name);
}

/** One drop shadow of the surface shadow: offset, blur and colour. The spread is dropped (a drop shadow has none). */
interface ShadowLayer {
  x: string;
  y: string;
  /** A drop shadow blur is a sigma: half of a box shadow blur. */
  sigma: string;
  color: string;
}

/** Splits at the top level only: spaces or commas inside `rgb( )` or `var( )` do not count. */
function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (char === '(') depth++;
    else if (char === ')') depth--;
    else if (depth === 0 && (separator === ' ' ? /\s/.test(char) : char === separator)) {
      if (i > start) parts.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  if (start < text.length) parts.push(text.slice(start).trim());
  return parts.filter(Boolean);
}

/** The layers of the shadow token `--glass-material-shadow` of the surface (the popover sets its own), read as drop shadows. */
function readShadowLayers(layer: HTMLElement): ShadowLayer[] {
  const text = getComputedStyle(layer).getPropertyValue('--glass-material-shadow').trim();
  if (!text || text === 'none') return [];
  const layers: ShadowLayer[] = [];
  for (const entry of splitTopLevel(text, ',')) {
    const lengths: string[] = [];
    const rest: string[] = [];
    for (const token of splitTopLevel(entry, ' ')) {
      if (token === 'inset') continue;
      if (/^-?[\d.]+(px)?$/.test(token)) lengths.push(token);
      else rest.push(token);
    }
    if (lengths.length < 2) continue;
    const blur = Number.parseFloat(lengths[2] ?? '0') || 0;
    const px = (value: string): string => `${Number.parseFloat(value) || 0}px`;
    layers.push({ x: px(lengths[0]!), y: px(lengths[1]!), sigma: `${blur / 2}px`, color: rest.join(' ') || 'rgb(0 0 0 / 0.2)' });
  }
  return layers;
}

/** Makes the shadow nodes match `layers`: one node per layer, each a shape with a drop shadow, cut away inside the outline so the shadow never shows through the glass. */
function syncShadows(surface: GlassSurfaceHandle, nodes: NonNullable<TailState['tailNodes']>, layers: ShadowLayer[]): void {
  while (nodes.shadows.length > layers.length) nodes.shadows.pop()!.remove();
  while (nodes.shadows.length < layers.length) {
    const shadow = document.createElement('div');
    shadow.className = 'tail-shadow';
    shadow.append(Object.assign(document.createElement('div'), { className: 'tail-shadow-shape' }));
    nodes.shadows.push(shadow);
    surface.layer.prepend(shadow);
  }
  layers.forEach((entry, index) => nodes.shadows[index]!.style.setProperty('filter', `drop-shadow(${entry.x} ${entry.y} ${entry.sigma} ${entry.color})`));
}

function createTail(surface: GlassSurfaceHandle): NonNullable<TailState['tailNodes']> {
  const shadows: HTMLElement[] = [];
  const rim = document.createElementNS(SVG_NS, 'svg');
  rim.setAttribute('class', 'tail-rim');
  rim.setAttribute('aria-hidden', 'true');
  const id = `glass-tail-rim-${nextTailId++}`;
  const gradient = document.createElementNS(SVG_NS, 'linearGradient');
  gradient.id = id;
  gradient.setAttribute('gradientUnits', 'userSpaceOnUse');
  // The specular edge of the css rim: bright at the two corners it faces, nothing in between.
  for (const [offset, opacity] of [['0', '1'], ['0.32', '0'], ['0.62', '0'], ['1', '0.8']] as const) {
    const stop = document.createElementNS(SVG_NS, 'stop');
    stop.setAttribute('offset', offset);
    stop.setAttribute('class', 'tail-stop');
    stop.setAttribute('stop-opacity', opacity);
    gradient.append(stop);
  }
  const paths = ['tail-faint', 'tail-spec', 'tail-edge'].map((name) => {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('class', name);
    path.setAttribute('fill', 'none');
    return path;
  });
  paths[1]!.setAttribute('stroke', `url(#${id})`);
  rim.append(gradient, ...paths);
  (surface.state.rim as HTMLElement | undefined)?.after(rim);
  if (!rim.isConnected) surface.layer.append(rim);
  return { shadows, rim, paths, gradient };
}

/**
 * Draws the tail of the surface (`params.tail`), or takes it away. Shared by the three renderers, because the css look is
 * their floor. A surface that never had a tail does nothing here (no node, no property, no class).
 *
 * The lens, dim and glow are clipped to the outline with `clip-path` (set where they are, never on an ancestor of the lens:
 * a `clip-path` on an ancestor isolates `backdrop-filter`). The rectangular rim and box shadow cannot follow the tail, so
 * they are replaced: an SVG overlay strokes the outline, and two blurred copies of the outline, cut away inside it, make the shadow.
 */
export function applyTail(surface: GlassSurfaceHandle, params: ResolvedGlassSurfaceParams): void {
  const state = surface.state as TailState;
  const { tail } = params;
  // The shadow token is part of the key: a popover has its own, and it changes with the platform.
  const shadow = tail ? readShadowLayers(surface.layer) : [];
  const key = tail ? [tail.side, Math.round(tail.offset), tail.width, tail.height, params.width, params.height, params.radius, JSON.stringify(shadow)].join('|') : '';
  if ((state.tailKey ?? '') === key) return;
  state.tailKey = key;
  if (!tail) {
    removeTail(surface);
    return;
  }
  const { layer } = surface;
  const nodes = (state.tailNodes ??= createTail(surface));
  syncShadows(surface, nodes, shadow);
  const { width, height, radius } = params;
  const placed = { ...tail, offset: Math.round(tail.offset) };
  const outline = surfacePath(width, height, radius, placed);
  // One pixel smaller on every side: the shape that casts the shadow must lie inside the cut-out, or its anti-aliased edge would leave a dark hairline.
  const inner = surfacePath(width - 2, height - 2, Math.max(0, radius - 1), { ...placed, offset: placed.offset - 1, height: Math.max(0, placed.height - 1) });
  const reach = TAIL_SHADOW_REACH;
  layer.style.setProperty(TAIL_CLIP_PROPERTY, `path("${outline}")`);
  layer.style.setProperty(TAIL_INNER_PROPERTY, `path("${inner}")`);
  layer.style.setProperty(TAIL_LENS_PROPERTY, `path("${surfacePath(width, height, radius, placed, GLASS_LENS_OVERSCAN)}")`);
  layer.style.setProperty(
    TAIL_CUT_PROPERTY,
    `path(evenodd, "M${-reach},${-reach}H${width + reach}V${height + reach}H${-reach}Z${outline}")`,
  );
  nodes.gradient.setAttribute('x2', String(width));
  nodes.gradient.setAttribute('y2', String(height));
  for (const path of nodes.paths) path.setAttribute('d', outline);
  layer.classList.add('tailed');
}

/**
 * The token for the tint, blur and dim of a level in the current modes (D: G8b-a..d, Q7).
 * Both modes: the Reduce Transparency blur and the 0.97 tint. The level names only pick token names;
 * every value lives in `tokens/material.ts`.
 */
function modeTokens(params: ResolvedGlassSurfaceParams): { blur: string; tint: string; dim: string } {
  const { level, reducedTransparency, moreContrast } = params;
  let tint = `--glass-material-${level}-tint`;
  if (reducedTransparency && moreContrast) tint = `--glass-material-${level}-tint-reduced-contrast`;
  else if (reducedTransparency) tint = `--glass-material-${level}-tint-reduced`;
  else if (moreContrast) tint = `--glass-material-${level}-tint-contrast`;
  return {
    blur: reducedTransparency ? `--glass-material-${level}-blur-reduced` : `--glass-material-${level}-blur`,
    tint,
    // Reduce Transparency and Increase Contrast have no dim (the confirmed mock-up).
    dim: reducedTransparency || moreContrast ? '' : `--glass-material-${level}-dim`,
  };
}

/**
 * The refraction of the layer's level in px, read from the level tokens the css renderer put on the layer
 * (D: G24a-b). The svg and webgl renderers bend the backdrop by this much; a value that is missing reads as 0.
 */
export function readRefraction(layer: HTMLElement): { depth: number; shift: number } {
  const style = getComputedStyle(layer);
  const read = (name: string): number => {
    const value = Number.parseFloat(style.getPropertyValue(name));
    return Number.isNaN(value) ? 0 : value;
  };
  return { depth: read(REFRACT_DEPTH_PROPERTY), shift: read(REFRACT_SHIFT_PROPERTY) };
}

/**
 * The dim and the press glow, the two layers every renderer draws above its backdrop pixels and below the content
 * (D: G8b-d, Q30). The svg and webgl renderers append these same nodes, so a level and a press look the same in all three.
 * Their rules live in `cssRenderer.styles`, and `cssRenderer.update` sets the properties they read on the layer.
 */
export function createDimAndGlow(): [dim: HTMLElement, glow: HTMLElement] {
  const dim = document.createElement('div');
  dim.className = 'dim';
  const glow = document.createElement('div');
  glow.className = 'glow';
  return [dim, glow];
}

/** True once the missing shape support was warned about. */
let warnedNoSupport = false;

/**
 * Hands the shaped and member modes of a surface (S01) to the installed shape support, shared by the three renderers. Does nothing,
 * and costs two class reads, for a surface that has no `shape`, is no `member` and was neither before. Without support
 * (`installShapeSupport()` was never called) the surface stays plain and a dev warning says so once.
 */
function applyShape(surface: GlassSurfaceHandle, params: ResolvedGlassSurfaceParams, lensOffset: number): void {
  const { layer } = surface;
  if (!params.shape && !params.member && !layer.classList.contains('shaped') && !layer.classList.contains('member')) return;
  const support = getShapeSupport();
  if (support) support.applyShape(surface, params, lensOffset);
  else if (!warnedNoSupport) {
    warnedNoSupport = true;
    devWarn('A glass surface got a shape or is a group member, but no shape support is installed. Drawing it plain.');
  }
}

/**
 * Sets the custom properties and classes of the css look on the layer. The css renderer's `update`, and the first step of the
 * svg and webgl renderers' own. `lensOffset` is for a shaped lens that is larger than the surface (see `applyShape`).
 */
export function updateCssLayer(surface: GlassSurfaceHandle, input: GlassSurfaceParams, lensOffset = 0): void {
  const { layer } = surface;
  const params = resolveSurfaceParams(input);
  const tokens = modeTokens(params);
  layer.style.setProperty(BLUR_PROPERTY, `var(${tokens.blur})`);
  layer.style.setProperty(REFRACT_DEPTH_PROPERTY, `var(--glass-material-${params.level}-refract-depth)`);
  layer.style.setProperty(REFRACT_SHIFT_PROPERTY, `var(--glass-material-${params.level}-refract-shift)`);
  if (tokens.dim) layer.style.setProperty(DIM_PROPERTY, `var(${tokens.dim})`);
  else layer.style.removeProperty(DIM_PROPERTY);
  // A custom tint replaces the level tint. Under Reduce Transparency or Increase Contrast it is drawn over the mode tint, so the surface stays near-solid.
  const base = `var(${tokens.tint})`;
  if (params.tint === null) layer.style.setProperty(TINT_PROPERTY, base);
  else if (params.reducedTransparency || params.moreContrast) {
    layer.style.setProperty(TINT_PROPERTY, `linear-gradient(${params.tint}, ${params.tint}), ${base}`);
  } else layer.style.setProperty(TINT_PROPERTY, params.tint);
  // A number cannot sit in `light-dark()`, so the light or the dark brightness token is picked here.
  layer.style.setProperty(BRIGHTNESS_PROPERTY, `var(--glass-material-brightness-${params.dark ? 'dark' : 'light'})`);
  if (params.press) {
    layer.style.setProperty(PRESS_X_PROPERTY, `${params.press.x}px`);
    layer.style.setProperty(PRESS_Y_PROPERTY, `${params.press.y}px`);
  }
  layer.classList.toggle('pressed', params.press !== null);
  layer.classList.toggle('reduced-transparency', params.reducedTransparency);
  layer.classList.toggle('more-contrast', params.moreContrast);
  applyShape(surface, params, lensOffset);
  applyTail(surface, params);
}

/**
 * The built-in CSS renderer and the floor of the ladder: `backdrop-filter` blur and saturate,
 * a tint, an optional dim, a specular rim, a press glow and a soft shadow. No refraction.
 * The five levels and the Reduce Transparency and Increase Contrast modes only change custom
 * properties and classes on the layer, so nothing is rebuilt.
 */
export const cssRenderer: GlassRenderer = {
  name: 'css',
  styles: css`
    .glass {
      box-shadow: var(--glass-material-shadow);
    }
    .glass .lens,
    .glass .dim,
    .glass .glow,
    .glass .rim {
      position: absolute;
      inset: 0;
      border-radius: inherit;
    }
    .glass .lens {
      background: var(--_glass-tint);
      backdrop-filter: blur(var(--_glass-blur)) saturate(var(--glass-material-saturate))
        brightness(var(--_glass-brightness, 1));
    }
    .glass .dim {
      background: var(--_glass-dim, transparent);
    }
    .glass .glow {
      background: radial-gradient(
        circle farthest-corner at var(--_glass-press-x, 50%) var(--_glass-press-y, 50%),
        color-mix(in srgb, var(--glass-material-rim) 70%, transparent) 0%,
        transparent 70%
      );
      /* Driven by the surface's motion controller (press), so motion, motion-press and Reduce Motion apply. */
      opacity: var(--glass-press-glow, 0);
    }
    .glass .rim {
      box-shadow:
        inset 0 0 0 var(--glass-width-separator) var(--glass-material-rim-faint),
        inset var(--glass-material-rim-width) var(--glass-material-rim-width) var(--glass-width-separator)
          calc(var(--glass-width-separator) * -1) var(--glass-material-rim),
        inset calc(var(--glass-material-rim-width) * -1) calc(var(--glass-material-rim-width) * -1)
          var(--glass-width-separator) calc(var(--glass-width-separator) * -1)
          color-mix(in srgb, var(--glass-material-rim) 70%, transparent),
        var(--glass-material-rim-glow),
        inset 0 0 0 var(--glass-width-separator) var(--glass-material-edge);
    }
    /* A shaped surface (a merged group shape): the clip-path on lens, dim and glow is the outline, so no corner radius. The outline svg draws the rim and shadow. */
    .glass.shaped {
      box-shadow: none;
    }
    .glass.shaped .lens,
    .glass.shaped .dim,
    .glass.shaped .glow {
      border-radius: 0;
    }
    .glass.shaped .rim {
      display: none;
    }
    /* A member of a group draws its press glow only: the group's shape draws the glass. */
    .glass.member {
      box-shadow: none;
    }
    .glass.member .lens,
    .glass.member .dim,
    .glass.member .rim {
      display: none;
    }
    .glass .rim::before {
      content: '';
      position: absolute;
      inset: 0;
      border-radius: inherit;
      padding: var(--glass-material-rim-width);
      background: linear-gradient(
        135deg,
        var(--glass-material-rim) 0%,
        transparent 32%,
        transparent 62%,
        color-mix(in srgb, var(--glass-material-rim) 80%, transparent) 100%
      );
      mask:
        linear-gradient(black 0 0) content-box exclude,
        linear-gradient(black 0 0);
    }
    .glass.more-contrast {
      box-shadow: none;
    }
    /* A real border, not a box-shadow: forced colours removes shadows but keeps borders. The rim is absolute and border-box, so the border takes no layout space. */
    .glass.more-contrast .rim {
      box-shadow: none;
      box-sizing: border-box;
      border: var(--glass-material-contrast-border-width) solid var(--glass-material-contrast-border);
    }
    @media (forced-colors: active) {
      .glass.more-contrast .rim {
        border-color: CanvasText;
      }
    }
    .glass.more-contrast .rim::before {
      display: none;
    }
    /* A surface with a tail (the arrow of a popover). The clip is on each drawn layer, never on an ancestor of the lens: an ancestor clip-path isolates backdrop-filter. */
    .glass.tailed {
      box-shadow: none;
    }
    .glass.tailed .lens,
    .glass.tailed .dim,
    .glass.tailed .glow {
      clip-path: var(--_glass-tail-clip);
    }
    .glass.tailed .rim,
    .glass.tailed.more-contrast .rim {
      box-shadow: none;
      border: none;
    }
    .glass.tailed .rim::before {
      display: none;
    }
    /* The shadow: the outline, blurred and offset, with the inside cut away (it is cut after the filter, so the glass shows no shadow). */
    .glass .tail-shadow {
      position: absolute;
      inset: 0;
      clip-path: var(--_glass-tail-cut);
    }
    .glass .tail-shadow-shape {
      position: absolute;
      /* glass-allow-value: one pixel smaller than the cut-out on every side, so the shape's anti-aliased edge never shows */
      inset: 1px;
      clip-path: var(--_glass-tail-inner);
      /* glass-allow-value: an opaque shape; the drop shadow takes its colour from the shadow tokens */
      background: black;
    }
    /* The layers of \`--glass-material-shadow\` are drop shadows, one node each: the filter is set from the token in \`syncShadows\`. */
    .glass.more-contrast .tail-shadow {
      display: none;
    }
    /* The rim of the tail: the faint ring, the specular edge and the outer edge, stroked along the outline and clipped to the inside (so half of each stroke shows). */
    .glass .tail-rim {
      position: absolute;
      inset: 0;
      inline-size: 100%;
      block-size: 100%;
      overflow: visible;
      clip-path: var(--_glass-tail-clip);
    }
    .glass .tail-faint {
      stroke: var(--glass-material-rim-faint);
      stroke-width: calc(var(--glass-width-separator) * 2);
    }
    .glass .tail-spec {
      stroke-width: calc(var(--glass-material-rim-width) * 2);
    }
    .glass .tail-stop {
      stop-color: var(--glass-material-rim);
    }
    .glass .tail-edge {
      stroke: var(--glass-material-edge);
      stroke-width: calc(var(--glass-width-separator) * 2);
    }
    .glass.more-contrast .tail-faint,
    .glass.more-contrast .tail-spec {
      display: none;
    }
    .glass.more-contrast .tail-edge {
      stroke: var(--glass-material-contrast-border);
      stroke-width: calc(var(--glass-material-contrast-border-width) * 2);
    }
    @media (forced-colors: active) {
      .glass.more-contrast .tail-edge {
        stroke: CanvasText;
      }
    }
  `,

  probe: () => CSS.supports('backdrop-filter', 'blur(1px)'),

  attach(surface: GlassSurfaceHandle): void {
    const lens = document.createElement('div');
    lens.className = 'lens';
    const [dim, glow] = createDimAndGlow();
    const rim = document.createElement('div');
    rim.className = 'rim';
    surface.layer.classList.add('glass');
    surface.layer.append(lens, dim, glow, rim);
    surface.state.lens = lens;
    surface.state.rim = rim;
    // The layer was emptied (the webgl renderer does that when it leaves GL), so the tail nodes are gone.
    (surface.state as TailState).tailKey = undefined;
    (surface.state as TailState).tailNodes = undefined;
  },

  update(surface, _rect, input): void {
    updateCssLayer(surface, input);
  },

  detach(surface: GlassSurfaceHandle): void {
    surface.layer.classList.remove(...CLASSES);
    surface.layer.replaceChildren();
    for (const property of PROPERTIES) surface.layer.style.removeProperty(property);
    surface.state = {};
  },
};
