/**
 * FLIP helpers: measure where items are, let the layout change, then play each item from its old place to the new
 * one (First, Last, Invert, Play). The rules of the effect group slide (S01-b), shared so the collection (S15) and
 * the effect group move things the same way.
 *
 * Two levels:
 * - `measure(items)` and `play(items, before, options)`: stateless, for a component that changes the DOM order and
 *   wants the items to morph into place. No state is kept between calls except the slide each item is playing.
 * - `createFlipRecord()`, `planFlip()` and `playPlan()`: the tracked level the effect group uses. A record remembers
 *   where a target was laid out, in the px of a coordinate space the caller defines, and the slide that moves it.
 *
 * A slide is a `translate` animation with `composite: 'add'`, from the old place to 0, with the easing and settle time
 * of a motion token, so the layout position is always the end state and the app's own transforms are kept. A target
 * that the app already moves (a running animation or transition on a transform, offset or margin) is left alone.
 * The motion level decides what plays (Q12): `full` slides, `reduced` crossfades (the item fades in at its new place
 * and a ghost copy fades out at the old one), `none` does nothing, the item is at its new place at once.
 *
 * Nothing here runs at load (D: Q24).
 */
import { parseTranslate } from '../glass/group-cluster';
import type { MotionTokenName } from '../tokens/motion';
import { MOTION_TOKEN_DATA } from '../tokens/motion.generated';
import type { MotionController } from './motion-controller';
import type { MotionKey } from './motion-map';

/** A move below this many px is measuring noise. */
export const FLIP_EPSILON = 0.5;

/** The properties that move an element: a running animation or transition on one of them means the app animates the move. */
const MOVEMENT = /^(translate|transform|scale|rotate|offset|inset|left|top|right|bottom|margin)/i;

/** The part of the motion controller the helpers need: which level applies to a key, and its token. */
export type FlipMotion = Pick<MotionController, 'modeFor' | 'tokenFor'>;

/** The animation plays (or is about to start). A paused or finished one does not move anything. */
export function isPlaying(animation: Animation): boolean {
  return animation.playState === 'running' || animation.pending;
}

/** True when the animation moves the element (a transform, an offset or a margin). Others (a fade) do not count. */
export function movesElement(animation: Animation): boolean {
  if ('transitionProperty' in animation) return MOVEMENT.test((animation as CSSTransition).transitionProperty);
  const keyframes = (animation.effect as KeyframeEffect | null)?.getKeyframes?.() ?? [];
  return keyframes.some((keyframe) => Object.keys(keyframe).some((name) => MOVEMENT.test(name)));
}

/** True when the app itself animates the move of the element: a running animation that is not `own` and moves it. */
export function isMovedByApp(target: Element, own: Animation | null = null): boolean {
  return target.getAnimations().some((animation) => animation !== own && isPlaying(animation) && movesElement(animation));
}

// Tracked level (the effect group)

/** The slide a target has: where it was laid out last, and the animation that is moving it. */
export interface FlipRecord {
  /** Where the target was laid out last, in the px of the caller's coordinate space. */
  x: number;
  y: number;
  /** The layout size of the target when it was last measured. */
  w: number;
  h: number;
  /** False until the first measure: there is no old place to slide from. */
  known: boolean;
  /** The animation that is moving the target now. */
  anim: Animation | null;
  /** The computed `translate` of the target without the animation, in px. */
  under: { x: number; y: number };
}

/** A new, empty record. */
export function createFlipRecord(): FlipRecord {
  return { x: 0, y: 0, w: 0, h: 0, known: false, anim: null, under: { x: 0, y: 0 } };
}

/** The coordinate space places are recorded in: where it starts on screen and its scale (a scaled ancestor). */
export interface FlipOrigin {
  /** Viewport px of the space's origin. */
  readonly x: number;
  readonly y: number;
  /** Screen px per space px. */
  readonly sx: number;
  readonly sy: number;
}

/** One slide to play, made by {@link planFlip}. */
export interface FlipPlan {
  readonly target: HTMLElement;
  readonly record: FlipRecord;
  /** The offset the new slide starts from, relative to the new layout position. */
  readonly fromX: number;
  readonly fromY: number;
  /** How far something drawn with the target (the glass) is shifted this frame so it stays with the content. */
  readonly shiftX: number;
  readonly shiftY: number;
  /** The computed `translate` of the target without a slide. */
  readonly under: { x: number; y: number };
}

