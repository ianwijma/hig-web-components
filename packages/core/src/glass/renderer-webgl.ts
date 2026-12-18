import { css } from 'lit';
import { devWarn } from '../config/dev';
import { resolveSetting } from '../config/resolve';
import { DEFAULT_WEBGL_MAX_SURFACES } from '../config/settings';
import { getConfig, onConfigChange } from '../config/store';
import {
  backdropSize,
  findBackdrop,
  getBackdropDrawable,
  isBackdropActive,
  isBackdropLive,
  isGradient,
  onBackdropChange,
  type BackdropEntry,
  type GlassBackdropDrawable,
} from './backdrop';
import { cancelFrame, requestFrame, type FrameClient } from './frame-loop';
import { supportsHtmlInCanvas, uploadLayer } from './html-in-canvas';
import { markBroken } from './registry';
import { getInView, observeInView } from './in-view';
import { backdropUsable, overTargetBox, setWebglModeProbe, sourceKindOf, type SourceKind } from './webgl-eligibility';
import type { GlassRenderer, GlassSurfaceHandle, GlassSurfaceParams, GlassSurfaceTail } from './renderer';
import { TAIL_BLEND, TAIL_FLARE, TAIL_SIDES, TAIL_STEPS, TAIL_TIP } from './surface-tail';
import { createDimAndGlow, cssRenderer, readRefraction } from './renderer-css';
import { MAX_SHAPE_RECTS } from './renderer';
import { getShapeSupport } from './shape-support';
import { acquireSharedGl, isSharedGlLost, probeWebgl2, releaseSharedGl, type SharedGl } from './webgl-context';

/**
 * How one surface is drawn right now (the renderer keeps this per surface):
 * - `gl`: the shared WebGL canvas draws it, and the result is copied into the surface's own canvas.
 * - `css`: the CSS renderer draws it. Used while it waits for a slot, has no usable backdrop, or the context is lost.
 * - `paused`: out of view. Nothing is drawn and it does not count against `webglMaxSurfaces`.
 */
export type GlassWebglMode = 'gl' | 'css' | 'paused';

const BLUR_TAPS = 16;
/** The Gaussian sigma of the GL blur per px of the css `blur()` it stands for (measured, see the shader). Written as a float literal. */
const BLUR_SIGMA = '0.75';

const VERTEX = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D u_tex;
uniform vec2 u_px;
uniform vec2 u_size;
uniform vec2 u_pos;
uniform vec4 u_target;
uniform vec2 u_uvScale;
uniform vec2 u_uvOffset;
uniform float u_radius;
uniform float u_depth;
uniform float u_shift;
uniform float u_blur;
uniform float u_lod;
uniform float u_sat;
uniform float u_bright;
uniform vec4 u_tint;
uniform vec4 u_under;
uniform vec4 u_underBox;
uniform float u_underRadius;
// A merged group shape (S01): u_count rounded rects (x, y, width, height in surface px from its top-left, and a radius), joined by u_k. 0 = the surface's own rounded rect.
uniform int u_count;
uniform vec4 u_rects[${MAX_SHAPE_RECTS}];
uniform float u_radii[${MAX_SHAPE_RECTS}];
uniform float u_k;
// The bridge boxes (x, y, width, height) between members closer than u_k, and their corner radii (four to a vec4).
uniform int u_bridgeCount;
uniform vec4 u_bridges[${MAX_SHAPE_RECTS * 2}];
uniform vec4 u_bridgeRadii[${MAX_SHAPE_RECTS / 2}];
uniform vec4 u_tail;
out vec4 o;

// How much of the "under" element covers a viewport point (0 without one: its alpha is 0 then).
float underAt(vec2 q) {
  vec2 h = u_underBox.zw * 0.5;
  vec2 r = abs(q - u_underBox.xy - h) - h + u_underRadius;
  float d = min(max(r.x, r.y), 0.0) + length(max(r, 0.0)) - u_underRadius;
  return clamp(0.5 - d, 0.0, 1.0) * u_under.a;
}

// A position in surface units (0 to 1 is inside), folded back into 0 to 1 by mirroring at the edges.
vec2 mirrorIn(vec2 t) {
  vec2 m = mod(t, 2.0);
  return min(m, 2.0 - m);
}

// The smooth minimum of shape.ts: two shapes join when their edges are closer than u_k / 2.
float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

// The tail (the arrow of a popover): the twin of \`surfaceDistance\` in surface-tail.ts. Keep the two in step.
// u_tail is (side, offset, width, height) with the side as 0 top, 1 right, 2 bottom, 3 left; a height of 0 is no tail.
float sdTail(vec2 p) {
  vec2 s = u_size;
  vec2 b = p + s * 0.5;
  int side = int(u_tail.x + 0.5);
  vec2 cu = side == 2 ? b : side == 0 ? vec2(b.x, s.y - b.y) : side == 1 ? vec2(b.y, b.x) : vec2(b.y, s.x - b.x);
  bool horizontal = side == 0 || side == 2;
  float len = horizontal ? s.x : s.y;
  float total = horizontal ? s.y : s.x;
  float th = clamp(u_tail.w, 0.0, total);
  float depth = total - th;
  float r = clamp(u_radius, 0.0, min(len, depth) * 0.5);
  float hw = clamp(u_tail.z * 0.5, 0.0, max(0.0, len * 0.5 - r));
  float c = clamp(u_tail.y, r + hw, len - r - hw);
  vec2 q = abs(cu - vec2(len, depth) * 0.5) - vec2(len, depth) * 0.5 + r;
  float body = min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
  if (th <= 0.0 || hw <= 0.0) return body;
  vec2 t = vec2(abs(cu.x - c), cu.y - depth);
  vec2 prev = vec2(hw, 0.0);
  float nearest = 1e9;
  bool inside = false;
  for (int i = 1; i <= ${TAIL_STEPS}; i++) {
    float k = float(i) / ${TAIL_STEPS}.0;
    float m = 1.0 - k;
    vec2 pt = vec2(m * m * m * hw + 3.0 * m * m * k * hw * ${TAIL_FLARE} + 3.0 * m * k * k * hw * ${TAIL_TIP}, (3.0 * m * k * k + k * k * k) * th);
    vec2 seg = pt - prev;
    float along = clamp(dot(t - prev, seg) / dot(seg, seg), 0.0, 1.0);
    nearest = min(nearest, length(t - prev - seg * along));
    if (t.y >= prev.y && t.y < pt.y && prev.x + (t.y - prev.y) / (pt.y - prev.y) * seg.x > t.x) inside = true;
    prev = pt;
  }
  float tail = inside ? -nearest : nearest;
  float mixing = max(${TAIL_BLEND}.0 - abs(body - tail), 0.0) / ${TAIL_BLEND}.0;
  return min(body, tail) - mixing * mixing * ${TAIL_BLEND}.0 * 0.25;
}

