import { css } from 'lit';
import type { ResolvedGlassSurfaceParams } from './renderer';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Counter for the ids inside one outline: gradients, masks, clips and filters are looked up by id, so every node needs its own. */
let nextOutlineId = 0;

/** One layer of a `box-shadow` token, in px. Colours stay strings: they are handed to CSS as they are (`light-dark()` and `color-mix()` included). */
interface ShadowLayer {
  readonly inset: boolean;
  readonly x: number;
  readonly y: number;
  readonly blur: number;
  readonly color: string;
}

/** What the outline keeps per node (the DOM nodes it updates, and what they show now). */
interface OutlineState {
  /** Every `<path>` that draws the shape outline. */
  readonly paths: readonly SVGPathElement[];
  readonly gradient: SVGLinearGradientElement;
  /** The path of the clip that keeps the shadow outside the shape: the filter region as a box, plus the shape path. */
  readonly outsidePath: SVGPathElement;
  readonly shadowFilter: SVGFilterElement;
  readonly glowFilter: SVGFilterElement;
  readonly shadowPath: SVGPathElement;
  readonly glowPath: SVGPathElement;
  /** `true` once the shadow tokens were read. Not read while Increase Contrast hides them. */
  tokensRead: boolean;
  /** How far the shadow and glow filters reach beyond the surface, in px (from the tokens). */
  reach: number;
  /** What is drawn now, to skip identical updates. */
  geometry: string;
}

/** Outline state per outline node. Created on first use. */
let states: WeakMap<SVGSVGElement, OutlineState> | undefined;

function make<K extends keyof SVGElementTagNameMap>(name: K, attributes: Record<string, string> = {}): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

/** Splits at the top-level `separator` (not inside parentheses), so `light-dark(a, b)` and `rgb(0 0 0 / 0.1)` stay whole. */
function splitTopLevel(value: string, separator: ',' | ' '): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index <= value.length; index++) {
    const char = value[index];
    if (char === '(') depth++;
    else if (char === ')') depth--;
    else if (index === value.length || (depth === 0 && char === separator)) {
      const part = value.slice(start, index).trim();
      if (part) parts.push(part);
      start = index + 1;
    }
  }
  return parts;
}

const LENGTH = /^-?(?:\d+\.?\d*|\.\d+)(?:px)?$/;

/** Reads a `box-shadow` value made of px lengths (the form the material tokens have). A layer in any other form is dropped. */
function parseShadows(value: string): ShadowLayer[] {
  const layers: ShadowLayer[] = [];
  for (const layer of splitTopLevel(value.replace(/\s+/g, ' '), ',')) {
    const tokens = splitTopLevel(layer, ' ');
    const lengths = tokens.filter((token) => LENGTH.test(token)).map(Number.parseFloat);
    const color = tokens.filter((token) => token !== 'inset' && !LENGTH.test(token)).join(' ');
    if (lengths.length < 2 || !color) continue;
    layers.push({ inset: tokens.includes('inset'), x: lengths[0]!, y: lengths[1]!, blur: Math.max(0, lengths[2] ?? 0), color });
  }
  return layers;
}

/** The blurred, offset, coloured copies of the shape alpha, one per shadow layer, merged. A `box-shadow` blur of B is a Gaussian of B / 2. */
function buildShadowFilter(filter: SVGFilterElement, layers: readonly ShadowLayer[]): void {
  const merge = make('feMerge');
  const nodes: SVGElement[] = [];
  layers.forEach((layer, index) => {
    const flood = make('feFlood', { result: `f${index}` });
    flood.style.setProperty('flood-color', layer.color);
    nodes.push(
      make('feGaussianBlur', { in: 'SourceAlpha', stdDeviation: String(layer.blur / 2), result: `b${index}` }),
      make('feOffset', { in: `b${index}`, dx: String(layer.x), dy: String(layer.y), result: `o${index}` }),
      flood,
      make('feComposite', { in: `f${index}`, in2: `o${index}`, operator: 'in', result: `s${index}` }),
    );
    merge.append(make('feMergeNode', { in: `s${index}` }));
  });
  filter.replaceChildren(...nodes, merge);
}

