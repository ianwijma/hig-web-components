import { flatTreeParent } from '../config/tree';

/** A gradient backdrop. Offsets run from 0 to 1; colours are any CSS colour string. */
export interface GlassBackdropGradient {
  readonly type: 'linear' | 'radial';
  /** Angle in degrees for `linear`, like CSS (`0` points up, `90` points right). Default 180 (top to bottom). */
  readonly angle?: number;
  readonly stops: ReadonlyArray<readonly [offset: number, color: string]>;
}

/** What the glass shows behind a surface when it is drawn by a renderer that cannot see the DOM (WebGL). */
export type GlassBackdropSource =
  | HTMLImageElement
  | HTMLVideoElement
  | HTMLCanvasElement
  | ImageBitmap
  | GlassBackdropGradient;

/** An image-like source a texture can be made from. */
export type GlassBackdropDrawable = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement | ImageBitmap;

/**
 * Live DOM of a scope, for `webglBackdrop="html-in-canvas"` (D: G10-e). `image` is the latest snapshot
 * (`canvas.captureElementImage(element)`); it is `null` until the first `paint` event.
 */
export interface GlassHtmlBackdropLayer {
  readonly canvas: HTMLCanvasElement;
  readonly element: HTMLElement;
  image: unknown;
}

/** One declared backdrop: the page default or one scope (D: G10-d). The same object lives while the scope exists. */
export interface BackdropEntry {
  /** The scope element, or `null` for the page default. */
  readonly element: Element | null;
  source: GlassBackdropSource | null;
  /** The page shows the source, but WebGL cannot read it (a cross-origin image without CORS). Its surfaces use CSS. */
  unavailable: boolean;
  html: GlassHtmlBackdropLayer | null;
  /** Changes whenever this entry changes. A renderer compares it to know when to upload again. */
  version: number;
  /** Removes the load listeners of the current source. */
  unwatch: (() => void) | undefined;
  raster: { canvas: HTMLCanvasElement; key: string } | undefined;
}

interface Registry {
  scopes: Map<Element, BackdropEntry>;
  page: BackdropEntry | null;
  counter: number;
  listeners: Set<() => void>;
}

// Created on first use: nothing is built when the module loads.
let registry: Registry | undefined;

function ensure(): Registry {
  return (registry ??= { scopes: new Map(), page: null, counter: 0, listeners: new Set() });
}

function notify(current: Registry): void {
  for (const listener of [...current.listeners]) listener();
}

/** True for a gradient description (as against an image-like source). */
export function isGradient(source: GlassBackdropSource): source is GlassBackdropGradient {
  return 'stops' in source && !('nodeType' in source);
}

/** Calls back whenever a declared backdrop changes (source, scope, or a source finished loading). Returns a function that unsubscribes. */
export function onBackdropChange(callback: () => void): () => void {
  const current = ensure();
  current.listeners.add(callback);
  return () => {
    current.listeners.delete(callback);
  };
}

function entryFor(current: Registry, element: Element | null): BackdropEntry {
  const existing = element ? current.scopes.get(element) : current.page;
  if (existing) return existing;
  const created: BackdropEntry = { element, source: null, unavailable: false, html: null, version: 0, unwatch: undefined, raster: undefined };
  if (element) current.scopes.set(element, created);
  else current.page = created;
  return created;
}

function release(current: Registry, entry: BackdropEntry): void {
  if (entry.source || entry.html) return;
  if (entry.element) current.scopes.delete(entry.element);
  else current.page = null;
}

/**
 * Declares what is behind the glass for the WebGL renderer (D: G10-a, G10-d). Pass `null` to clear it.
 *
 * With `options.element` the backdrop is scoped: it applies to the glass surfaces inside that element, the nearest
 * scope above a surface wins, and the source maps to the element's client rect (like `object-fit: cover`).
 * Without it, it is the page default for surfaces that have no scope, mapped to the viewport.
 * `null` clears only that scope, or only the page default. Which backdrop a surface gets depends on the tree,
 * never on the order of the calls. A video or canvas is uploaded again every frame while it is live.
 * `options.unavailable` says the page shows the source but WebGL cannot read it: surfaces of that scope use CSS.
 * Renderers that read the DOM themselves (CSS) ignore all of this.
 */
export function setGlassBackdrop(source: GlassBackdropSource | null, options?: { element?: Element; unavailable?: boolean }): void {
  const current = ensure();
  const element = options?.element ?? null;
  const entry = source ? entryFor(current, element) : (element ? current.scopes.get(element) : current.page);
  if (!entry) return;
  entry.unwatch?.();
  entry.unwatch = undefined;
  entry.source = source;
  entry.unavailable = source ? (options?.unavailable ?? false) : false;
  entry.raster = undefined;
  entry.version = ++current.counter;
  if (source && !isGradient(source)) entry.unwatch = watch(current, entry, source);
  release(current, entry);
  notify(current);
}

/** Sets or clears the live DOM of a scope (D: G10-e). Used by `<glass-backdrop>`; not exported from `index.ts`. */
export function setGlassHtmlBackdrop(element: Element, layer: GlassHtmlBackdropLayer | null): void {
  const current = ensure();
  const entry = layer ? entryFor(current, element) : current.scopes.get(element);
  if (!entry) return;
  entry.html = layer;
  entry.version = ++current.counter;
  release(current, entry);
  notify(current);
}