// p is centred on the surface. The union is evaluated in surface px from the top-left, as shape.ts does.
float sd(vec2 p) {
  if (u_tail.w > 0.0) return sdTail(p);
  if (u_count > 0) {
    vec2 l = p + u_size * 0.5;
    float d = 1e9;
    for (int i = 0; i < ${MAX_SHAPE_RECTS}; i++) {
      if (i >= u_count) break;
      vec2 hs = u_rects[i].zw * 0.5;
      vec2 q = abs(l - u_rects[i].xy - hs) - hs + u_radii[i];
      d = smin(d, min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - u_radii[i], u_k);
    }
    // The envelope of shape.ts: the union never grows past the members or the bridge boxes (the necks do not swell).
    float e = 1e9;
    for (int i = 0; i < ${MAX_SHAPE_RECTS}; i++) {
      if (i >= u_count) break;
      vec2 hs = u_rects[i].zw * 0.5;
      vec2 q = abs(l - u_rects[i].xy - hs) - hs + u_radii[i];
      e = min(e, min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - u_radii[i]);
    }
    for (int i = 0; i < ${MAX_SHAPE_RECTS * 2}; i++) {
      if (i >= u_bridgeCount) break;
      vec2 hs = u_bridges[i].zw * 0.5;
      float br = u_bridgeRadii[i / 4][i - (i / 4) * 4];
      vec2 q = abs(l - u_bridges[i].xy - hs) - hs + br;
      e = min(e, min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - br);
    }
    return max(d, e);
  }
  vec2 q = abs(p) - u_size * 0.5 + u_radius;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - u_radius;
}

vec2 uvOf(vec2 viewportPx) {
  return u_uvOffset + (viewportPx - u_target.xy) / u_target.zw * u_uvScale;
}