/** Reads the shadow and inner light tokens from the node's computed style. Colours and sizes come from the tokens; nothing is repeated here. */
function readTokens(node: SVGSVGElement, state: OutlineState): void {
  const style = getComputedStyle(node);
  const shadows = parseShadows(style.getPropertyValue('--glass-material-shadow')).filter((layer) => !layer.inset);
  const glow = parseShadows(style.getPropertyValue('--glass-material-rim-glow')).find((layer) => layer.inset);
  if (shadows.length === 0 && !glow) return;
  state.tokensRead = true;
  buildShadowFilter(state.shadowFilter, shadows);
  state.shadowPath.style.display = shadows.length > 0 ? '' : 'none';
  if (glow) {
    state.glowPath.style.stroke = glow.color;
    state.glowPath.setAttribute('stroke-width', String(glow.blur * 2));
    state.glowPath.setAttribute('transform', `translate(${glow.x} ${glow.y})`);
    state.glowFilter.replaceChildren(make('feGaussianBlur', { stdDeviation: String(glow.blur / 2) }));
  }
  state.glowPath.style.display = glow ? '' : 'none';
  const reaches = shadows.map((layer) => Math.max(Math.abs(layer.x), Math.abs(layer.y)) + layer.blur * 1.5);
  if (glow) reaches.push(Math.max(Math.abs(glow.x), Math.abs(glow.y)) + glow.blur * 1.5);
  state.reach = Math.ceil(Math.max(0, ...reaches)) + 2;
  state.geometry = '';
}

/**
 * Creates the outline of a shaped glass surface: one inline `<svg>` that draws the rim, the inner light, the drop shadow and the
 * Increase Contrast border along the path of a merged shape (D: S01). The css, svg and webgl renderers append it to the layer
 * (after the lens, dim and glow) when the surface has a `shape`, and keep it up to date with {@link updateOutline}.
 * It is `aria-hidden` and takes no pointer events.
 */