/** The live DOM of a scope painted a new snapshot. Not exported from `index.ts`. */
export function touchGlassHtmlBackdrop(element: Element): void {
  const current = ensure();
  const entry = current.scopes.get(element);
  if (!entry) return;
  entry.version = ++current.counter;
  notify(current);
}

/**
 * The backdrop that applies to an element: the source of the nearest scope above it, else the page default.
 * Without an element it is the page default. `null` when nothing is declared.
 */
export function getGlassBackdrop(element?: Element): GlassBackdropSource | null {
  if (!element) return registry?.page?.source ?? null;
  return findBackdrop(element)?.source ?? null;
}

/** The scope element that provides the backdrop for an element, or `null` (page default or nothing). */
export function getGlassBackdropElement(element?: Element): Element | null {
  return (element ? findBackdrop(element) : registry?.page)?.element ?? null;
}

/** The entry an element uses: the nearest scope at or above it (flat tree, so shadow roots and slots count), else the page default. */
export function findBackdrop(host: Element): BackdropEntry | null {
  const current = registry;
  if (!current) return null;
  for (let node: Node | null = host; node; node = flatTreeParent(node)) {
    const entry = current.scopes.get(node as Element);
    if (entry) return entry;
  }
  return current.page;
}

/** True while the entry is still declared (it was not cleared since). */
export function isBackdropActive(entry: BackdropEntry): boolean {
  const current = registry;
  if (!current) return false;
  return entry.element ? current.scopes.get(entry.element) === entry : current.page === entry;
}

function watch(current: Registry, entry: BackdropEntry, source: Exclude<GlassBackdropSource, GlassBackdropGradient>): () => void {
  const events: string[] = [];
  if (typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement) events.push('load');
  if (typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement) events.push('loadeddata', 'seeked', 'emptied');
  const onChange = (): void => {
    entry.version = ++current.counter;
    notify(current);
  };
  // Only an image or a video has events; the other sources are not event targets.
  const target = events.length > 0 ? (source as EventTarget) : undefined;
  for (const name of events) target?.addEventListener(name, onChange);
  return () => {
    for (const name of events) target?.removeEventListener(name, onChange);
  };
}

/** Pixel size of an image-like source, or `null` while it has none (not loaded yet). */
export function backdropSize(source: GlassBackdropDrawable): { width: number; height: number } | null {
  let width: number;
  let height: number;
  if (typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement) {
    if (!source.complete) return null;
    width = source.naturalWidth;
    height = source.naturalHeight;
  } else if (typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement) {
    if (source.readyState < 2) return null;
    width = source.videoWidth;
    height = source.videoHeight;
  } else {
    width = (source as HTMLCanvasElement | ImageBitmap).width;
    height = (source as HTMLCanvasElement | ImageBitmap).height;
  }
  return width > 0 && height > 0 ? { width, height } : null;
}

/** True while the entry's source changes by itself: a playing video or a canvas. */
export function isBackdropLive(entry: BackdropEntry): boolean {
  const source = entry.source;
  if (!source || isGradient(source)) return false;
  if (typeof HTMLVideoElement !== 'undefined' && source instanceof HTMLVideoElement) return !source.paused && !source.ended;
  return typeof HTMLCanvasElement !== 'undefined' && source instanceof HTMLCanvasElement;
}

/** Longest side, in px, of a rasterised gradient. */
const RASTER_MAX = 512;

/**
 * The entry's source as something a texture can be made from, or `null` when it is not usable yet.
 * A gradient is drawn into a 2D canvas that has the aspect of the target, so `cover` is the identity for it.
 */
export function getBackdropDrawable(entry: BackdropEntry, targetWidth: number, targetHeight: number): GlassBackdropDrawable | null {
  const source = entry.source;
  if (!source) return null;
  if (!isGradient(source)) return backdropSize(source) ? source : null;
  if (!(targetWidth > 0 && targetHeight > 0)) return null;
  const scale = Math.min(1, RASTER_MAX / Math.max(targetWidth, targetHeight));
  const width = Math.max(1, Math.round(targetWidth * scale));
  const height = Math.max(1, Math.round(targetHeight * scale));
  const key = `${width}x${height}`;
  if (entry.raster?.key === key) return entry.raster.canvas;
  const canvas = entry.raster?.canvas ?? document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.fillStyle = paint(context, source, width, height);
  context.fillRect(0, 0, width, height);
  entry.raster = { canvas, key };
  return canvas;
}

function paint(context: CanvasRenderingContext2D, gradient: GlassBackdropGradient, width: number, height: number): CanvasGradient {
  let result: CanvasGradient;
  if (gradient.type === 'radial') {
    result = context.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.hypot(width, height) / 2);
  } else {
    // The CSS gradient line: it passes through the centre and is long enough to reach both corners.
    const angle = ((gradient.angle ?? 180) * Math.PI) / 180;
    const dx = Math.sin(angle);
    const dy = -Math.cos(angle);
    const half = (Math.abs(width * dx) + Math.abs(height * dy)) / 2;
    result = context.createLinearGradient(width / 2 - dx * half, height / 2 - dy * half, width / 2 + dx * half, height / 2 + dy * half);
  }
  for (const [offset, color] of gradient.stops) {
    try {
      result.addColorStop(Math.min(1, Math.max(0, offset)), color);
    } catch {
      // An invalid colour string is skipped, like CSS drops an invalid stop.
    }
  }
  return result;
}

/** Test only (not exported from `index.ts`): how many backdrop listeners there are. */
export function backdropListenerCount(): number {
  return registry?.listeners.size ?? 0;
}