void main() {
  vec2 scale = u_px / u_size;
  vec2 local = vec2(gl_FragCoord.x, u_px.y - gl_FragCoord.y) / scale;
  vec2 p = local - u_size * 0.5;
  float d = sd(p);
  float mask = clamp(0.5 - d * min(scale.x, scale.y), 0.0, 1.0);
  vec2 g = vec2(sd(p + vec2(0.5, 0.0)) - sd(p - vec2(0.5, 0.0)), sd(p + vec2(0.0, 0.5)) - sd(p - vec2(0.0, 0.5)));
  vec2 n = length(g) > 1e-4 ? g / length(g) : vec2(0.0);
  float edge = 1.0 - clamp(-d / u_depth, 0.0, 1.0);
  vec2 centre = u_pos + local + n * edge * edge * u_shift;
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${BLUR_TAPS}; i++) {
    // Gaussian taps: the radius follows the Rayleigh curve of a 2D Gaussian. A flat disk of radius N has a sigma of
    // only N / 2 and left the stripes of a backdrop about twice as sharp as css. Chromium's backdrop blur(N) measures
    // between the two (stripes at 60px, 120px and 20px periods, thick to thin), so sigma is ${BLUR_SIGMA} * N.
    float r = ${BLUR_SIGMA} * sqrt(-2.0 * log(1.0 - (float(i) + 0.5) / ${BLUR_TAPS}.0));
    float a = float(i) * 2.39996323;
    // Like css, the blur only takes in what is inside the surface: past its edge the picture is mirrored back in.
    vec2 q = u_pos + mirrorIn((centre + vec2(cos(a), sin(a)) * r * u_blur - u_pos) / u_size) * u_size;
    sum += mix(textureLod(u_tex, uvOf(q), u_lod).rgb, u_under.rgb, underAt(q));
  }
  vec3 c = sum / ${BLUR_TAPS}.0;
  c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, u_sat) * u_bright;
  c = mix(c, u_tint.rgb, u_tint.a);
  o = vec4(clamp(c, 0.0, 1.0) * mask, mask);
}`;

const UNIFORMS = [
  'u_tex',
  'u_px',
  'u_size',
  'u_pos',
  'u_target',
  'u_uvScale',
  'u_uvOffset',
  'u_radius',
  'u_depth',
  'u_shift',
  'u_blur',
  'u_lod',
  'u_sat',
  'u_bright',
  'u_tint',
  'u_under',
  'u_underBox',
  'u_underRadius',
  'u_count',
  'u_rects',
  'u_radii',
  'u_k',
  'u_bridgeCount',
  'u_bridges',
  'u_bridgeRadii',
  'u_tail',
] as const;

/** The shape uniforms, filled per surface (one buffer: surfaces are drawn one after the other). Created on first use. */
let shapeRects: Float32Array | undefined;
let shapeRadii: Float32Array | undefined;
let shapeBridges: Float32Array | undefined;
let shapeBridgeRadii: Float32Array | undefined;

interface Resources {
  program: WebGLProgram;
  uniforms: Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
}

/** The texture of one scope and one source kind (D: G10-d: one texture per active scope). */
interface Tex {
  texture: WebGLTexture;
  /** Entry version and source this texture shows. */
  version: number;
  drawable: unknown;
  sourceWidth: number;
  sourceHeight: number;
  /** Size of the texture itself (smaller than the source when it was scaled down to fit `MAX_TEXTURE_SIZE`). */
  width: number;
  height: number;
  uploadedFrame: number;
  scratch: HTMLCanvasElement | undefined;
}

interface Material {
  blur: number;
  /** The level's refraction depth and shift in px (D: G24a-b). */
  depth: number;
  shift: number;
  saturate: number;
  brightness: number;
  tint: [number, number, number, number];
}

/** The element behind a surface (`GlassSurfaceHandle.under`): its box in the viewport, its corner radius and its background colour. */
interface Under {
  box: Box;
  radius: number;
  color: [number, number, number, number];
  /** Everything above in one string, to see whether it changed. */
  key: string;
}

interface Rec {
  readonly handle: GlassSurfaceHandle;
  readonly host: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  readonly rim: HTMLElement;
  /** The dim and the press glow of the css renderer, drawn over the canvas while the surface is in GL. */
  readonly dim: HTMLElement;
  readonly glow: HTMLElement;
  readonly context: CanvasRenderingContext2D | null;
  mode: GlassWebglMode;
  /** `undefined` until the observer has reported once: the surface stays in CSS until then. */
  inView: boolean | undefined;
  /** Stops watching the host with the shared in-view observer. */
  unobserve: () => void;
  /** The backdrop that applies to this surface (D: G10-d), found by the tree. */
  entry: BackdropEntry | null;
  rect: DOMRectReadOnly | null;
  params: GlassSurfaceParams | null;
  material: Material | null;
  materialKey: string;
  under: Under | null;
  styleDirty: boolean;
  needsMeasure: boolean;
  dirty: boolean;
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface World {
  recs: Map<GlassSurfaceHandle, Rec>;
  byHost: Map<Element, Rec>;
  unsubscribe: Array<() => void>;
  tracker: FrameClient;
  glCount: number;
  gl: SharedGl | undefined;
  resources: Resources | undefined;
  /** Where each scope's backdrop sits (its element's rect, or the viewport for the page default). */
  targets: Map<BackdropEntry, Box>;
  textures: Map<BackdropEntry, Partial<Record<SourceKind, Tex>>>;
  /**
   * Uploads that failed, per scope: for `declared` the entry version, for `html` the layer. The scope stays unavailable
   * until that changes (a new source, or a new layer), so a refusing browser is asked and warned once, not at every paint.
   * Kept outside the textures, which are freed while a scope has no surface in GL.
   */
  failures: WeakMap<BackdropEntry, Partial<Record<SourceKind, unknown>>>;
  maxTexture: number | undefined;
  htmlSupported: boolean | undefined;
  frameId: number;
  allDirty: boolean;
}

// Created when the first surface attaches and dropped with the last one. Nothing is built when the module loads.
let world: World | undefined;

/** Test only (not exported from `index.ts`): how the renderer draws a surface right now, or `undefined` when it does not hold it. */
export function getWebglSurfaceMode(host: Element): GlassWebglMode | undefined {
  return world?.byHost.get(host)?.mode;
}

/** Test only (not exported from `index.ts`): the surface's own canvas, where the WebGL pixels are copied to. */
export function getWebglSurfaceCanvas(host: Element): HTMLCanvasElement | undefined {
  return world?.byHost.get(host)?.canvas;
}

/** Test only (not exported from `index.ts`): the blur and refraction (px) the surface is drawn with, or `undefined` before they are read. */
export function getWebglSurfaceMaterial(host: Element): { blur: number; depth: number; shift: number } | undefined {
  const material = world?.byHost.get(host)?.material;
  return material ? { blur: material.blur, depth: material.depth, shift: material.shift } : undefined;
}

/** Test only (not exported from `index.ts`): how many surfaces use the shared WebGL canvas right now. */
export function getWebglSurfaceCount(): number {
  return world?.glCount ?? 0;
}

/** Test only (not exported from `index.ts`): how many scope textures exist (one per scope and source kind in use). */
export function getWebglTextureCount(): number {
  let count = 0;
  for (const byKind of world?.textures.values() ?? []) count += Object.keys(byKind).length;
  return count;
}

function maxSurfaces(): number {
  return getConfig().webglMaxSurfaces ?? DEFAULT_WEBGL_MAX_SURFACES;
}

// ---------------------------------------------------------------------------
// GL resources

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('WebGL could not create a shader.');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`The glass shader did not compile: ${log}`);
  }
  return shader;
}

function build(gl: WebGL2RenderingContext): Resources {
  const program = gl.createProgram();
  if (!program) throw new Error('WebGL could not create the glass program.');
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`The glass program did not link: ${gl.getProgramInfoLog(program)}`);
  }
  const uniforms = {} as Resources['uniforms'];
  for (const name of UNIFORMS) uniforms[name] = gl.getUniformLocation(program, name);
  return { program, uniforms };
}

function createTexture(gl: WebGL2RenderingContext): Tex {
  const texture = gl.createTexture();
  if (!texture) throw new Error('WebGL could not create a texture.');
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return {
    texture,
    version: -1,
    drawable: null,
    sourceWidth: 0,
    sourceHeight: 0,
    width: 0,
    height: 0,
    uploadedFrame: -1,
    scratch: undefined,
  };
}

/** Makes sure the shared context and its resources exist. `false` when they cannot be had right now. */
function ensureGl(current: World): boolean {
  if (isSharedGlLost()) return false;
  if (!current.gl) {
    const shared = acquireSharedGl({ lost: onContextLost, restored: onContextRestored });
    if (!shared) throw new Error('A WebGL 2 context could not be created.');
    current.gl = shared;
  }
  current.resources ??= build(current.gl.gl);
  return true;
}

function dropGlState(current: World): void {
  // Every WebGL resource died with the context: the program and every scope's texture are built again when needed.
  current.resources = undefined;
  current.textures.clear();
  current.maxTexture = undefined;
}

function onContextLost(): void {
  const current = world;
  if (!current) return;
  // Surfaces go to CSS now, in the same frame as the event.
  dropGlState(current);
  reconcile(false);
}

function onContextRestored(): void {
  const current = world;
  if (!current) return;
  dropGlState(current);
  current.allDirty = true;
  reconcile(false);
  if (world) requestFrame(world.tracker);
}

// ---------------------------------------------------------------------------
// Modes

function sourceKind(rec: Rec): SourceKind | null {
  return sourceKindOf(rec.host);
}

function textureOf(current: World, entry: BackdropEntry, kind: SourceKind): Tex | undefined {
  return current.textures.get(entry)?.[kind];
}

/** What a failure of this kind is remembered against: it is forgotten when this changes. */
function failureKey(entry: BackdropEntry, kind: SourceKind): unknown {
  return kind === 'html' ? entry.html : entry.version;
}

function hasFailed(current: World, entry: BackdropEntry, kind: SourceKind): boolean {
  const failures = current.failures.get(entry);
  return !!failures && kind in failures && failures[kind] === failureKey(entry, kind);
}

/** Whether the scope has something WebGL can make a texture of right now (D: hig/09: otherwise the surface uses CSS). */
function usable(current: World, entry: BackdropEntry, kind: SourceKind): boolean {
  if (hasFailed(current, entry, kind)) return false;
  if (kind === 'html') current.htmlSupported ??= supportsHtmlInCanvas();
  return backdropUsable(entry, kind, current.htmlSupported ?? false);
}

/** Whether a surface may be drawn with WebGL at all, before the cap and the view are looked at. Other glass surfaces over it never matter (D: G10-c). */
function eligible(current: World, rec: Rec): boolean {
  if (!rec.entry || !rec.rect || !rec.params || !rec.material || !rec.context) return false;
  // A shape with more rects than the shader holds, and a member (it draws no glass itself), use CSS, silently like the surface cap.
  if (rec.params.member || (rec.params.shape && rec.params.shape.rects.length > MAX_SHAPE_RECTS)) return false;
  const kind = sourceKind(rec);
  return !!kind && usable(current, rec.entry, kind) && current.targets.has(rec.entry);
}

/** A surface that is not over its scope's box has nothing to refract: CSS, never wrong pixels. Only checked for surfaces in view. */
function overTarget(current: World, rec: Rec): boolean {
  // The page default is the viewport, and a surface in view (margin included) is as good as over it: its texture is clamped at the edge.
  if (!rec.entry!.element) return true;
  return overTargetBox(rec.rect!, current.targets.get(rec.entry!)!);
}

/** Whether the rect is inside the real viewport (the observer's margin not counted). */
function inViewport(rect: DOMRectReadOnly): boolean {
  return rect.right > 0 && rect.left < globalThis.innerWidth && rect.bottom > 0 && rect.top < globalThis.innerHeight;
}

/** Two tails are the same when they draw the same (`undefined` and `null` are no tail). */
function sameTail(a: GlassSurfaceTail | null | undefined, b: GlassSurfaceTail | null | undefined): boolean {
  if (!a || !b) return !a && !b;
  return a.side === b.side && a.offset === b.offset && a.width === b.width && a.height === b.height;
}

function applyParams(rec: Rec): void {
  if (rec.rect && rec.params) cssRenderer.update(rec.handle, rec.rect, rec.params);
}

function setMode(rec: Rec, mode: GlassWebglMode): void {
  if (rec.mode === mode) return;
  const from = rec.mode;
  rec.mode = mode;
  const { layer } = rec.handle;
  if (mode === 'css') {
    // Leaving GL: take the canvas, the dim, the glow and the rim out. The CSS renderer builds its own again.
    layer.classList.remove('glass');
    layer.replaceChildren();
    cssRenderer.attach(rec.handle);
    applyParams(rec);
    return;
  }
  if (from === 'css') {
    cssRenderer.detach(rec.handle);
    // The dim and glow are reused: a clip-path from an earlier shape must not stay on them.
    rec.dim.style.removeProperty('clip-path');
    rec.glow.style.removeProperty('clip-path');
    layer.classList.add('glass');
    layer.append(rec.canvas, rec.dim, rec.glow, rec.rim);
    applyParams(rec);
  }
  // A surface that enters GL stays hidden until its first frame is drawn (`draw` shows it), so there is no blank frame.
  if (mode === 'paused' || from !== 'gl') rec.canvas.hidden = true;
  if (mode === 'gl') {
    rec.needsMeasure = true;
    rec.dirty = true;
  }
}

/**
 * Decides the mode of every surface (D: G10-b, G10-c). Safe to call at any time; it only changes what changed.
 * Surfaces in view that are eligible share `webglMaxSurfaces` slots: the ones already in GL keep theirs, the rest
 * take free slots in the order they attached. Out-of-view surfaces are paused and take no slot. Surfaces that overlap
 * each other all stay in GL.
 *
 * Only `endFrame` passes `promote`: a surface moves into GL there, in the frame that draws it, so the CSS lens is never
 * taken away before the first GL pixels exist. Other callers can only move surfaces out of GL or keep them.
 */
function reconcile(promote: boolean): void {
  const current = world;
  if (!current) return;
  const cap = maxSurfaces();
  const wanted = new Map<Rec, GlassWebglMode>();
  // Surfaces that want a slot, by priority: inside the real viewport first, then the ones warming up in the margin.
  const visibleKeep: Rec[] = [];
  const visibleWait: Rec[] = [];
  const marginKeep: Rec[] = [];
  const marginWait: Rec[] = [];
  let used = 0;
  for (const rec of current.recs.values()) {
    rec.entry = findBackdrop(rec.host);
    if (!eligible(current, rec)) wanted.set(rec, 'css');
    // Not reported by the observer yet, or out of view and still CSS: nothing to swap, and it takes no slot.
    else if (rec.inView === undefined || (!rec.inView && rec.mode === 'css')) wanted.set(rec, 'css');
    else if (!rec.inView) wanted.set(rec, 'paused');
    else if (!overTarget(current, rec)) wanted.set(rec, 'css');
    else if (inViewport(rec.rect!)) (rec.mode === 'gl' ? visibleKeep : visibleWait).push(rec);
    else (rec.mode === 'gl' ? marginKeep : marginWait).push(rec);
  }
  const grant = (rec: Rec): void => {
    wanted.set(rec, 'gl');
    used++;
  };
  for (const rec of visibleKeep) {
    if (used < cap) grant(rec);
    else wanted.set(rec, 'css');
  }
  // Without `promote` a waiting surface cannot enter GL yet, but it keeps a slot free: a margin surface yields it.
  let reserved = 0;
  for (const rec of visibleWait) {
    if (!promote) {
      wanted.set(rec, rec.mode);
      if (used + reserved < cap) reserved++;
    } else if (used < cap) grant(rec);
    else wanted.set(rec, 'css');
  }
  for (const rec of marginKeep) {
    if (used + reserved < cap) grant(rec);
    else wanted.set(rec, 'css');
  }
  for (const rec of marginWait) {
    if (!promote) wanted.set(rec, rec.mode);
    else if (used < cap) grant(rec);
    else wanted.set(rec, 'css');
  }
  const waitingCount = visibleWait.length + marginWait.length;
  let wantsGl = used > 0 || [...wanted.values()].includes('paused');
  if (wantsGl) {
    try {
      if (!ensureGl(current)) wantsGl = false;
    } catch (error) {
      markBroken(webglRenderer, error);
      return;
    }
  }
  if (!wantsGl) for (const [rec, mode] of wanted) if (mode !== 'css') wanted.set(rec, 'css');
  for (const [rec, mode] of wanted) setMode(rec, mode);
  current.glCount = 0;
  for (const rec of current.recs.values()) if (rec.mode === 'gl') current.glCount++;
  // Surfaces that wait for a slot or a draw are handled by the next frame.
  if (!promote && waitingCount > 0) requestFrame(current.tracker);
}

// ---------------------------------------------------------------------------
// Material (read from the computed style of the layer, once per change)

function tokenNumber(style: CSSStyleDeclaration, name: string): number {
  return Number.parseFloat(style.getPropertyValue(name));
}

function parseColor(value: string): [number, number, number, number] | null {
  const match = /^(rgba?|color)\(\s*(?:srgb\s+)?([^)]*)\)$/i.exec(value.trim());
  if (!match) return null;
  const scale = match[1]!.toLowerCase() === 'color' ? 1 : 255;
  const tokens = match[2]!.split(/[\s,/]+/).filter(Boolean);
  const numbers = tokens.map((token, index) => {
    const number = Number.parseFloat(token);
    if (token.endsWith('%')) return number / 100;
    return index < 3 ? number / scale : number;
  });
  if (numbers.length < 3 || numbers.some((number) => Number.isNaN(number))) return null;
  return [numbers[0]!, numbers[1]!, numbers[2]!, numbers[3] ?? 1];
}

function readMaterial(rec: Rec): Material | null {
  const { layer } = rec.handle;
  const style = getComputedStyle(layer);
  // The level's blur, as the css renderer resolved it on the layer (level, Reduce Transparency).
  const blur = tokenNumber(style, '--_glass-blur');
  const { depth, shift } = readRefraction(layer);
  const saturate = tokenNumber(style, '--glass-material-saturate');
  const brightness = tokenNumber(style, rec.params?.dark ? '--glass-material-brightness-dark' : '--glass-material-brightness-light');
  const tint = parseColor(style.color);
  if (!tint || [blur, saturate, brightness].some((number) => Number.isNaN(number))) return null;
  return { blur, depth, shift, saturate, brightness, tint };
}

/**
 * Reads the element behind the surface (`handle.under`): where it is, how round it is and its background colour.
 * Layout and style reads, so it runs in the read phase of the frame. A change redraws the surface.
 */
function readUnder(rec: Rec): void {
  const element = rec.handle.under?.() ?? null;
  let next: Under | null = null;
  if (element?.isConnected) {
    const style = getComputedStyle(element);
    const color = parseColor(style.backgroundColor);
    const box = element.getBoundingClientRect();
    if (color && color[3] > 0 && box.width > 0 && box.height > 0) {
      const radius = Math.min(Number.parseFloat(style.borderTopLeftRadius) || 0, box.width / 2, box.height / 2);
      const key = `${box.x}|${box.y}|${box.width}|${box.height}|${radius}|${color.join(',')}`;
      next = { box: { x: box.x, y: box.y, width: box.width, height: box.height }, radius, color, key };
    }
  }
  if (rec.under?.key === next?.key) return;
  rec.under = next;
  rec.dirty = true;
}

function resolveMaterials(current: World): void {
  for (const rec of current.recs.values()) {
    if (!rec.styleDirty || !rec.params) continue;
    rec.styleDirty = false;
    rec.material = readMaterial(rec);
    rec.dirty = true;
  }
}

// ---------------------------------------------------------------------------
// Drawing

function cover(source: { width: number; height: number }, target: Box, gradient: boolean): { scale: [number, number]; offset: [number, number] } {
  if (gradient) return { scale: [1, 1], offset: [0, 0] };
  const sourceAspect = source.width / source.height;
  const targetAspect = target.width / target.height;
  if (sourceAspect > targetAspect) {
    const visible = targetAspect / sourceAspect;
    return { scale: [visible, 1], offset: [(1 - visible) / 2, 0] };
  }
  const visible = sourceAspect / targetAspect;
  return { scale: [1, visible], offset: [0, (1 - visible) / 2] };
}

function maxTextureSize(current: World, gl: WebGL2RenderingContext): number {
  return (current.maxTexture ??= (gl.getParameter(gl.MAX_TEXTURE_SIZE) as number) || 2048);
}

/** The source to upload: itself, or a copy scaled down (same aspect) when a side is longer than `MAX_TEXTURE_SIZE`. */
function fitToLimit(
  tex: Tex,
  drawable: GlassBackdropDrawable,
  size: { width: number; height: number },
  limit: number,
): { image: TexImageSource; width: number; height: number } {
  if (size.width <= limit && size.height <= limit) return { image: drawable, width: size.width, height: size.height };
  const scale = limit / Math.max(size.width, size.height);
  const width = Math.max(1, Math.floor(size.width * scale));
  const height = Math.max(1, Math.floor(size.height * scale));
  const scratch = (tex.scratch ??= document.createElement('canvas'));
  scratch.width = width;
  scratch.height = height;
  scratch.getContext('2d')?.drawImage(drawable, 0, 0, width, height);
  return { image: scratch, width, height };
}

/**
 * Makes the scope's texture current: uploads when the scope changed or its source is live, once per frame.
 * `null` when there is nothing to draw with (the scope then counts as unavailable and its surfaces go to CSS).
 */
function ensureTexture(current: World, shared: SharedGl, entry: BackdropEntry, kind: SourceKind, target: Box): Tex | null {
  const { gl } = shared;
  let byKind = current.textures.get(entry);
  if (!byKind) current.textures.set(entry, (byKind = {}));
  const tex = (byKind[kind] ??= createTexture(gl));
  if (hasFailed(current, entry, kind)) return null;
  if (tex.uploadedFrame === current.frameId) return tex;
  try {
    if (kind === 'html') {
      const layer = entry.html;
      if (!layer?.image) return null;
      if (tex.version === entry.version && tex.drawable === layer.image) return tex;
      gl.bindTexture(gl.TEXTURE_2D, tex.texture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      const size = uploadLayer(gl, layer, tex);
      gl.generateMipmap(gl.TEXTURE_2D);
      Object.assign(tex, { drawable: layer.image, sourceWidth: size.width, sourceHeight: size.height, width: size.width, height: size.height });
    } else {
      const drawable = getBackdropDrawable(entry, target.width, target.height);
      const size = drawable ? backdropSize(drawable) : null;
      if (!drawable || !size || entry.unavailable) return null;
      const same =
        tex.version === entry.version && tex.drawable === drawable && tex.sourceWidth === size.width && tex.sourceHeight === size.height;
      if (same && !isBackdropLive(entry)) return tex;
      const fitted = fitToLimit(tex, drawable, size, maxTextureSize(current, gl));
      gl.bindTexture(gl.TEXTURE_2D, tex.texture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, fitted.image);
      gl.generateMipmap(gl.TEXTURE_2D);
      Object.assign(tex, { drawable, sourceWidth: size.width, sourceHeight: size.height, width: fitted.width, height: fitted.height });
    }
  } catch (error) {
    // A cross-origin image without CORS, or an upload the browser refuses, cannot be a texture: CSS rather than wrong pixels.
    devWarn(`The glass backdrop cannot be used as a WebGL texture (${error instanceof Error ? error.message : String(error)}). Using CSS.`);
    current.failures.set(entry, { ...current.failures.get(entry), [kind]: failureKey(entry, kind) });
    return null;
  }
  tex.version = entry.version;
  tex.uploadedFrame = current.frameId;
  return tex;
}

function draw(shared: SharedGl, resources: Resources, rec: Rec, tex: Tex, target: Box): void {
  const { gl, canvas } = shared;
  const { rect, params, material, context } = rec;
  if (!rect || !params || !material || !context) return;
  const width = Math.round(rect.width * params.dpr);
  const height = Math.round(rect.height * params.dpr);
  if (width < 1 || height < 1) return;
  if (canvas.width < width || canvas.height < height) {
    canvas.width = Math.max(canvas.width, width);
    canvas.height = Math.max(canvas.height, height);
  }
  if (rec.canvas.width !== width || rec.canvas.height !== height) {
    rec.canvas.width = width;
    rec.canvas.height = height;
  }
  // A gradient and the live DOM are made for the target's own aspect, so they are never cropped.
  const mapping = cover(tex, target, rec.entry?.source ? isGradient(rec.entry.source) : true);
  const texelsPerPx = (tex.width * mapping.scale[0]) / target.width;
  const u = resources.uniforms;
  gl.useProgram(resources.program);
  gl.viewport(0, 0, width, height);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex.texture);
  gl.uniform1i(u.u_tex, 0);
  gl.uniform2f(u.u_px, width, height);
  gl.uniform2f(u.u_size, rect.width, rect.height);
  gl.uniform2f(u.u_pos, rect.x, rect.y);
  gl.uniform4f(u.u_target, target.x, target.y, target.width, target.height);
  gl.uniform2f(u.u_uvScale, mapping.scale[0], mapping.scale[1]);
  gl.uniform2f(u.u_uvOffset, mapping.offset[0], mapping.offset[1]);
  gl.uniform1f(u.u_radius, params.radius);
  const shape = params.shape ?? null;
  const count = shape ? shape.rects.length : 0;
  gl.uniform1i(u.u_count, count);
  if (shape) {
    const rects = (shapeRects ??= new Float32Array(MAX_SHAPE_RECTS * 4));
    const radii = (shapeRadii ??= new Float32Array(MAX_SHAPE_RECTS));
    shape.rects.forEach((shapeRect, index) => {
      rects.set([shapeRect.x, shapeRect.y, shapeRect.w, shapeRect.h], index * 4);
      radii[index] = shapeRect.r;
    });
    gl.uniform4fv(u.u_rects, rects);
    gl.uniform1fv(u.u_radii, radii);
    gl.uniform1f(u.u_k, shape.k);
    const bridges = (shapeBridges ??= new Float32Array(MAX_SHAPE_RECTS * 8));
    const bridgeRadii = (shapeBridgeRadii ??= new Float32Array(MAX_SHAPE_RECTS * 2));
    shape.bridges.forEach((box, index) => {
      bridges.set([box.x, box.y, box.w, box.h], index * 4);
      bridgeRadii[index] = box.r;
    });
    gl.uniform1i(u.u_bridgeCount, shape.bridges.length);
    gl.uniform4fv(u.u_bridges, bridges);
    gl.uniform4fv(u.u_bridgeRadii, bridgeRadii);
  }
  gl.uniform1f(u.u_depth, Math.max(1, Math.min(material.depth, Math.min(rect.width, rect.height) / 2)));
  gl.uniform1f(u.u_shift, material.shift);
  gl.uniform1f(u.u_blur, material.blur);
  gl.uniform1f(u.u_lod, Math.log2(Math.max(1, material.blur * texelsPerPx * 0.5)));
  gl.uniform1f(u.u_sat, material.saturate);
  gl.uniform1f(u.u_bright, material.brightness);
  gl.uniform4f(u.u_tint, material.tint[0], material.tint[1], material.tint[2], material.tint[3]);
  const under = rec.under;
  const colour = under?.color ?? [0, 0, 0, 0];
  gl.uniform4f(u.u_under, colour[0]!, colour[1]!, colour[2]!, colour[3]!);
  gl.uniform4f(u.u_underBox, under?.box.x ?? 0, under?.box.y ?? 0, under?.box.width ?? 0, under?.box.height ?? 0);
  gl.uniform1f(u.u_underRadius, under?.radius ?? 0);
  const tail = params.tail;
  // Height 0 is no tail: the shader then runs the same rounded box as before.
  if (tail) gl.uniform4f(u.u_tail, TAIL_SIDES.indexOf(tail.side), tail.offset, tail.width, tail.height);
  else gl.uniform4f(u.u_tail, 0, 0, 0, 0);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  // Copy right after drawing, in the same task: the drawing buffer is still valid then. GL's origin is bottom left.
  context.clearRect(0, 0, width, height);
  context.drawImage(canvas, 0, canvas.height - height, width, height, 0, 0, width, height);
  rec.dirty = false;
  // Only now the surface shows its canvas: the pixels are there.
  rec.canvas.hidden = false;
}

/** Deletes the textures of scopes that were cleared, and of scopes with no surface in GL (uploaded again when one returns). */
function sweepTextures(current: World, gl: WebGL2RenderingContext): void {
  const used = new Set<BackdropEntry>();
  for (const rec of current.recs.values()) if (rec.mode === 'gl' && rec.entry) used.add(rec.entry);
  for (const [entry, byKind] of current.textures) {
    const active = isBackdropActive(entry);
    if (active && used.has(entry)) continue;
    for (const tex of Object.values(byKind)) gl.deleteTexture(tex.texture);
    current.textures.delete(entry);
    if (!active) current.targets.delete(entry);
  }
}

function endFrame(): void {
  const current = world;
  if (!current) return;
  current.frameId++;
  resolveMaterials(current);
  reconcile(true);
  if (world !== current) return;
  const { gl: shared, resources } = current;
  if (!shared || !resources || isSharedGlLost()) return;
  sweepTextures(current, shared.gl);
  if (current.glCount === 0) return;
  // GL surfaces follow their backdrop element (and a live source) every frame while they exist.
  requestFrame(current.tracker);
  const all = current.allDirty;
  current.allDirty = false;
  for (const rec of current.recs.values()) {
    const { entry } = rec;
    const target = entry ? current.targets.get(entry) : undefined;
    const kind = sourceKind(rec);
    if (rec.mode !== 'gl' || !entry || !target || !kind) continue;
    const tex = ensureTexture(current, shared, entry, kind, target);
    if (!tex) {
      // The scope cannot be a texture: this and every surface under it go to CSS in this same frame.
      reconcile(false);
      continue;
    }
    if (all || rec.dirty || tex.uploadedFrame === current.frameId) draw(shared, resources, rec, tex, target);
  }
}

// ---------------------------------------------------------------------------
// The renderer

function createWorld(): World {
  const created: World = {
    recs: new Map(),
    byHost: new Map(),
    unsubscribe: [],
    glCount: 0,
    gl: undefined,
    resources: undefined,
    targets: new Map(),
    textures: new Map(),
    failures: new WeakMap(),
    maxTexture: undefined,
    htmlSupported: undefined,
    frameId: 0,
    allDirty: true,
    tracker: {
      read() {
        // Layout reads only: where each scope's backdrop sits (its element, or the viewport), and where surfaces that just entered GL are.
        const next = new Map<BackdropEntry, Box>();
        for (const rec of created.recs.values()) {
          const entry = (rec.entry = findBackdrop(rec.host));
          if (!entry || next.has(entry)) continue;
          const box = entry.element?.getBoundingClientRect();
          next.set(
            entry,
            box
              ? { x: box.x, y: box.y, width: box.width, height: box.height }
              : { x: 0, y: 0, width: globalThis.innerWidth, height: globalThis.innerHeight },
          );
        }
        for (const [entry, box] of next) {
          const old = created.targets.get(entry);
          if (old && old.x === box.x && old.y === box.y && old.width === box.width && old.height === box.height) continue;
          for (const rec of created.recs.values()) if (rec.entry === entry) rec.dirty = true;
        }
        created.targets = next;
        for (const rec of created.recs.values()) {
          if (!rec.needsMeasure) continue;
          rec.needsMeasure = false;
          rec.rect = rec.host.getBoundingClientRect();
          rec.dirty = true;
        }
        // Every surface, not only those in GL: one that is promoted in `endFrame` is drawn in that same frame.
        for (const rec of created.recs.values()) readUnder(rec);
      },
      write() {
        // Keeps the loop going while GL surfaces exist, so a moving backdrop element is followed.
        if (world === created && created.glCount > 0) requestFrame(created.tracker);
        return webglRenderer;
      },
    },
  };
  created.unsubscribe.push(
    // Lets the auto-pick helper ask whether a surface really draws with WebGL, without importing this renderer.
    setWebglModeProbe(getWebglSurfaceMode),
    onConfigChange(() => {
      reconcile(false);
      requestFrame(created.tracker);
    }),
    onBackdropChange(() => {
      created.allDirty = true;
      reconcile(false);
      requestFrame(created.tracker);
    }),
  );
  return created;
}

function teardown(current: World): void {
  if (world === current) world = undefined;
  cancelFrame(current.tracker);
  for (const off of current.unsubscribe) off();
  current.unsubscribe = [];
  releaseSharedGl();
}

/**
 * The WebGL renderer: one shared offscreen WebGL canvas draws every surface (refraction near the rim, blur,
 * saturation, tint) over the backdrop declared with `setGlassBackdrop` or `<glass-backdrop>` (D: G10-a), and copies
 * each surface's pixels into a canvas inside that surface. A surface without a usable backdrop silently uses CSS.
 * Nothing registers on import: the app calls `registerRenderer(webglRenderer)` (D: Q24).
 */
export const webglRenderer: GlassRenderer = {
  name: 'webgl',
  styles: css`
    ${cssRenderer.styles ?? css``}
    .glass {
      color: var(--_glass-tint, var(--glass-material-tint));
    }
    .glass canvas {
      position: absolute;
      inset: 0;
      inline-size: 100%;
      block-size: 100%;
      border-radius: inherit;
    }
    .glass canvas[hidden] {
      display: none;
    }
    /* A shaped surface: the shader's mask is the outline, so the canvas has no corner radius of its own. */
    .glass.shaped canvas {
      border-radius: 0;
    }
    /* While the canvas is not shown (before its first frame, or paused) the dim and the glow have nothing to sit on. */
    .glass canvas[hidden] ~ .dim,
    .glass canvas[hidden] ~ .glow {
      display: none;
    }
  `,

  probe: probeWebgl2,

  /** True while a surface is drawn with WebGL: it follows the backdrop and the surface's movement frame by frame. */
  get everyFrame(): boolean {
    return (world?.glCount ?? 0) > 0;
  },

  attach(surface: GlassSurfaceHandle): void {
    const current = (world ??= createWorld());
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    const rim = document.createElement('div');
    rim.className = 'rim';
    const [dim, glow] = createDimAndGlow();
    const rec: Rec = {
      handle: surface,
      host: surface.host,
      canvas,
      rim,
      dim,
      glow,
      context: canvas.getContext('2d'),
      mode: 'css',
      // Set below from the shared observer: `undefined` until it reports, `true` without an observer.
      inView: undefined,
      unobserve: () => {},
      entry: null,
      rect: null,
      params: null,
      material: null,
      materialKey: '',
      under: null,
      styleDirty: true,
      needsMeasure: false,
      dirty: true,
    };
    current.recs.set(surface, rec);
    current.byHost.set(surface.host, rec);
    // Every surface starts in CSS: it is the floor, and nothing is wrong while the first measurements are made.
    cssRenderer.attach(surface);
    // The shared observer (`root: null`, a margin of `IN_VIEW_MARGIN`) makes surfaces warm up before they scroll in.
    rec.unobserve = observeInView(
      surface.host,
      (inView, entry) => {
        rec.inView = inView;
        // The rect the surface last reported may be from before it scrolled; this one is from the same moment as the entry.
        rec.rect = entry.boundingClientRect;
        rec.dirty = true;
      },
      () => {
        reconcile(false);
        requestFrame(current.tracker);
      },
    );
    rec.inView = getInView(surface.host);
    requestFrame(current.tracker);
  },

  update(surface: GlassSurfaceHandle, rect: DOMRectReadOnly, params: GlassSurfaceParams): void {
    const rec = world?.recs.get(surface);
    if (!rec) return;
    cssRenderer.update(surface, rect, params);
    // Everything `readMaterial` depends on: the level (blur, tint, refraction), the two modes, a custom tint and the scheme.
    const key = `${params.tint}|${params.dark}|${params.level}|${params.reducedTransparency}|${params.moreContrast}`;
    if (key !== rec.materialKey) {
      rec.materialKey = key;
      rec.styleDirty = true;
    }
    const old = rec.rect;
    const oldParams = rec.params;
    if (
      !old ||
      !oldParams ||
      old.x !== rect.x ||
      old.y !== rect.y ||
      old.width !== rect.width ||
      old.height !== rect.height ||
      oldParams.radius !== params.radius ||
      oldParams.dpr !== params.dpr ||
      (oldParams.shape?.key ?? null) !== ((getShapeSupport() ? params.shape : null)?.key ?? null) ||
      !sameTail(oldParams.tail, params.tail)
    ) {
      rec.dirty = true;
    }
    rec.rect = rect;
    // Without shape support (no group on the page) the shape is ignored, as the css part does: the plain surface.
    rec.params = params.shape && !getShapeSupport() ? { ...params, shape: null } : params;
  },

  detach(surface: GlassSurfaceHandle): void {
    const current = world;
    const rec = current?.recs.get(surface);
    if (!current || !rec) return;
    rec.unobserve();
    current.recs.delete(surface);
    current.byHost.delete(rec.host);
    // Clears the layer (canvas, rim, lens), the classes and the custom properties, whatever the mode was.
    cssRenderer.detach(surface);
    if (current.recs.size === 0) {
      current.glCount = 0;
      teardown(current);
      return;
    }
    reconcile(false);
    // A freed slot goes to the next waiting surface in the next frame, where it is drawn at once.
    requestFrame(current.tracker);
  },

  endFrame,
};