/**
 * Measures a target (a layout read), updates its record and returns the slide it needs, or null.
 *
 * Places are recorded in the space of `origin`, so a page scroll or a moving ancestor changes nothing. The slide that is
 * playing right now is taken out of the measure, and a cut-short slide continues from where the target is drawn.
 * `slide` is false for a read that only records places (first layout, scroll, resize, setting change, Reduce Motion, S01-b).
 * A target the app animates itself is recorded and not slid.
 */
export function planFlip(target: HTMLElement, record: FlipRecord, origin: FlipOrigin, slide: boolean): FlipPlan | null {
  const own = record.anim && isPlaying(record.anim) ? record.anim : null;
  if (!own) record.anim = null;
  const rect = target.getBoundingClientRect();
  // Where our own slide has the target right now; the layout position is what is left.
  let ax = 0;
  let ay = 0;
  if (own) {
    const current = parseTranslate(getComputedStyle(target).translate);
    ax = current.x - record.under.x;
    ay = current.y - record.under.y;
  }
  const x = (rect.left - origin.x) / origin.sx - ax;
  const y = (rect.top - origin.y) / origin.sy - ay;
  let plan: FlipPlan | null = null;
  if (slide && record.known && (Math.abs(record.x - x) > FLIP_EPSILON || Math.abs(record.y - y) > FLIP_EPSILON) && !isMovedByApp(target, own)) {
    const dx = record.x - x;
    const dy = record.y - y;
    plan = {
      target,
      record,
      // Continue from where the target is drawn now, so a slide that is cut short starts from its current place.
      fromX: ax + dx,
      fromY: ay + dy,
      shiftX: dx,
      shiftY: dy,
      under: own ? record.under : parseTranslate(getComputedStyle(target).translate),
    };
  }
  record.x = x;
  record.y = y;
  record.w = target.offsetWidth;
  record.h = target.offsetHeight;
  record.known = true;
  return plan;
}

/**
 * Starts the slide of a plan (a write): the target is already at its new place and is animated back from where it was,
 * with the easing and settle time of the token. Returns how far to shift what is drawn with the target, or null when the
 * token is unknown and nothing played.
 */
export function playPlan(plan: FlipPlan, token: MotionTokenName): { x: number; y: number } | null {
  const data = MOTION_TOKEN_DATA[token];
  if (!data) return null;
  plan.record.anim?.cancel();
  plan.record.under = plan.under;
  plan.record.anim = plan.target.animate(
    [{ translate: `${plan.fromX}px ${plan.fromY}px` }, { translate: '0px 0px' }],
    { duration: data.settle * 1000, easing: data.easing, composite: 'add' },
  );
  return { x: plan.shiftX, y: plan.shiftY };
}

// Stateless level (measure, then play)

/** A box in viewport px. */
export interface FlipRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Where items were: their rects in viewport px. */
export type FlipSnapshot = ReadonlyMap<HTMLElement, FlipRect>;

/** The animations each item plays from {@link play}, so the next play can cancel them. Created on first use (Q24). */
let playing: WeakMap<HTMLElement, Animation[]> | undefined;

function stop(item: HTMLElement): void {
  for (const animation of playing?.get(item) ?? []) animation.cancel();
  playing?.delete(item);
}

/**
 * Measures the items (a layout read): their rects in viewport px as drawn now, a slide that is playing included, so a move
 * that interrupts a move continues from where the item is on screen. Call it before the layout changes.
 */
export function measure(items: Iterable<HTMLElement>): FlipSnapshot {
  const rects = new Map<HTMLElement, FlipRect>();
  for (const item of items) {
    const { left, top, width, height } = item.getBoundingClientRect();
    rects.set(item, { left, top, width, height });
  }
  return rects;
}

