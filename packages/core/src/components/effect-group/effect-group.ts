import { html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassElement } from '../../glass-element';
import { cancelFrame, requestFrame, type FrameClient } from '../../glass/frame-loop';
import {
  findGroup,
  GROUP_ADOPT,
  GROUP_CHANGED,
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
  type ClusterItem,
  clusterReach,
  type LocalRect,
  nearestWithin,
  parseTranslate,
} from '../../glass/group-cluster';
import { getConnectedSurfaces } from '../../glass/redraw';
import { createShape } from '../../glass/shape';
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
/** Separates the parts of a merge key. */
const SEP = '\u0001';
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
  readonly path: readonly Element[];
  /** The light-DOM child of the group that contains the surface: what a slide moves. `null` when there is none. */
  readonly target: HTMLElement | null;
  /** The elements of `path` that clip (`overflow` is not `visible`). Read again when `scrollersStale`. */
  scrollers: Element[];
  scrollersStale: boolean;
  presence: Presence;
  /** The rect last drawn while it was `shown`, in the group's px. */
  last: ClusterItem | null;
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
 * @cssprop [--glass-space-effect-group] - The default `spacing` in px, read when the group connects and when a setting changes. 16px on iOS and macOS.
 */
export class GlassEffectGroup extends GlassElement {
  static tagName = 'glass-effect-group';