export function createOutline(): SVGSVGElement {
  const id = `glass-outline-${nextOutlineId++}`;
  const svg = make('svg', { class: 'outline', 'aria-hidden': 'true' });
  const inside = make('clipPath', { id: `${id}-in` });
  const insidePath = make('path', { 'clip-rule': 'evenodd' });
  inside.append(insidePath);
  // Keeps only the outside: a box and the shape path under the even-odd rule. (A `<mask>` did this first, but WebKit drew the
  // masked shadow as a flat lighter rectangle; a clip path with the same two shapes is drawn the same by all three engines.)
  const outside = make('clipPath', { id: `${id}-out` });
  const outsidePath = make('path', { 'clip-rule': 'evenodd' });
  outside.append(outsidePath);
  const filterAttributes = { filterUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' };
  const shadowFilter = make('filter', { id: `${id}-shadow`, ...filterAttributes });
  const glowFilter = make('filter', { id: `${id}-glow`, ...filterAttributes });
  const gradient = make('linearGradient', { id: `${id}-rim`, gradientUnits: 'userSpaceOnUse' });
  // The stops of the `.rim::before` gradient of the css renderer: bright, clear, clear, bright.
  for (const [name, offset] of [['rim-start', '0'], ['rim-clear-start', '0.32'], ['rim-clear-end', '0.62'], ['rim-end', '1']] as const) {
    gradient.append(make('stop', { class: name, offset }));
  }
  const defs = make('defs');
  defs.append(inside, outside, shadowFilter, glowFilter, gradient);

  const shadowPath = make('path', { class: 'shadow-path', 'fill-rule': 'evenodd', filter: `url(#${id}-shadow)` });
  const shadow = make('g', { class: 'shadow', 'clip-path': `url(#${id}-out)` });
  shadow.append(shadowPath);

  const edgePath = make('path', { class: 'edge' });
  const glowPath = make('path', { class: 'glow-path', filter: `url(#${id}-glow)` });
  const faintPath = make('path', { class: 'faint' });
  const rimPath = make('path', { class: 'rim-path', stroke: `url(#${id}-rim)` });
  const contrastPath = make('path', { class: 'contrast' });
  const clipped = make('g', { 'clip-path': `url(#${id}-in)` });
  clipped.append(edgePath, glowPath, faintPath, rimPath, contrastPath);

  svg.append(defs, shadow, clipped);
  (states ??= new WeakMap()).set(svg, {
    paths: [insidePath, shadowPath, edgePath, glowPath, faintPath, rimPath, contrastPath],
    gradient,
    outsidePath,
    shadowFilter,
    glowFilter,
    shadowPath,
    glowPath,
    tokensRead: false,
    reach: 0,
    geometry: '',
  });
  return svg;
}

/**
 * Draws the outline of the path `d` (local px, `width` x `height` is the surface box). Does nothing when `d` and the size are the
 * same as last time. Reads the shadow tokens from the computed style once (not while Increase Contrast hides the shadow).
 */
export function updateOutline(node: SVGSVGElement, d: string, width: number, height: number, params: ResolvedGlassSurfaceParams): void {
  const state = states?.get(node);
  if (!state) return;
  if (!state.tokensRead && !params.moreContrast) readTokens(node, state);
  const geometry = `${width}|${height}|${state.reach}|${d}`;
  if (geometry === state.geometry) return;
  state.geometry = geometry;
  for (const path of state.paths) path.setAttribute('d', d);
  // The CSS `135deg` gradient: its line runs through the centre and is as long as the box projected on that direction.
  const quarter = (width + height) / 4;
  const attributes = { x1: width / 2 - quarter, y1: height / 2 - quarter, x2: width / 2 + quarter, y2: height / 2 + quarter };
  for (const [name, value] of Object.entries(attributes)) state.gradient.setAttribute(name, String(value));
  const { reach } = state;
  const region = { x: -reach, y: -reach, width: width + 2 * reach, height: height + 2 * reach };
  for (const [name, value] of Object.entries(region)) {
    state.shadowFilter.setAttribute(name, String(value));
    state.glowFilter.setAttribute(name, String(value));
  }
  // The box of the filter region, then the shape: under the even-odd rule the clip is the box without the shape.
  state.outsidePath.setAttribute('d', `M${region.x} ${region.y}h${region.width}v${region.height}h${-region.width}Z${d}`);
}

/**
 * The rules of the outline. The css renderer includes them, so the svg and webgl renderers have them too.
 * Colours and widths are the material tokens; the shadow and inner light sizes are read from their tokens in `updateOutline`.
 */
export const outlineStyles = css`
  .outline {
    position: absolute;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
    overflow: visible;
    pointer-events: none;
  }
  .outline path {
    fill: none;
  }
  .outline .shadow-path {
    fill: black;
  }
  .outline .rim-start {
    stop-color: var(--glass-material-rim);
  }
  .outline .rim-clear-start,
  .outline .rim-clear-end {
    stop-color: transparent;
  }
  .outline .rim-end {
    stop-color: color-mix(in srgb, var(--glass-material-rim) 80%, transparent);
  }
  /* The outline is clipped to the inside, so a stroke of twice the width shows its inner half. */
  .outline .edge {
    stroke: var(--glass-material-edge);
    stroke-width: calc(var(--glass-width-separator) * 2);
  }
  .outline .faint {
    stroke: var(--glass-material-rim-faint);
    stroke-width: calc(var(--glass-width-separator) * 2);
  }
  .outline .rim-path {
    stroke-width: calc(var(--glass-material-rim-width) * 2);
  }
  .outline .contrast {
    display: none;
    stroke: var(--glass-material-contrast-border);
    stroke-width: calc(var(--glass-material-contrast-border-width) * 2);
  }
  /* Increase Contrast: one solid border along the outline, no rim, inner light or shadow (as a single surface). */
  .glass.more-contrast .outline .shadow,
  .glass.more-contrast .outline .edge,
  .glass.more-contrast .outline .glow-path,
  .glass.more-contrast .outline .faint,
  .glass.more-contrast .outline .rim-path {
    display: none;
  }
  .glass.more-contrast .outline .contrast {
    display: inline;
  }
  @media (forced-colors: active) {
    .outline .shadow,
    .outline .glow-path {
      display: none;
    }
    .glass.more-contrast .outline .contrast {
      stroke: CanvasText;
    }
  }
`;