/** Options of {@link play}. */
export interface FlipPlayOptions {
  /** The motion controller of the component: decides the level (`full`, `reduced`, `none`) and the token of the key. */
  readonly motion: FlipMotion;
  /** The motion key to play with. `morph` by default. */
  readonly key?: MotionKey;
  /**
   * Where the old-place copies of a Reduce Motion crossfade go. By default the parent of the item. Pass an element when the
   * items are slotted with manual assignment (a clone in the light DOM would not be assigned to a slot and so not drawn),
   * for example an element in the shadow root of the component.
   */
  readonly ghostRoot?: Element | ShadowRoot;
}

/**
 * Plays the items from their old rects to where they are now (a layout read, then writes). Call it after the layout changed.
 * Returns the animations it started, so the caller can wait for them or cancel them.
 *
 * - `full`: each item that moved slides from the old place to the new one (a translate, added to the app's own).
 * - `reduced` (Reduce Motion): each item that moved fades in at its new place while a copy of it fades out at the old place.
 * - `none`: nothing plays, the items are at their new place.
 *
 * An item that is new (no old rect), moved less than half a pixel, or is moved by the app's own animation is left alone.
 * Items are measured in viewport px, so only translation is handled: a size change is not animated.
 * Sizes are for the caller to decide: for a first layout, a scroll, a resize or a setting change, do not call `play`.
 */
export function play(items: Iterable<HTMLElement>, before: FlipSnapshot, options: FlipPlayOptions): Animation[] {
  const key = options.key ?? 'morph';
  const mode = options.motion.modeFor(key);
  const list = [...items];
  // Our own slides are taken off first, so the new rects are layout positions. `before` still holds where they were drawn.
  for (const item of list) stop(item);
  if (mode === 'none') return [];
  const token = mode === 'reduced' ? 'fade' : (options.motion.tokenFor(key) as MotionTokenName);
  const data = MOTION_TOKEN_DATA[token];
  if (!data) return [];
  const moved: { item: HTMLElement; from: FlipRect; dx: number; dy: number }[] = [];
  for (const item of list) {
    const from = before.get(item);
    if (!from) continue;
    const to = item.getBoundingClientRect();
    const dx = from.left - to.left;
    const dy = from.top - to.top;
    if (Math.abs(dx) <= FLIP_EPSILON && Math.abs(dy) <= FLIP_EPSILON) continue;
    if (isMovedByApp(item)) continue;
    moved.push({ item, from, dx, dy });
  }
  const timing = { duration: data.settle * 1000, easing: data.easing };
  const started: Animation[] = [];
  for (const { item, from, dx, dy } of moved) {
    const own: Animation[] = [];
    if (mode === 'full') {
      own.push(item.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }], { ...timing, composite: 'add' }));
    } else {
      own.push(item.animate([{ opacity: 0 }, { opacity: 1 }], timing));
      const ghost = oldPlaceCopy(item, from, options.ghostRoot);
      if (ghost) {
        const fade = ghost.animate([{ opacity: 1 }, { opacity: 0 }], timing);
        const remove = (): void => ghost.remove();
        fade.addEventListener('finish', remove);
        fade.addEventListener('cancel', remove);
        own.push(fade);
      }
    }
    (playing ??= new WeakMap()).set(item, own);
    started.push(...own);
  }
  return started;
}

/** A silent, inert copy of the item drawn at its old rect, or null when it cannot be placed. */
function oldPlaceCopy(item: HTMLElement, from: FlipRect, root: Element | ShadowRoot | undefined): HTMLElement | null {
  const parent = root ?? item.parentElement;
  if (!parent) return null;
  const copy = item.cloneNode(true) as HTMLElement;
  copy.removeAttribute('id');
  copy.setAttribute('aria-hidden', 'true');
  copy.inert = true;
  copy.tabIndex = -1;
  const { style } = copy;
  // Absolute, not fixed: a fixed box is placed from the viewport only when no ancestor is transformed. The copy is put at the
  // corner of its containing block first, and that is measured, so the offset is right whatever its ancestors do.
  style.position = 'absolute';
  style.margin = '0';
  style.pointerEvents = 'none';
  style.translate = 'none';
  style.left = '0px';
  style.top = '0px';
  style.width = `${from.width}px`;
  style.height = `${from.height}px`;
  parent.append(copy);
  const origin = copy.getBoundingClientRect();
  style.left = `${from.left - origin.left}px`;
  style.top = `${from.top - origin.top}px`;
  return copy;
}
