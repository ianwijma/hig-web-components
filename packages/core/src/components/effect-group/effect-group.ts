import { html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import type { GlassElementClass } from '../../define';
import { GlassElement } from '../../glass-element';
import { cancelFrame, requestFrame, type FrameClient } from '../../glass/frame-loop';
import {
  findGroup,
  GROUP_ADOPT,
  GROUP_BOX,
  type GroupBoxRect,
  GROUP_CHANGED,
  GROUP_DRAWN,
  GROUP_MARK,
  GROUP_OPT_OUT,
  GROUP_RELEASE,
  GROUP_SHAPE,
  type GroupMember,
} from '../../glass/group-link';
import {
  appearRect,
  type Cluster,
  clusterItems,
  snapCluster,
  type ClusterItem,
  clusterReach,
  type LocalRect,
  nearestWithin,
  parseTranslate,
} from '../../glass/group-cluster';
import { getConnectedSurfaces } from '../../glass/redraw';
import { createShape, type GlassShape } from '../../glass/shape';
import { installShapeSupport } from '../../glass/shape-render';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import type { MotionTokenName } from '../../tokens/motion';
import { MOTION_TOKEN_DATA } from '../../tokens/motion.generated';
import { GlassSurface } from '../surface/surface';
import { effectGroupStyles } from './effect-group.styles';

/** The channel a ghost's spring runs: 0 is the shape not there yet (or gone), 1 is the shape at its own rect. */
const PROGRESS = '--glass-effect-group-progress';

/** A slide or a rect shift below this many px is measuring noise. */
const MOVE_EPSILON = 0.5;
/** Frames in a row without a change before the loop stops (spec 4). */
const IDLE_FRAMES = 2;
/** Reads that still count a membership change, order change or member resize as a reason to slide. */
const ARM_READS = 2;
/** A shape rect smaller than this (px) is not drawn: it has no area yet. */
const MIN_SIZE = 0.5;
/** A member below this opacity is not drawn (the app fades it out; the glass would show as a ghost of nothing). */
const MIN_OPACITY = 0.01;
/** Separates the parts of a merge key. */
const SEP = '\u0001';
/** What the mutation observer watches on the group and on the hosts that fill slots of a member path. */
const MUTATION_OPTIONS: MutationObserverInit = {
  childList: true,
  subtree: true,
  characterData: true,
  attributes: true,
  attributeFilter: ['style', 'class', 'hidden', 'dir'],
};
/** Frames a replaced shape surface or a member waiting for its shape surface stays at most (a surface that never draws must not hold the loop). */
const MAX_WAIT_FRAMES = 30;
/** The properties that move an element: a running animation or transition on one of them on a slide target means the app animates the move. */
const MOVEMENT = /^(translate|transform|scale|rotate|offset|inset|left|top|right|bottom|margin)/i;
/** The properties that fade an element: a running animation or transition on one of them on a fade target means the app fades it. */
const FADING = /^(opacity|all)$/i;
/** Used when the token cannot be read (the group is not styled yet). The same value as the token `--glass-space-effect-group`. */
// glass-allow-value: fallback of the token read, same number as the token (S01-a)
const FALLBACK_SPACING = 16;

/** Numbers of the last frames, for the performance check (test only). */
export interface EffectGroupStats {
  /** Frames the groups ran. */
  frames: number;
  /** Time in the read phases, ms. */
  readMs: number;
  /** Time in the write phases, ms. */
  writeMs: number;
  /** Of the read time: the check for running animations on the member paths, ms. */
  pathMs: number;
}

const stats: EffectGroupStats = { frames: 0, readMs: 0, writeMs: 0, pathMs: 0 };

/** Test only (not exported from `index.ts`): the numbers of the frames all groups ran since `resetEffectGroupStats()`. */
export function getEffectGroupStats(): Readonly<EffectGroupStats> {
  return { ...stats };
}

/** Test only (not exported from `index.ts`): sets the counters of `getEffectGroupStats()` to 0. */
export function resetEffectGroupStats(): void {
  stats.frames = 0;
  stats.readMs = 0;
  stats.writeMs = 0;
  stats.pathMs = 0;
}

/** What a member shows: the three states that decide whether it appears or leaves. */
type Presence = 'new' | 'shown' | 'hidden' | 'clipped';

/** A glass surface the group draws for. */
interface Entry {
  readonly member: GroupMember;
  /** The surface and every flattened ancestor up to the group (slots included). Changes when a slot assignment moves the member. */
  path: readonly Element[];
  /** The flattened child of the group that contains the surface (a slot is looked through): what a slide moves. `null` when there is none. */
  target: HTMLElement | null;
  /** The elements of `path` that clip (`overflow` is not `visible`). Read again when `scrollersStale`. */
  scrollers: Element[];
  scrollersStale: boolean;
  presence: Presence;
  /** The rect last drawn while it was `shown`, in the group's px. */
  last: ClusterItem | null;
  /** What the style says of the member: `visibility` and the opacity of the path. `null` until read; read again on a mutation or an animation. */
  look: { visible: boolean; opacity: number } | null;
  /** The member keeps its own glass until the shape surface that replaces it has drawn (it had drawn its own glass when it joined). */
  waiting: number;
}

/** The slide a target has: where it was laid out last, and the animation that is moving it. */
interface SlideRecord {
  x: number;
  y: number;
  /** The layout size of the target when it was last measured. */
  w: number;
  h: number;
  known: boolean;
  anim: Animation | null;
  /** The computed `translate` of the target without the animation, in px. */
  under: { x: number; y: number };
}

interface SlidePlan {
  readonly target: HTMLElement;
  readonly record: SlideRecord;
  /** The offset the new slide starts from, relative to the new layout position. */
  readonly fromX: number;
  readonly fromY: number;
  /** How far the glass is shifted this frame so it stays with the content (which starts at `from`). */
  readonly shiftX: number;
  readonly shiftY: number;
  readonly under: { x: number; y: number };
}

/** A shape that is appearing or leaving, with the hidden element its spring runs on. */
interface Ghost {
  readonly el: HTMLElement;
  direction: 'in' | 'out';
  /** The rect it leaves from (`out`). An appearing ghost uses the live rect of its member. */
  final: ClusterItem | null;
  /** The member whose rect the shape grows out of, and that rect as last seen. Both `null` for a shape that grows from its centre. */
  neighbour: GroupMember | null;
  neighbourRect: LocalRect | null;
  done: boolean;
}

interface FrameEvent {
  readonly type: 'appear' | 'disappear';
  readonly member: GroupMember;
  readonly final: ClusterItem | null;
  /** An appearing member: the target whose content fades in with the glass, when it may (see `#planFades`). */
  fade?: HTMLElement;
}

interface Shown {
  readonly entry: Entry;
  readonly item: ClusterItem;
}

/** What the read phase hands the write phase. */
interface Frame {
  shown: Shown[];
  events: FrameEvent[];
  slides: SlidePlan[];
  animating: boolean;
  spacing: number;
}

/** A shape surface and what was last written to it. */
interface Slot {
  readonly el: GlassSurface;
  refs: ReadonlySet<unknown>;
  geometry: string;
  quality: 'rest' | 'moving' | null;
  attributes: string;
  /** The shape last handed to the surface. */
  shape: GlassShape | null;
  /** The box last written (or handed over) to the surface, in px. */
  box: GroupBoxRect | null;
}

/** What a shape handed to a shape surface stands for: when it was made (a counter) and the members it draws. */
interface ShapeInfo {
  readonly serial: number;
  refs: ReadonlySet<unknown>;
}

/** A shape surface no cluster uses any more. It stays until the surfaces that took over its members have drawn. */
interface Retiring {
  readonly slot: Slot;
  readonly refs: ReadonlySet<unknown>;
  /** The shape counter when it retired: a replacement must have drawn a shape made after it. */
  readonly since: number;
  frames: number;
}

const round = (value: number): number => Math.round(value * 100) / 100;

/** The animation plays (or is about to start). A paused or finished one does not move anything. */
function isPlaying(animation: Animation): boolean {
  return animation.playState === 'running' || animation.pending;
}

function hasRunningAnimation(element: Element): boolean {
  return element.getAnimations().some(isPlaying);
}

/** True when the animation moves the element (a transform, an offset or a margin). Others (a fade) do not count. */
function movesElement(animation: Animation): boolean {
  if ('transitionProperty' in animation) return MOVEMENT.test((animation as CSSTransition).transitionProperty);
  const keyframes = (animation.effect as KeyframeEffect | null)?.getKeyframes?.() ?? [];
  return keyframes.some((keyframe) => Object.keys(keyframe).some((name) => MOVEMENT.test(name)));
}

/** True when the animation fades the element (an opacity animation or a transition of `opacity`). */
function fadesElement(animation: Animation): boolean {
  if ('transitionProperty' in animation) return FADING.test((animation as CSSTransition).transitionProperty);
  const keyframes = (animation.effect as KeyframeEffect | null)?.getKeyframes?.() ?? [];
  return keyframes.some((keyframe) => 'opacity' in keyframe);
}

/**
 * Merges the glass of the shapes inside it, the way SwiftUI's `GlassEffectContainer` does (S01). Glass surfaces in the default
 * slot (a `glass-button` with `variant="glass"` has one) become members: they stop drawing their own glass, and the group
 * draws one merged shape for every cluster of members that sit within `spacing` of each other. The members keep everything
 * else: focus, hit area, press glow, text, events and ARIA. Layout is the app's: the group is `display: block` and never
 * moves a member.
 *
 * `spacing` is the distance (px) at which two shapes start to merge, Apple's "the larger the spacing, the sooner the
 * effects blend". Unset, it is the token `--glass-space-effect-group` (16px on iOS and macOS). It does not grow with the text
 * scale. Shapes merge only with the same glass level, tint, renderer setting and colour scheme. Inside a group, glass inside
 * glass, popovers and dialogs, and surfaces of a nested group never merge with this group.
 *
 * The group follows its members: when they move (a transition, a drag, a press scale) the glass moves with them. A member that
 * joins or leaves grows out of or shrinks into its neighbour (within the spacing) or its own centre, with `morph`
 * (`spring.smooth`). Members that move because one joined, left, changed order or changed size slide to the new place, so
 * content and glass move together; a move the app animates itself is left alone. The content of an appearing member fades in
 * with the glass (an `opacity` animation, skipped when the app fades or dims that element). Reduce Motion and `motion-morph="none"`
 * show the end at once. Nothing animates on the first layout. An idle group asks for no frames.
 *
 * @example
 * // <glass-effect-group spacing="16" style="display:flex; gap:8px">
 * //   <glass-button variant="glass">Cut</glass-button>
 * //   <glass-button variant="glass">Copy</glass-button>
 * // </glass-effect-group>
 *
 * @tagname glass-effect-group
 *
 * @slot - The members and any other content.
 *
 * @cssprop [--glass-space-effect-group] - The default `spacing` as a length (`px`, `rem`, `em`), read when the group connects and when a setting changes. 16px on iOS and macOS.
 */
export class GlassEffectGroup extends GlassElement {
  static tagName = 'glass-effect-group';

  /** @internal The elements the group draws in its template. `define(GlassEffectGroup)` registers them first (G26-e). */
  static dependencies: readonly GlassElementClass[] = [GlassSurface];

  static override styles = effectGroupStyles;

  /** `morph` runs the ghosts of shapes that appear or leave and the slide of moved members. The progress is movement: Reduce Motion makes it jump. */
  static motion: MotionMap = {
    morph: { token: 'spring.smooth', interruptible: true, movement: [PROGRESS] },
  };

  /** Private (`#`): a public `motion` field would shadow the `motion` setting for frameworks that set properties. */
  readonly #motion = new MotionController(this);

  /**
   * The distance in px at which the glass of two members starts to merge (Apple's `spacing`). Unset (`null`) is the token
   * `--glass-space-effect-group` (16px). The shapes are pulled toward each other from twice this distance, so a group never
   * merges or splits with a jump. A negative or invalid value uses the token.
   */
  @property({ type: Number })
  accessor spacing: number | null = null;

  /** Marks this element as a group for the surfaces that look for one. */
  readonly [GROUP_MARK] = true;

  /**
   * Whether the merged shapes sit on whole device pixels. Off by default: a shape is drawn where its members are measured. A bar whose
   * items are centred (a toolbar) lands on half pixels, where the shape is drawn one pixel off between runs, so it turns this on.
   * @internal
   */
  protected get snapShapes(): boolean {
    return false;
  }

  /**
   * Whether the look of a member (`glass` against `glass-prominent`) is part of the merge key, so a filled item stays its own shape.
   * Off by default: members merge whatever their look. Bars turn it on.
   * @internal
   */
  protected get mergeByLook(): boolean {
    return false;
  }

  readonly #entries = new Map<GroupMember, Entry>();
  /** Members that were released since the last frame. A member that joins again in the same task did not leave. */
  readonly #limbo = new Map<GroupMember, Entry>();
  readonly #ghosts = new Map<GroupMember, Ghost>();
  readonly #slides = new Map<HTMLElement, SlideRecord>();
  /** The opacity animation that fades in the content of an appearing member, by slide target. */
  readonly #fades = new Map<HTMLElement, Animation>();
  readonly #pool: HTMLElement[] = [];
  #slots: Slot[] = [];
  /** Every element of every member's `path`, for the running-animation check. `null` when it must be built again. */
  #pathElements: Set<Element> | null = null;
  #shapes: HTMLElement | null = null;
  #ghostRoot: HTMLElement | null = null;
  #frame: Frame | null = null;
  readonly #client: FrameClient = { read: () => this.#read(), write: () => this.#write() };
  #mutations: MutationObserver | undefined;
  /** Slots of member paths that are listened to for `slotchange`, and the hosts whose light DOM fills them (observed for changes). */
  readonly #watchedSlots = new Set<Element>();
  readonly #watchedHosts = new Set<Element>();
  /** A re-check of the members after a `slotchange` is queued. */
  #slotCheck = false;
  /** Counts the shapes handed to shape surfaces, and what each stands for: a surface has drawn the new glass when `GROUP_DRAWN` is a shape made after the change. */
  #serial = 0;
  readonly #shapeInfo = new WeakMap<GlassShape, ShapeInfo>();
  readonly #retiring: Retiring[] = [];
  /** The style of the members (visibility, opacity) is read again at the next read: a mutation, an animation or a transition ran. */
  #stylesStale = true;
  /** The last frame had something running, so the opacity of a member may be changing: the style is read again. */
  #wasAnimating = false;
  /** The font of the group when last looked at: a font change resizes the members, which is no reason to slide. */
  #lastFont: string | null = null;
  #resizes: ResizeObserver | undefined;
  /** Frames in a row without a change. The loop stops at `IDLE_FRAMES`. */
  #idle = 0;
  /** The geometry changed in the last frame: the next change is part of a movement, so it is drawn coarsely. */
  #wasChanging = false;
  /** The group has laid out once: from now on a member that shows up or goes appears and leaves with a morph. */
  #ready = false;
  /** Reads left that slide a member whose place changed (set by a join, a leave, a DOM change or a member resize). */
  #armed = 0;
  /** A style, class or text change touched a member path: the next read compares the sizes of the slide targets, and arms a slide when one changed. */
  #resizeCheck = false;
  /** The host's layout size at the last read, and whether it had changed since the read before: a host in motion (a width transition, a drag). */
  #hostSize = { w: -1, h: -1 };
  #hostMoving = false;
  /** The next read only records places: a setting change or a window resize moved the members, which is no reason to slide. */
  #quiet = false;
  #tokenSpacing = FALLBACK_SPACING;
  #tokenStale = true;
  readonly #wakeFrame = (): void => this.#wake();
  /** An animation or a transition started or ended somewhere in the group: a member may fade or hide. */
  readonly #onAnimationEvent = (): void => {
    this.#stylesStale = true;
    this.#wake();
  };
  /** A web font finished loading: text, and with it the members, changed size. Nothing moved them in the page. */
  readonly #onFontsLoaded = (): void => {
    this.#quiet = true;
    this.#wake();
  };
  readonly #onResize = (): void => {
    this.#quiet = true;
    this.#wake();
  };

  constructor() {
    super();
    // The shape code the surfaces call for a shape or a member. A page without a group never loads it.
    installShapeSupport();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (typeof MutationObserver !== 'undefined') {
      this.#mutations = new MutationObserver((records) => {
        // A change of the tree can move members or add some. A style or class change on a member or on an element above it can
        // resize it: the resize is seen only after this frame, so the sizes are compared here. A move by `transform` (a drag) is no
        // resize. Any other attribute change only wakes.
        // A text change inside a member can resize it too.
        const paths = this.#allPathElements();
        if (records.some((record) => record.type === 'childList')) this.#armed = ARM_READS;
        else if (records.some((record) => record.type === 'characterData' || (record.type === 'attributes' && paths.has(record.target as Element)))) {
          // Measured in the next read phase: a layout read here would force a layout on every event of a drag that sets `style`.
          this.#resizeCheck = true;
        }
        for (const entry of this.#entries.values()) entry.scrollersStale = true;
        this.#stylesStale = true;
        this.#wake();
      });
      this.#mutations.observe(this, MUTATION_OPTIONS);
    }
    if (typeof ResizeObserver !== 'undefined') {
      this.#lastFont = null;
      this.#resizes = new ResizeObserver((observed) => {
        // Members that resize because the host did (a flex member in a resized pane) or because the text got another size (the font
        // of the group, a font that finished loading) were not changed by the app on purpose: no slide, like a window resize.
        // A member that resizes on its own (its content, its style) can move its neighbours, which then slide.
        const font = this.#fontKey();
        const fontChanged = this.#lastFont !== null && font !== this.#lastFont;
        this.#lastFont = font;
        if (!fontChanged && !observed.some((item) => item.target === this) && observed.some((item) => item.target !== this)) this.#armed = ARM_READS;
        this.#wake();
      });
      this.#resizes.observe(this);
    }
    this.addEventListener('transitionrun', this.#onAnimationEvent, true);
    this.addEventListener('transitionend', this.#onAnimationEvent, true);
    this.addEventListener('transitioncancel', this.#onAnimationEvent, true);
    this.addEventListener('animationstart', this.#onAnimationEvent, true);
    this.addEventListener('animationend', this.#onAnimationEvent, true);
    this.addEventListener('animationcancel', this.#onAnimationEvent, true);
    this.addEventListener('scroll', this.#wakeFrame, true);
    document.fonts?.addEventListener('loadingdone', this.#onFontsLoaded);
    window.addEventListener('resize', this.#onResize, { passive: true });
    // A slot inside the group (a component that renders `<glass-effect-group><slot></slot></glass-effect-group>`) was reassigned.
    this.addEventListener('slotchange', this.#onSlotChange);
    // Surfaces that connected before this element was defined or attached look for a group only once, when they connect.
    // Switching their opt-out makes them look again; the ones that belong to this group call `GROUP_ADOPT` from there.
    this.#adoptConnectedSurfaces();
    this.#wake();
  }

  override disconnectedCallback(): void {
    this.#mutations?.disconnect();
    this.#mutations = undefined;
    this.#resizes?.disconnect();
    this.#resizes = undefined;
    for (const type of ['transitionrun', 'transitionend', 'transitioncancel', 'animationstart', 'animationend', 'animationcancel']) {
      this.removeEventListener(type, this.#onAnimationEvent, true);
    }
    this.removeEventListener('scroll', this.#wakeFrame, true);
    document.fonts?.removeEventListener('loadingdone', this.#onFontsLoaded);
    window.removeEventListener('resize', this.#onResize);
    this.removeEventListener('slotchange', this.#onSlotChange);
    for (const slot of this.#watchedSlots) slot.removeEventListener('slotchange', this.#onSlotChange);
    this.#watchedSlots.clear();
    this.#watchedHosts.clear();
    cancelFrame(this.#client);
    this.#frame = null;
    for (const record of this.#slides.values()) record.anim?.cancel();
    this.#slides.clear();
    for (const fade of this.#fades.values()) fade.cancel();
    this.#fades.clear();
    // Members in the light DOM of this element disconnect on their own and call `GROUP_RELEASE`. Members slotted through a component
    // stay connected: they are released here, and one that is still connected looks for a group again (an outer one, or none, and then draws itself).
    const members = [...this.#entries.keys()];
    this.#entries.clear();
    this.#limbo.clear();
    for (const member of members) {
      const surface = member.host as GlassSurface;
      surface[GROUP_OPT_OUT] = true;
      surface[GROUP_OPT_OUT] = false;
    }
    // The hidden elements of the ghosts go back to the pool, so a group that is taken out and put back again does not leave them behind.
    for (const ghost of this.#ghosts.values()) this.#pool.push(ghost.el);
    this.#ghosts.clear();
    this.#pathElements = null;
    for (const retired of this.#retiring) retired.slot.el.remove();
    this.#retiring.length = 0;
    this.#stylesStale = true;
    this.#wasAnimating = false;
    this.#ready = false;
    this.#armed = 0;
    this.#resizeCheck = false;
    this.#hostSize = { w: -1, h: -1 };
    this.#hostMoving = false;
    this.#idle = 0;
    super.disconnectedCallback();
  }

  protected override render(): TemplateResult {
    return html`<div class="shapes" aria-hidden="true"></div>
      <div class="ghosts" aria-hidden="true"></div>
      <slot></slot>`;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (changed.has('spacing')) this.#wake();
  }

  protected override configChanged(): void {
    super.configChanged();
    // The platform, the text scale and the token can change: the members move, but nothing moved them in the page.
    this.#tokenStale = true;
    this.#quiet = true;
    this.#wake();
  }

  protected override settingAttributeChanged(): void {
    super.settingAttributeChanged();
    this.#tokenStale = true;
    this.#quiet = true;
    this.#wake();
  }

  /** @internal A glass surface in the group's light DOM (or inside a member's shadow root) joined: it draws only its press glow from now on. */
  [GROUP_ADOPT](member: GroupMember, path: readonly Element[]): void {
    if (this.#entries.has(member)) return;
    const earlier = this.#limbo.get(member);
    this.#limbo.delete(member);
    const entry: Entry = {
      member,
      path,
      target: this.#slideTarget(path),
      scrollers: [],
      scrollersStale: true,
      // A member that left and joined again in the same task keeps its state: it did not leave.
      presence: earlier?.presence ?? 'new',
      last: earlier?.last ?? null,
      look: null,
      waiting: 0,
    };
    this.#entries.set(member, entry);
    this.#pathElements = null;
    this.#watchPath(path);
    this.#resizes?.observe(member.host);
    this.#armed = ARM_READS;
    // A member that already shows its own glass keeps it until the shape surface that replaces it has drawn (no frame without glass).
    if (member.hasOwnGlass()) entry.waiting = 1;
    else member.setGrouped(true);
    this.#wake();
  }

  /** @internal A glass surface left the group (disconnected, opted out, or got a shape of its own). It draws its own glass again. */
  [GROUP_RELEASE](member: GroupMember): void {
    const entry = this.#entries.get(member);
    if (!entry) return;
    this.#entries.delete(member);
    this.#limbo.set(member, entry);
    this.#pathElements = null;
    this.#resizes?.unobserve(member.host);
    this.#syncWatched();
    this.#armed = ARM_READS;
    this.#wake();
  }

  /** @internal A member's look changed (pressed, level, tint, radius, renderer setting, colour scheme): measure again. */
  [GROUP_CHANGED](member: GroupMember): void {
    if (this.#entries.has(member)) this.#wake();
  }

  /**
   * The element that a slide moves: the top of the path (its flattened parent is the group). A `slot` is `display: contents` and
   * cannot move, so it is looked through to the element assigned to it (nested slots too).
   */
  #slideTarget(path: readonly Element[]): HTMLElement | null {
    for (let index = path.length - 1; index >= 0; index--) {
      const element = path[index]!;
      if (element.localName === 'slot') continue;
      return element instanceof HTMLElement ? element : null;
    }
    return null;
  }

  /**
   * Watches what can move a member without the group's own tree changing: a slot of the path (reassigned, or children added to or
   * removed from the host that fills it) listens for `slotchange`, and the light DOM of its host is observed too.
   */
  #watchPath(path: readonly Element[]): void {
    for (const element of path) {
      if (element.localName !== 'slot' || this.#watchedSlots.has(element)) continue;
      this.#watchedSlots.add(element);
      element.addEventListener('slotchange', this.#onSlotChange);
      const host = this.#fillingHost(element);
      if (host && !this.#watchedHosts.has(host)) {
        this.#watchedHosts.add(host);
        this.#mutations?.observe(host, MUTATION_OPTIONS);
      }
    }
  }

  /** The host whose light DOM fills the slot, when it is outside this group (the group's own subtree is observed anyway). */
  #fillingHost(slot: Element): Element | null {
    const host = (slot.getRootNode() as ShadowRoot).host as Element | undefined;
    return host && host !== this && !this.contains(host) ? host : null;
  }

  /**
   * Drops the slot listeners and host observers that no member path needs any more (after a release or a changed path): a mutation
   * in the light DOM of a host whose members left must not arm a slide. A `MutationObserver` cannot unobserve one target, so it is
   * built again from the group and the hosts that are still needed.
   */
  #syncWatched(): void {
    if (this.#watchedSlots.size === 0) return;
    const slots = new Set<Element>();
    const hosts = new Set<Element>();
    for (const entry of this.#entries.values()) {
      for (const element of entry.path) {
        if (element.localName !== 'slot') continue;
        slots.add(element);
        const host = this.#fillingHost(element);
        if (host) hosts.add(host);
      }
    }
    for (const slot of [...this.#watchedSlots]) {
      if (slots.has(slot)) continue;
      slot.removeEventListener('slotchange', this.#onSlotChange);
      this.#watchedSlots.delete(slot);
    }
    let stale = false;
    for (const host of [...this.#watchedHosts]) {
      if (hosts.has(host)) continue;
      this.#watchedHosts.delete(host);
      stale = true;
    }
    if (stale && this.#mutations) {
      this.#mutations.takeRecords();
      this.#mutations.disconnect();
      this.#mutations.observe(this, MUTATION_OPTIONS);
      for (const host of this.#watchedHosts) this.#mutations.observe(host, MUTATION_OPTIONS);
    }
  }

  /** The assignment of a slot changed: members may have moved in or out of the group, or to another path. Re-checked once per task. */
  readonly #onSlotChange = (): void => {
    if (this.#slotCheck) return;
    this.#slotCheck = true;
    queueMicrotask(() => {
      this.#slotCheck = false;
      if (!this.isConnected) return;
      this.#recheckMembers();
    });
  };

  /**
   * Finds the members whose flattened path changed (a slot moved them): one that is now in another group, or none, is released (the
   * surface looks for its group again); one that stays gets its new path. Then looks for surfaces that were moved into this group.
   */
  #recheckMembers(): void {
    for (const entry of [...this.#entries.values()]) {
      const found = findGroup(entry.member.host);
      if (found && found.group === (this as unknown)) {
        if (found.path.length === entry.path.length && found.path.every((element, index) => element === entry.path[index])) continue;
        entry.path = found.path;
        entry.target = this.#slideTarget(found.path);
        entry.scrollersStale = true;
        this.#pathElements = null;
        this.#watchPath(found.path);
        this.#armed = ARM_READS;
        continue;
      }
      // Leaves, and joins the group it is in now (or none): the same switch as an opt-out toggle.
      const surface = entry.member.host as GlassSurface;
      surface[GROUP_OPT_OUT] = true;
      surface[GROUP_OPT_OUT] = false;
    }
    this.#syncWatched();
    this.#adoptConnectedSurfaces();
    this.#wake();
  }

  /** Surfaces that connected before this element was defined or attached, or that a slot moved into it, look for a group only when they connect. Switching their opt-out makes them look again. */
  #adoptConnectedSurfaces(): void {
    const members = new Set<HTMLElement>();
    for (const member of this.#entries.keys()) members.add(member.host);
    for (const element of getConnectedSurfaces()) {
      if (members.has(element as HTMLElement)) continue;
      if (findGroup(element as HTMLElement)?.group !== (this as unknown)) continue;
      const surface = element as GlassSurface;
      surface[GROUP_OPT_OUT] = true;
      surface[GROUP_OPT_OUT] = false;
    }
  }

  /** Every element of every member's `path` (the surfaces and their ancestors up to the group). Built again after a join or a leave. */
  #allPathElements(): Set<Element> {
    return (this.#pathElements ??= new Set([...this.#entries.values()].flatMap((entry) => entry.path)));
  }

  /** True when a slide target has another layout size than when it was last measured. */
  #targetResized(): boolean {
    for (const [target, record] of this.#slides) {
      if (target.offsetWidth !== record.w || target.offsetHeight !== record.h) return true;
    }
    return false;
  }

  /** The font of the group as one string: when it changes, the members change size with the text. */
  #fontKey(): string {
    const style = getComputedStyle(this);
    return `${style.fontSize}|${style.fontFamily}|${style.fontWeight}|${style.letterSpacing}|${style.lineHeight}`;
  }

  #wake(): void {
    this.#idle = 0;
    if (this.isConnected) requestFrame(this.#client);
  }

  /** The `spacing` in px: the property, else the token. */
  #effectiveSpacing(): number {
    const own = this.spacing;
    return own !== null && own !== undefined && Number.isFinite(own) && own >= 0 ? own : this.#tokenSpacing;
  }

  /** Read phase: layout reads only. Measures the host and every member, finds who appears or leaves and who must slide. */
  #read(): void {
    const started = performance.now();
    this.#frame = null;
    const shapes = (this.#shapes ??= this.renderRoot.querySelector<HTMLElement>('.shapes'));
    this.#ghostRoot ??= this.renderRoot.querySelector<HTMLElement>('.ghosts');
    if (!shapes || !customElements.get('glass-surface')) {
      // The first render has not run yet (or the surface is not defined): ask again, no work to measure.
      if (this.isConnected) {
        if (!customElements.get('glass-surface')) void customElements.whenDefined('glass-surface').then(this.#wakeFrame);
        else requestFrame(this.#client);
      }
      return;
    }
    if (this.#tokenStale) {
      this.#tokenStale = false;
      // A length in `rem` or `em` (or `calc()`) is resolved by the browser on a probe that takes its size from the token.
      const probe = document.createElement('div');
      probe.style.position = 'absolute';
      probe.style.visibility = 'hidden';
      probe.style.inlineSize = 'var(--glass-space-effect-group)';
      shapes.append(probe);
      const token = Number.parseFloat(getComputedStyle(probe).inlineSize);
      probe.remove();
      const defined = getComputedStyle(this).getPropertyValue('--glass-space-effect-group').trim() !== '';
      this.#tokenSpacing = defined && Number.isFinite(token) && token >= 0 ? token : FALLBACK_SPACING;
    }
    const hostRect = this.getBoundingClientRect();
    // The group (or an ancestor, a tab panel) is `display: none`: every member is hidden. Its return is a first layout, not a join:
    // nothing morphs in and no content fades.
    // (`getClientRects()` is empty only without a box; a shrink-wrapped group whose last member left still has one.)
    if (hostRect.width === 0 && hostRect.height === 0 && this.getClientRects().length === 0) this.#ready = false;
    // The group's own px: a scaled host (a transform above it) scales the shapes with it, so everything is divided back.
    const sx = this.offsetWidth > 0 ? hostRect.width / this.offsetWidth || 1 : 1;
    const sy = this.offsetHeight > 0 ? hostRect.height / this.offsetHeight || 1 : 1;
    // The shapes sit in the host's shadow root, in an absolute box that scrolls with the content when the host scrolls itself
    // (`overflow: auto`, also RTL, where `scrollLeft` is 0 or negative): the origin is where the content starts, not the padding box.
    const originX = hostRect.left + (this.clientLeft - this.scrollLeft) * sx;
    const originY = hostRect.top + (this.clientTop - this.scrollTop) * sy;
    const frame: Frame = { shown: [], events: [], slides: [], animating: false, spacing: this.#effectiveSpacing() };

    // A member that changed its own size (a style, class or text change since the last read) can move its neighbours: they slide.
    // A host that is in motion (it changed its size in this read and in the read before: a width transition, a drag) resizes its flex
    // members every frame: their change since the last read is the host's, no slide (S01-b). The first step of a host is still checked:
    // a shrink-wrapped host grows with a member that changed its own size.
    const hostW = this.offsetWidth;
    const hostH = this.offsetHeight;
    const hostChanged = this.#hostSize.w >= 0 && (hostW !== this.#hostSize.w || hostH !== this.#hostSize.h);
    const hostInMotion = hostChanged && this.#hostMoving;
    this.#hostMoving = hostChanged;
    this.#hostSize = { w: hostW, h: hostH };
    if (this.#resizeCheck) {
      this.#resizeCheck = false;
      if (!hostInMotion && this.#targetResized()) this.#armed = ARM_READS;
    }
    // A setting change or a window resize moved the members without anything in the page moving them: only record places.
    const quiet = this.#quiet;
    this.#quiet = false;
    if (quiet) this.#armed = 0;
    const armed = this.#armed > 0;
    if (armed) this.#armed--;

    const scrollerBoxes = new Map<Element, { left: number; top: number; right: number; bottom: number }>();
    const scrollerBox = (element: Element) => {
      let box = scrollerBoxes.get(element);
      if (!box) {
        const rect = element.getBoundingClientRect();
        const width = (element as HTMLElement).offsetWidth;
        const height = (element as HTMLElement).offsetHeight;
        const scaleX = width > 0 ? rect.width / width || 1 : 1;
        const scaleY = height > 0 ? rect.height / height || 1 : 1;
        const left = rect.left + element.clientLeft * scaleX;
        const top = rect.top + element.clientTop * scaleY;
        box = { left, top, right: left + element.clientWidth * scaleX, bottom: top + element.clientHeight * scaleY };
        scrollerBoxes.set(element, box);
      }
      return box;
    };

    // The style of the members (hidden, faded) is read when something could have changed it: a mutation, an animation or a transition
    // started or ended, or one is running. An idle group reads no style.
    const refreshLook = this.#stylesStale || this.#wasAnimating;
    this.#stylesStale = false;

    const mergeByLook = this.mergeByLook;
    for (const entry of this.#entries.values()) {
      if (entry.scrollersStale) {
        entry.scrollersStale = false;
        entry.scrollers = entry.path.filter((element) => {
          const style = getComputedStyle(element);
          return style.overflowX !== 'visible' || style.overflowY !== 'visible';
        });
      }
      if (refreshLook || !entry.look) entry.look = this.#readLook(entry);
      const look = entry.look;
      const rect = entry.member.host.getBoundingClientRect();
      let presence: Presence;
      let item: ClusterItem | null = null;
      if (!(rect.width > 0 && rect.height > 0)) {
        presence = 'hidden';
      } else if (!look.visible || look.opacity < MIN_OPACITY) {
        // `visibility: hidden` and opacity 0 are not drawn, and do not morph (the app hides and fades them itself).
        presence = 'clipped';
      } else {
        let { left, top, right, bottom } = rect;
        for (const scroller of entry.scrollers) {
          const box = scrollerBox(scroller);
          left = Math.max(left, box.left);
          top = Math.max(top, box.top);
          right = Math.min(right, box.right);
          bottom = Math.min(bottom, box.bottom);
        }
        if (right - left < MIN_SIZE || bottom - top < MIN_SIZE) {
          presence = 'clipped';
        } else {
          presence = 'shown';
          const info = entry.member.memberInfo();
          const w = (right - left) / sx;
          const h = (bottom - top) / sy;
          item = {
            x: (left - originX) / sx,
            y: (top - originY) / sy,
            w,
            h,
            r: Math.min(info.radius, w / 2, h / 2),
            // The opacity is part of the key: only members that fade the same way merge, and the shape surface gets that opacity.
            key: [info.renderer, info.level, info.tint ?? '', info.dark ? '1' : '0', String(Math.round(look.opacity * 100) / 100), ...(mergeByLook ? [info.look] : [])].join(SEP),
          };
        }
      }
      if (presence === 'shown' && item) {
        // Laid out for the first time, or back from `display: none`: it appears. Back from a scroller clip: it is just there.
        if ((entry.presence === 'new' || entry.presence === 'hidden') && this.#ready) {
          frame.events.push({ type: 'appear', member: entry.member, final: item });
        }
        entry.last = item;
        frame.shown.push({ entry, item });
      } else if (presence === 'hidden' && entry.presence === 'shown' && entry.last && this.#ready) {
        frame.events.push({ type: 'disappear', member: entry.member, final: entry.last });
      }
      entry.presence = presence;
    }
    // Members that left: a shape that was drawn shrinks away. One that joined again in the same task was moved, and never got here.
    for (const [member, entry] of this.#limbo) {
      if (entry.presence === 'shown' && entry.last && this.#ready) frame.events.push({ type: 'disappear', member, final: entry.last });
    }
    this.#limbo.clear();

    this.#planSlides(frame, armed && this.#ready, originX, originY, sx, sy);
    this.#planFades(frame);

    // What keeps the loop going: a spring, a ghost, or a running animation on the surface or any ancestor up to the group.
    const pathStarted = performance.now();
    frame.animating = this.#ghosts.size > 0 || this.#motion.isRunning('morph');
    if (!frame.animating) {
      for (const element of this.#allPathElements()) {
        if (hasRunningAnimation(element)) {
          frame.animating = true;
          break;
        }
      }
    }
    stats.pathMs += performance.now() - pathStarted;
    this.#wasAnimating = frame.animating;
    this.#frame = frame;
    stats.readMs += performance.now() - started;
  }

  /**
   * What the style says of a member: `visibility` of the member (it inherits, so an ancestor up to the group counts) and the opacity
   * of every element of its path multiplied (a slot has no box and no opacity). Style reads: only on a mutation or an animation.
   */
  #readLook(entry: Entry): { visible: boolean; opacity: number } {
    const visible = getComputedStyle(entry.member.host).visibility !== 'hidden';
    let opacity = 1;
    for (const element of entry.path) {
      // The fade-in the group runs itself on the content of an appearing member is no reason to hide or fade the glass.
      if (element.localName === 'slot' || this.#fades.has(element as HTMLElement)) continue;
      const value = Number(getComputedStyle(element).opacity);
      if (Number.isFinite(value)) opacity *= Math.min(Math.max(value, 0), 1);
    }
    return { visible, opacity };
  }

  /**
   * Finds the members that must slide (S01-b): their place changed because one joined, left, changed order or changed size.
   * Places are recorded in the group's px, so a page scroll or a moving group changes nothing. A target the app already animates is left alone.
   */
  #planSlides(frame: Frame, slide: boolean, originX: number, originY: number, sx: number, sy: number): void {
    const targets = new Set<HTMLElement>();
    for (const entry of this.#entries.values()) if (entry.target) targets.add(entry.target);
    for (const [target, record] of this.#slides) {
      if (targets.has(target)) continue;
      this.#slides.delete(target);
      record.anim?.cancel();
    }
    const mode = this.#motion.modeFor('morph');
    for (const target of targets) {
      let record = this.#slides.get(target);
      if (!record) this.#slides.set(target, (record = { x: 0, y: 0, w: 0, h: 0, known: false, anim: null, under: { x: 0, y: 0 } }));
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
      const x = (rect.left - originX) / sx - ax;
      const y = (rect.top - originY) / sy - ay;
      if (slide && mode === 'full' && record.known && (Math.abs(record.x - x) > MOVE_EPSILON || Math.abs(record.y - y) > MOVE_EPSILON)) {
        const foreign = target.getAnimations().some((animation) => animation !== own && isPlaying(animation) && movesElement(animation));
        if (!foreign) {
          const dx = record.x - x;
          const dy = record.y - y;
          frame.slides.push({
            target,
            record,
            // Continue from where the target is drawn now, so a slide that is cut short starts from its current place.
            fromX: ax + dx,
            fromY: ay + dy,
            shiftX: dx,
            shiftY: dy,
            under: own ? record.under : parseTranslate(getComputedStyle(target).translate),
          });
        }
      }
      record.x = x;
      record.y = y;
      record.w = target.offsetWidth;
      record.h = target.offsetHeight;
      record.known = true;
    }
  }

  /**
   * Finds the appearing members whose content fades in with the glass (the content must not show over the bare background before
   * the glass arrives). The fade is an animation of `opacity` on the slide target, so the app is never fought: no fade when the app
   * fades the target (a running animation or transition of `opacity`) or has it dimmed (computed opacity below 1), when the target
   * also holds a member that is not appearing, and under Reduce Motion or `motion-morph="none"`.
   */
  #planFades(frame: Frame): void {
    if (this.#motion.modeFor('morph') !== 'full') return;
    const appearing = new Set<GroupMember>();
    for (const event of frame.events) if (event.type === 'appear') appearing.add(event.member);
    for (const event of frame.events) {
      if (event.type !== 'appear') continue;
      const target = this.#entries.get(event.member)?.target;
      if (!target) continue;
      const own = this.#fades.get(target);
      if (own && isPlaying(own)) continue;
      let shared = false;
      for (const other of this.#entries.values()) if (other.target === target && !appearing.has(other.member)) shared = true;
      if (shared || getComputedStyle(target).opacity !== '1') continue;
      if (target.getAnimations().some((animation) => animation !== own && isPlaying(animation) && fadesElement(animation))) continue;
      event.fade = target;
    }
  }

  /** Write phase: no layout reads. Slides, ghosts, then the shape surfaces. */
  #write(): null {
    const frame = this.#frame;
    this.#frame = null;
    if (!frame) return null;
    const started = performance.now();

    // The glass starts where the content starts: a member that slides is drawn shifted by the jump it slides back from.
    const shifts = new Map<HTMLElement, { x: number; y: number }>();
    for (const plan of frame.slides) this.#slide(plan, shifts);
    const shown = shifts.size
      ? frame.shown.map(({ entry, item }) => {
          const shift = entry.target ? shifts.get(entry.target) : undefined;
          return shift ? { entry, item: { ...item, x: item.x + shift.x, y: item.y + shift.y } } : { entry, item };
        })
      : frame.shown;

    for (const event of frame.events) this.#ghostEvent(event, shown, frame.spacing);
    this.#dropFinishedGhosts();

    // Every shape the group draws: the shown members (an appearing one at its progress) and the leaving ghosts.
    const reach = clusterReach(frame.spacing);
    const items: ClusterItem[] = [];
    const refs: unknown[] = [];
    const present = new Set<GroupMember>();
    for (const { entry, item } of shown) {
      present.add(entry.member);
      const ghost = this.#ghosts.get(entry.member);
      const rect = ghost?.direction === 'in' ? appearRect(item, this.#neighbourRect(ghost, shown), this.#progress(ghost)) : item;
      if (rect.w < MIN_SIZE || rect.h < MIN_SIZE) continue;
      items.push(rect);
      refs.push(entry.member);
    }
    for (const [member, ghost] of this.#ghosts) {
      if (present.has(member) || ghost.direction !== 'out' || !ghost.final) continue;
      const rect = appearRect(ghost.final, this.#neighbourRect(ghost, shown), this.#progress(ghost));
      if (rect.w < MIN_SIZE || rect.h < MIN_SIZE) continue;
      items.push(rect);
      refs.push(member);
    }

    const snap = this.snapShapes;
    const clusters = clusterItems(items, frame.spacing).map((cluster) => (snap ? snapCluster(cluster, window.devicePixelRatio) : cluster));
    const changed = this.#reconcile(
      clusters,
      clusters.map((cluster) => cluster.items.map((index) => refs[index])),
      reach,
      frame.animating,
    );
    this.#wasChanging = changed;
    if (shown.length > 0) this.#ready = true;
    // Old glass goes only after the new glass has drawn: a member switches to its press glow, a replaced shape surface is dropped.
    const waiting = this.#releaseWaiting();
    const retiring = this.#sweepRetiring();

    // The loop stops after IDLE_FRAMES frames without a change, a spring, a ghost, a running animation or glass waiting for its replacement (spec 4).
    const busy = changed || waiting || retiring || frame.animating || this.#ghosts.size > 0 || this.#motion.isRunning('morph');
    this.#idle = busy ? 0 : this.#idle + 1;
    if (this.#idle < IDLE_FRAMES && this.isConnected) requestFrame(this.#client);
    stats.frames++;
    stats.writeMs += performance.now() - started;
    return null;
  }

  /** The shape a shape surface has drawn, as the group made it (`null` when it has drawn none yet). */
  #drawnInfo(slot: Slot): ShapeInfo | null {
    const shape = slot.el[GROUP_DRAWN];
    return (shape && this.#shapeInfo.get(shape)) || null;
  }

  /**
   * A member that showed its own glass when it joined switches to its press glow once a shape surface has drawn a shape that holds
   * it. Returns whether any member still waits (the loop goes on). A member that gets no shape (not shown) or waits for
   * `MAX_WAIT_FRAMES` switches at once.
   */
  #releaseWaiting(): boolean {
    let pending = false;
    for (const entry of this.#entries.values()) {
      if (entry.waiting === 0) continue;
      const covered = entry.presence !== 'shown' || this.#slots.some((slot) => this.#drawnInfo(slot)?.refs.has(entry.member));
      if (covered || ++entry.waiting > MAX_WAIT_FRAMES) {
        entry.waiting = 0;
        entry.member.setGrouped(true);
      } else {
        pending = true;
      }
    }
    return pending;
  }

  /**
   * Drops the shape surfaces that were replaced once every surface that took over their members has drawn a shape made after the
   * change (the old one keeps drawing until then, so there is no frame without glass). Returns whether any is left.
   */
  #sweepRetiring(): boolean {
    for (let index = this.#retiring.length - 1; index >= 0; index--) {
      const retired = this.#retiring[index]!;
      const heirs = this.#slots.filter((slot) => [...retired.refs].some((ref) => slot.refs.has(ref)));
      const drawn = heirs.every((slot) => (this.#drawnInfo(slot)?.serial ?? 0) > retired.since);
      if (drawn || ++retired.frames > MAX_WAIT_FRAMES) {
        retired.slot.el.remove();
        this.#retiring.splice(index, 1);
      }
    }
    return this.#retiring.length > 0;
  }

  /** Starts one slide: the target jumped to its new place and is animated back from where it was (token easing, no hard-coded time). */
  #slide(plan: SlidePlan, shifts: Map<HTMLElement, { x: number; y: number }>): void {
    const data = MOTION_TOKEN_DATA[this.#motion.tokenFor('morph') as MotionTokenName];
    if (!data) return;
    plan.record.anim?.cancel();
    plan.record.under = plan.under;
    plan.record.anim = plan.target.animate(
      [{ translate: `${plan.fromX}px ${plan.fromY}px` }, { translate: '0px 0px' }],
      { duration: data.settle * 1000, easing: data.easing, composite: 'add' },
    );
    shifts.set(plan.target, { x: plan.shiftX, y: plan.shiftY });
  }

  /** Fades the content of an appearing member in over the settle time of `morph`, the same as the glass spring (token easing, no hard-coded time). */
  #fadeIn(target: HTMLElement): void {
    const data = MOTION_TOKEN_DATA[this.#motion.tokenFor('morph') as MotionTokenName];
    if (!data) return;
    this.#stopFade(target);
    const fade = target.animate([{ opacity: 0 }, { opacity: 1 }], { duration: data.settle * 1000, easing: data.easing });
    this.#fades.set(target, fade);
    void fade.finished.then(
      () => {
        if (this.#fades.get(target) === fade) this.#fades.delete(target);
      },
      () => undefined,
    );
  }

  /** Stops the fade-in of a target (the member leaves again before it ended): its content shows at once. */
  #stopFade(target: HTMLElement | null | undefined): void {
    if (!target) return;
    this.#fades.get(target)?.cancel();
    this.#fades.delete(target);
  }

  /** The 0..1 progress of a ghost's spring. Before the first sample (or without a channel) it is the end of its direction. */
  #progress(ghost: Ghost): number {
    const value = this.#motion.current(PROGRESS, ghost.el);
    return value === undefined ? (ghost.direction === 'in' ? 1 : 0) : Math.min(Math.max(value, 0), 1);
  }

  /** The rect of the neighbour a ghost grows out of or shrinks into: live while it is shown, else the last one seen. */
  #neighbourRect(ghost: Ghost, shown: readonly Shown[]): LocalRect | null {
    if (ghost.neighbour) {
      const live = shown.find((item) => item.entry.member === ghost.neighbour);
      if (live) return (ghost.neighbourRect = live.item);
    }
    return ghost.neighbourRect;
  }

  /** A member appears or leaves: start the ghost's spring, or turn a running one around (its velocity carries over). */
  #ghostEvent(event: FrameEvent, shown: readonly Shown[], spacing: number): void {
    const { member } = event;
    const direction = event.type === 'appear' ? 'in' : 'out';
    if (event.fade) this.#fadeIn(event.fade);
    else if (direction === 'out') this.#stopFade(this.#entries.get(member)?.target);
    let ghost = this.#ghosts.get(member);
    let from: number | undefined;
    if (!ghost) {
      const own = shown.find((item) => item.entry.member === member)?.item ?? event.final;
      const others = shown.filter((item) => item.entry.member !== member);
      const near = own ? nearestWithin(own, others.map((item) => item.item), spacing) : -1;
      ghost = { el: this.#ghostElement(), direction, final: event.final, neighbour: near >= 0 ? others[near]!.entry.member : null, neighbourRect: near >= 0 ? others[near]!.item : null, done: false };
      this.#ghosts.set(member, ghost);
      from = direction === 'in' ? 0 : 1;
    }
    ghost.direction = direction;
    if (direction === 'out') ghost.final = event.final;
    ghost.done = false;
    const target = ghost;
    void this.#motion
      .run('morph', { [PROGRESS]: direction === 'in' ? 1 : 0 }, { target: target.el, ...(from === undefined ? {} : { from: { [PROGRESS]: from } }) })
      .then((completed) => {
        if (!completed || this.#ghosts.get(member) !== target || target.direction !== direction) return;
        target.done = true;
        this.#wake();
      });
  }

  /** A ghost that ran to its end is done: an appearing one is just a member now, a leaving one is gone. */
  #dropFinishedGhosts(): void {
    for (const [member, ghost] of this.#ghosts) {
      if (!ghost.done) continue;
      this.#ghosts.delete(member);
      this.#pool.push(ghost.el);
    }
  }

  #ghostElement(): HTMLElement {
    const element = this.#pool.pop() ?? document.createElement('div');
    if (!element.isConnected) this.#ghostRoot?.append(element);
    return element;
  }

  /**
   * Gives every cluster a shape surface: the one that drew most of the same members (so a split keeps one of the two), else a spare, else a new one.
   * Sets box, shape and look of each. Returns whether any geometry changed.
   */
  #reconcile(clusters: readonly Cluster[], clusterRefs: readonly unknown[][], reach: number, animating: boolean): boolean {
    const shapes = this.#shapes;
    if (!shapes) return false;
    const assigned: (Slot | null)[] = clusters.map(() => null);
    const taken = new Set<Slot>();
    const pairs: { cluster: number; slot: Slot; overlap: number }[] = [];
    clusters.forEach((_, cluster) => {
      for (const slot of this.#slots) {
        const overlap = clusterRefs[cluster]!.filter((ref) => slot.refs.has(ref)).length;
        if (overlap > 0) pairs.push({ cluster, slot, overlap });
      }
    });
    pairs.sort((a, b) => b.overlap - a.overlap);
    for (const { cluster, slot } of pairs) {
      if (assigned[cluster] || taken.has(slot)) continue;
      assigned[cluster] = slot;
      taken.add(slot);
    }
    let changed = false;
    const spare = this.#slots.filter((slot) => !taken.has(slot));
    clusters.forEach((_, cluster) => {
      if (assigned[cluster]) return;
      const reused = spare.shift();
      if (reused) {
        assigned[cluster] = reused;
        taken.add(reused);
        return;
      }
      const el = document.createElement('glass-surface') as GlassSurface;
      // Before it connects: a shape surface is never a member, and nothing may read it.
      el[GROUP_OPT_OUT] = true;
      el.setAttribute('aria-hidden', 'true');
      el.setAttribute('inert', '');
      const slot: Slot = { el, refs: new Set(), geometry: '', quality: null, attributes: '', shape: null, box: null };
      this.#slots.push(slot);
      shapes.append(el);
      assigned[cluster] = slot;
      taken.add(slot);
      changed = true;
    });
    // Spare surfaces that no cluster uses any more go. One whose members now belong to another cluster (a merge) stays, drawing its
    // old shape, until the surface that took them over has drawn: no frame without glass. One whose members are gone goes at once.
    const live = new Set(clusterRefs.flat());
    for (const slot of this.#slots) {
      if (taken.has(slot)) continue;
      if (slot.shape && [...slot.refs].some((ref) => live.has(ref))) this.#retiring.push({ slot, refs: slot.refs, since: this.#serial, frames: 0 });
      else slot.el.remove();
      changed = true;
    }
    this.#slots = this.#slots.filter((slot) => taken.has(slot));

    // Geometry first: whether it changed decides how finely the outline is sampled (coarse while a shape is on the move).
    const geometry = clusters.map((cluster, index) => {
      const slot = assigned[index]!;
      // The opacity of the cluster (its members' shared effective opacity) is part of what is drawn.
      const key = `${createShape(cluster.rects, reach).key}|${round(cluster.box.x)},${round(cluster.box.y)},${round(cluster.box.w)},${round(cluster.box.h)}|${cluster.key.split(SEP)[4]}`;
      if (key !== slot.geometry) changed = true;
      return key;
    });
    const quality: 'rest' | 'moving' = changed && (animating || this.#wasChanging) ? 'moving' : 'rest';
    clusters.forEach((cluster, index) => {
      const slot = assigned[index]!;
      const { el } = slot;
      const [renderer, level, tint, dark, opacity] = cluster.key.split(SEP) as [string, string, string, string, string];
      const attributes = cluster.key;
      if (attributes !== slot.attributes) {
        slot.attributes = attributes;
        el.setAttribute('renderer', renderer);
        el.setAttribute('glass-level', level);
        el.setAttribute('color-scheme', dark === '1' ? 'dark' : 'light');
        if (tint) el.setAttribute('tint', tint);
        else el.removeAttribute('tint');
      }
      slot.refs = new Set(clusterRefs[index]);
      const earlier = slot.shape ? this.#shapeInfo.get(slot.shape) : undefined;
      if (geometry[index] === slot.geometry && quality === slot.quality) {
        // The same shape for other members (equal rects): what the drawn shape stands for follows.
        if (earlier) earlier.refs = slot.refs;
        return;
      }
      if (geometry[index] !== slot.geometry) {
        // glass-allow-value: a measured px position and size of the merged shape, there is no token for it
        const cssText = `inset-inline-start: ${round(cluster.box.x)}px; inset-block-start: ${round(cluster.box.y)}px; inline-size: ${round(cluster.box.w)}px; block-size: ${round(cluster.box.h)}px${opacity === '1' ? '' : `; opacity: ${opacity}`}`;
        const to = { x: round(cluster.box.x), y: round(cluster.box.y), w: round(cluster.box.w), h: round(cluster.box.h) };
        // A surface that has drawn no shape yet has no old outline to mismatch: its box is set at once. Else it is handed over with the
        // shape and written in the surface's next write phase, drawn with the rect derived from both boxes: box and outline reach the
        // screen in the same frame, and nothing is written in a read.
        if (slot.shape && slot.box) el[GROUP_BOX] = { css: cssText, from: slot.box, to };
        else el.style.cssText = cssText;
        slot.box = to;
      }
      slot.geometry = geometry[index]!;
      slot.quality = quality;
      const shape = createShape(cluster.rects, reach, quality);
      slot.shape = shape;
      this.#shapeInfo.set(shape, { serial: ++this.#serial, refs: slot.refs });
      el[GROUP_SHAPE] = shape;
    });
    return changed;
  }
}