  /** @internal The elements the group draws in its template. `define(GlassEffectGroup)` registers them first (G26-e). */
  static dependencies = [GlassSurface];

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
  #resizes: ResizeObserver | undefined;
  /** Frames in a row without a change. The loop stops at `IDLE_FRAMES`. */
  #idle = 0;
  /** The geometry changed in the last frame: the next change is part of a movement, so it is drawn coarsely. */
  #wasChanging = false;
  /** The group has laid out once: from now on a member that shows up or goes appears and leaves with a morph. */
  #ready = false;
  /** Reads left that slide a member whose place changed (set by a join, a leave, a DOM change or a member resize). */
  #armed = 0;
  /** The next read only records places: a setting change or a window resize moved the members, which is no reason to slide. */
  #quiet = false;
  #tokenSpacing = FALLBACK_SPACING;
  #tokenStale = true;
  readonly #wakeFrame = (): void => this.#wake();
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
        const paths = this.#allPathElements();
        if (records.some((record) => record.type === 'childList' || (record.type === 'attributes' && paths.has(record.target as Element)))) {
          if (records.some((record) => record.type === 'childList') || this.#targetResized()) this.#armed = ARM_READS;
        }
        for (const entry of this.#entries.values()) entry.scrollersStale = true;
        this.#wake();
      });
      this.#mutations.observe(this, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'hidden', 'dir'] });
    }
    if (typeof ResizeObserver !== 'undefined') {
      this.#resizes = new ResizeObserver((observed) => {
        // The host resizing only wakes; a member resizing can move its neighbours, which then slide.
        if (observed.some((item) => item.target !== this)) this.#armed = ARM_READS;
        this.#wake();
      });
      this.#resizes.observe(this);
    }
    this.addEventListener('transitionrun', this.#wakeFrame, true);
    this.addEventListener('animationstart', this.#wakeFrame, true);
    this.addEventListener('scroll', this.#wakeFrame, true);
    window.addEventListener('resize', this.#onResize, { passive: true });
    // Surfaces that connected before this element was defined or attached look for a group only once, when they connect.
    // Switching their opt-out makes them look again; the ones that belong to this group call `GROUP_ADOPT` from there.
    for (const element of getConnectedSurfaces()) {
      if (findGroup(element as HTMLElement)?.group !== (this as unknown)) continue;
      const surface = element as GlassSurface;
      surface[GROUP_OPT_OUT] = true;
      surface[GROUP_OPT_OUT] = false;
    }
    this.#wake();
  }

  override disconnectedCallback(): void {
    this.#mutations?.disconnect();
    this.#mutations = undefined;
    this.#resizes?.disconnect();
    this.#resizes = undefined;
    this.removeEventListener('transitionrun', this.#wakeFrame, true);
    this.removeEventListener('animationstart', this.#wakeFrame, true);
    this.removeEventListener('scroll', this.#wakeFrame, true);
    window.removeEventListener('resize', this.#onResize);
    cancelFrame(this.#client);
    this.#frame = null;
    for (const record of this.#slides.values()) record.anim?.cancel();
    this.#slides.clear();
    for (const fade of this.#fades.values()) fade.cancel();
    this.#fades.clear();
    // The members disconnect on their own (they are inside this element) and call `GROUP_RELEASE`, which is ignored from here on.
    this.#entries.clear();
    this.#limbo.clear();
    this.#ghosts.clear();
    this.#pathElements = null;
    this.#ready = false;
    this.#armed = 0;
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
    };
    this.#entries.set(member, entry);
    this.#pathElements = null;
    this.#resizes?.observe(member.host);
    this.#armed = ARM_READS;
    member.setGrouped(true);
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
    this.#armed = ARM_READS;
    this.#wake();
  }

  /** @internal A member's look changed (pressed, level, tint, radius, renderer setting, colour scheme): measure again. */
  [GROUP_CHANGED](member: GroupMember): void {
    if (this.#entries.has(member)) this.#wake();
  }

  /** The light-DOM child of the group that holds the surface, or `null`. Never an element inside someone else's shadow root. */
  #slideTarget(path: readonly Element[]): HTMLElement | null {
    const top = path.find((element) => element.parentNode === this);
    return top instanceof HTMLElement ? top : null;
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
      const token = Number.parseFloat(getComputedStyle(this).getPropertyValue('--glass-space-effect-group'));
      this.#tokenSpacing = Number.isFinite(token) ? token : FALLBACK_SPACING;
    }
    const hostRect = this.getBoundingClientRect();
    // The group's own px: a scaled host (a transform above it) scales the shapes with it, so everything is divided back.
    const sx = this.offsetWidth > 0 ? hostRect.width / this.offsetWidth || 1 : 1;
    const sy = this.offsetHeight > 0 ? hostRect.height / this.offsetHeight || 1 : 1;
    const originX = hostRect.left + this.clientLeft * sx;
    const originY = hostRect.top + this.clientTop * sy;
    const frame: Frame = { shown: [], events: [], slides: [], animating: false, spacing: this.#effectiveSpacing() };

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

    for (const entry of this.#entries.values()) {
      if (entry.scrollersStale) {
        entry.scrollersStale = false;
        entry.scrollers = entry.path.filter((element) => {
          const style = getComputedStyle(element);
          return style.overflowX !== 'visible' || style.overflowY !== 'visible';
        });
      }
      const rect = entry.member.host.getBoundingClientRect();
      let presence: Presence;
      let item: ClusterItem | null = null;
      if (!(rect.width > 0 && rect.height > 0)) {
        presence = 'hidden';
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
            key: [info.renderer, info.level, info.tint ?? '', info.dark ? '1' : '0'].join(SEP),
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
    this.#frame = frame;
    stats.readMs += performance.now() - started;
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

    const clusters = clusterItems(items, frame.spacing);
    const changed = this.#reconcile(
      clusters,
      clusters.map((cluster) => cluster.items.map((index) => refs[index])),
      reach,
      frame.animating,
    );
    this.#wasChanging = changed;
    if (shown.length > 0) this.#ready = true;

    // The loop stops after IDLE_FRAMES frames without a change, a spring, a ghost or a running animation (spec 4).
    const busy = changed || frame.animating || this.#ghosts.size > 0 || this.#motion.isRunning('morph');
    this.#idle = busy ? 0 : this.#idle + 1;
    if (this.#idle < IDLE_FRAMES && this.isConnected) requestFrame(this.#client);
    stats.frames++;
    stats.writeMs += performance.now() - started;
    return null;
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
      const slot: Slot = { el, refs: new Set(), geometry: '', quality: null, attributes: '' };
      this.#slots.push(slot);
      shapes.append(el);
      assigned[cluster] = slot;
      taken.add(slot);
      changed = true;
    });
    // Spare surfaces that no cluster uses any more go.
    for (const slot of this.#slots) {
      if (taken.has(slot)) continue;
      slot.el.remove();
      changed = true;
    }
    this.#slots = this.#slots.filter((slot) => taken.has(slot));

    // Geometry first: whether it changed decides how finely the outline is sampled (coarse while a shape is on the move).
    const geometry = clusters.map((cluster, index) => {
      const slot = assigned[index]!;
      const key = `${createShape(cluster.rects, reach).key}|${round(cluster.box.x)},${round(cluster.box.y)},${round(cluster.box.w)},${round(cluster.box.h)}`;
      if (key !== slot.geometry) changed = true;
      return key;
    });
    const quality: 'rest' | 'moving' = changed && (animating || this.#wasChanging) ? 'moving' : 'rest';
    clusters.forEach((cluster, index) => {
      const slot = assigned[index]!;
      const { el } = slot;
      const [renderer, level, tint, dark] = cluster.key.split(SEP) as [string, string, string, string];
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
      if (geometry[index] === slot.geometry && quality === slot.quality) return;
      if (geometry[index] !== slot.geometry) {
        // glass-allow-value: a measured px position and size of the merged shape, there is no token for it
        el.style.cssText = `inset-inline-start: ${round(cluster.box.x)}px; inset-block-start: ${round(cluster.box.y)}px; inline-size: ${round(cluster.box.w)}px; block-size: ${round(cluster.box.h)}px`;
      }
      slot.geometry = geometry[index]!;
      slot.quality = quality;
      el[GROUP_SHAPE] = createShape(cluster.rects, reach, quality);
    });
    return changed;
  }
}
