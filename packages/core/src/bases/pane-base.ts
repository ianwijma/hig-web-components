import { css, html, nothing, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { GlassLabelController } from '../a11y/label';
import { devWarn } from '../config/dev';
import { GlassElement } from '../glass-element';
import { DragTracker } from '../gestures/drag-tracker';
import { DEFAULT_SLOP } from '../gestures/thresholds';
import { FocusRingController, focusRingStyles } from '../interaction/focus-ring';
import { MotionController } from '../motion/motion-controller';
import type { MotionMap } from '../motion/motion-map';

/** px per arrow key press on the divider, and with Shift (APG window splitter, S36-d). */
const KEY_STEP = 10;
const KEY_STEP_LARGE = 50;

/** Two taps on the divider within this time (ms) and this distance (px) are a double tap that resets the width (S36-g). */
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_SLOP = 30;

/** The controls of the content that can take the focus when the pane has to give it somewhere (same list as the sheet). */
const FOCUSABLE = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex]:not([tabindex="-1"]), [contenteditable]:not([contenteditable="false"])';

/** Id of the native element (`part="base"`) in the shadow root: the divider controls it (`aria-controls`). A subclass puts it on its element. */
export const PANE_ELEMENT_ID = 'pane';

/** Where the divider of a pane sits: on the trailing edge (a split pane) or on the leading edge (the inspector). */
export type GlassPaneEdge = 'leading' | 'trailing';

/** The custom properties (metric tokens) a pane class takes its default width, minimum and maximum from. */
export interface GlassPaneMetrics {
  readonly width: string;
  readonly min: string;
  readonly max: string;
}

/**
 * Base class of the pane tags (B5): `glass-split-pane` and `glass-inspector`. It is abstract and has no tag.
 *
 * A pane is one column of a `glass-split-view`. A subclass renders the native element that holds the content
 * (`renderPane()`: `<section part="base">` or `<aside part="base">`) and says where the divider sits (`edge`) and which
 * tokens give the default sizes (`metrics`). The base owns the width, the divider and everything a user can do with it.
 *
 * - `width` is the current width in px (reflects). A drag or a key press on the divider writes it. Without it the pane
 *   uses its default width token. The width is always clamped to `min-width` and `max-width` (px; the tokens when
 *   unset). A minimum above the maximum is invalid: a dev warning, and the width is the minimum.
 * - `fixed` turns the divider off. The last split pane of a view (the flexible one) has no divider either.
 * - The divider is a shadow part with `role="separator"`: the APG window splitter. `aria-valuenow`, `aria-valuemin`
 *   and `aria-valuemax` are the width, minimum and maximum in px, and the name is the `label`. It has `aria-controls`
 *   pointing at the `<section>` or `<aside>`. When the view is too narrow for the panes they shrink below `width`: the values
 *   are then the real size on screen and the room that is left (the largest width the pane can have while the other panes
 *   keep their minimum), and a drag or a key press starts from the real size. A pane the user has resized stops shrinking.
 *   Arrow Left and Right change the width by 10 px (Shift: 50 px, towards the direction the divider moves, so it follows
 *   right-to-left text and the edge the divider is on), Home sets the minimum and End the maximum. The keys work when the
 *   `gestures` setting is off (P11). A pointer drag uses the drag tracker and is off with `gestures` off.
 * - A double click (mouse) or double tap (touch, pen) on the divider resets `width` to the default token width, clamped to the
 *   minimum and the room (S36-g, the pointer alternative to the drag, WCAG 2.5.7). It is not gated by `gestures`, does not fire
 *   at the end of a drag and does nothing for a `fixed` pane.
 * - The width changes fire no event (S36-e): the app reads `width`.
 * - The pane does not scroll; it cuts its content. Put a `glass-scroll-view` in it for long content.
 *
 * @cssstate resizing - The divider is being dragged.
 * @cssstate flexible - The pane fills the rest of the row (the last split pane of a view). It has no divider.
 * @cssstate stacked - The view is in compact width: the pane is not resizable and shows no divider.
 * @cssstate sized - The user has resized the pane (drag or keys): it keeps that width and does not shrink when the view gets narrow.
 * @cssstate focus-ring-apple - The `focusRing` setting is `apple`: the Apple focus ring replaces the browser's.
 *
 * @csspart base - The native `<section>` or `<aside>` that holds the content.
 * @csspart divider - The separator that resizes the pane. Not rendered for a `fixed`, flexible or stacked pane.
 *
 * @slot - The content of the pane.
 *
 * @attr {number} width - The current width in px. Written by a drag or a key press on the divider.
 * @attr {number} min-width - The smallest width in px.
 * @attr {number} max-width - The largest width in px.
 * @attr {boolean} fixed - The width cannot be changed by the user: no divider.
 * @attr {string} label - The accessible name of the pane and of its divider.
 * @attr {string} aria-label - Also names the pane. Wins over `label`.
 * @attr {string} aria-labelledby - Id of the element that names the pane.
 */
export abstract class GlassPaneBase extends GlassElement {
  /** `enter` and `exit` move the pane in and out (a subclass that appears and disappears uses them); Reduce Motion makes the movement jump and fades. */
  static motion: MotionMap = { enter: { token: 'spring.smooth' }, exit: { token: 'spring.smooth' } };

  static override styles: CSSResultGroup = [
    focusRingStyles,
    css`
      :host {
        --_glass-divider-hit: var(--glass-size-split-divider-hit);
        display: block;
        position: relative;
        box-sizing: border-box;
        /* A pane shrinks toward its minimum when the view is narrow; the last pane keeps its own minimum. */
        flex: 0 1 var(--_glass-pane-width, auto);
        inline-size: var(--_glass-pane-width, auto);
        min-inline-size: var(--_glass-pane-min-width, 0);
        -webkit-tap-highlight-color: transparent;
      }
      :host([hidden]) {
        display: none;
      }
      /* The last split pane fills what the others leave and is never narrower than its minimum. */
      :host(:state(flexible)) {
        flex: 1 1 0;
        inline-size: auto;
        min-inline-size: var(--_glass-pane-min-width, 0);
      }
      /* A pane the user resized keeps that width: the other panes give way when the view is narrow. */
      :host(:state(sized)) {
        flex-shrink: 0;
      }
      /* Compact width: the one shown pane takes the whole row. */
      :host(:state(stacked)) {
        flex: 1 1 0;
        inline-size: auto;
        min-inline-size: 0;
      }
      [part='base'] {
        display: block;
        box-sizing: border-box;
        block-size: 100%;
        /* The pane does not scroll (a scroller takes a keyboard stop with no focus indicator): put a glass-scroll-view in it. */
        overflow: clip;
      }
      /* The pane takes the focus by script when the pane that had it is hidden: no ring on the whole pane. */
      [part='base']:focus {
        outline: none;
      }
      [part='divider'] {
        position: absolute;
        inset-block: 0;
        inline-size: var(--_glass-divider-hit);
        z-index: 1;
        cursor: col-resize;
        /* A double tap resets the width, it must not zoom the page (also with the gestures setting off). */
        touch-action: manipulation;
        user-select: none;
        -webkit-user-select: none;
      }
      /* The visible line is the border of the pane; the divider shows an accent line while it is hot. */
      [part='divider']::before {
        content: '';
        position: absolute;
        inset-block: 0;
        inset-inline-start: calc(50% - var(--glass-size-split-divider-width) / 2);
        inline-size: var(--glass-size-split-divider-width);
        background: transparent;
      }
      [part='divider']:hover::before,
      [part='divider']:focus-visible::before,
      :host(:state(resizing)) [part='divider']::before {
        background: var(--glass-color-accent);
      }
      @media (pointer: coarse) {
        :host {
          --_glass-divider-hit: var(--glass-size-hit-target);
        }
      }
      /* Forced colours: hover, focus and drag use the one system colour, so each has its own shape. Hover: the line. Focus: the
         line and an outline around the hit area. Drag: a line three times as thick. */
      @media (forced-colors: active) {
        [part='divider']:hover::before,
        [part='divider']:focus-visible::before,
        :host(:state(resizing)) [part='divider']::before {
          background: Highlight;
        }
        [part='divider']:focus-visible {
          outline: 2px solid Highlight;
        }
        :host(:state(resizing)) [part='divider']::before {
          inline-size: calc(var(--glass-size-split-divider-width) * 3);
          inset-inline-start: calc(50% - var(--glass-size-split-divider-width) * 1.5);
        }
      }
    `,
  ];

  /** The motion controller. Protected: a public `motion` would shadow the `motion` setting. */
  protected readonly motionController = new MotionController(this);

  /** The current width in px. Without it the pane uses its default width token. Written by a drag or a key press on the divider. */
  @property({ type: Number, reflect: true })
  accessor width: number | null = null;

  /** The smallest width in px. Default: the minimum token of the pane. */
  @property({ type: Number, reflect: true, attribute: 'min-width' })
  accessor minWidth: number | null = null;

  /** The largest width in px. Default: the maximum token of the pane. */
  @property({ type: Number, reflect: true, attribute: 'max-width' })
  accessor maxWidth: number | null = null;

  /** The width cannot be changed by the user: no divider. */
  @property({ type: Boolean, reflect: true })
  accessor fixed = false;

  /** The accessible name of the pane and of its divider. */
  @property({ reflect: true })
  accessor label = '';

  #flexible = false;
  #stacked = false;
  #startWidth = 0;
  #warnedRange = false;
  /** The user resized the pane: it does not shrink any more (`sized`). */
  #sized = false;
  /** The width the user last wrote: a `width` that differs was set by the app, and the pane may shrink again. */
  #userWidth: number | undefined;
  #resize: ResizeObserver | undefined;
  /** The press on the divider in progress, the last tap, whether the press became a drag, and when the last drag ended (S36-g). */
  #down: { x: number; y: number; time: number } | undefined;
  #lastTap: { x: number; y: number; time: number } | undefined;
  #dragged = false;
  #dragEnd = Number.NEGATIVE_INFINITY;

  constructor() {
    super();
    new FocusRingController(this, { onChange: (style) => this.setCustomState('focus-ring-apple', style === 'apple') });
    // `aria-label`, `aria-labelledby` and `aria-describedby` of the host name and describe the section; the `label` names it otherwise.
    new GlassLabelController(this, () => this.renderRoot?.querySelector('[part="base"]'), { fallbackName: () => this.label || null });
    // A pointer drag on the divider. It sits in the shadow root and is not always there, so the target is looked up each time.
    new DragTracker(this, {
      target: () => this.renderRoot?.querySelector<HTMLElement>('[part="divider"]'),
      axis: 'x',
      onStart: () => {
        this.#dragged = true;
        this.#lastTap = undefined;
        // The drag starts from the size on screen (the pane may be narrower than its `width`), and the pane keeps what it has.
        this.#startWidth = this.#renderedWidth();
        this.#setWidth(this.#startWidth);
        this.setCustomState('resizing', true);
      },
      onMove: (state) => this.#setWidth(this.#startWidth + state.dx * this.#edgeSign()),
      onEnd: () => {
        this.#dragEnd = performance.now();
        this.setCustomState('resizing', false);
      },
      onCancel: () => this.setCustomState('resizing', false),
    });
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // The size on screen and the room change with the view and the other panes, not with an attribute of this pane: the divider
    // values are read again when the box of the pane or of the view changes.
    if (typeof ResizeObserver !== 'undefined') {
      this.#resize = new ResizeObserver(() => this.requestUpdate());
      this.#resize.observe(this);
      if (this.parentElement) this.#resize.observe(this.parentElement);
    }
  }

  override disconnectedCallback(): void {
    this.#resize?.disconnect();
    this.#resize = undefined;
    // The drag tracker ends a drag in progress without a callback when the host disconnects: the state would stay on.
    this.setCustomState('resizing', false);
    super.disconnectedCallback();
  }

  /**
   * Moves the focus into the pane: to its first control, else to the pane itself. Called by the split view when the pane that
   * had the focus is hidden, so the focus does not fall to the page. Not part of the API.
   *
   * @internal
   */
  focusContent(): void {
    const first = [...this.querySelectorAll<HTMLElement>(FOCUSABLE)].find((element) => !element.matches(':disabled') && !element.closest('[inert]'));
    if (first) {
      first.focus();
      return;
    }
    const base = this.renderRoot?.querySelector<HTMLElement>('[part="base"]');
    if (!base) return;
    base.tabIndex = -1;
    base.focus();
  }

  /**
   * The size class signal that comes while the element connects reads the custom property before the browser has applied the
   * styles of the shadow root, and says `compact` for a moment. A pane styles itself by that state (the inspector overlay), so it
   * reads the size class again one microtask later, when it is right.
   */
  protected override setCustomState(name: string, on: boolean): void {
    super.setCustomState(name, on);
    if (name !== 'size-class-horizontal-compact' && name !== 'size-class-horizontal-regular') return;
    // Both states are read again together, so they never disagree.
    queueMicrotask(() => {
      if (!this.isConnected) return;
      const compact = this.horizontalSizeClass === 'compact';
      super.setCustomState('size-class-horizontal-compact', compact);
      super.setCustomState('size-class-horizontal-regular', !compact);
    });
  }

  /** The edge the divider sits on. A split pane has it on its trailing edge, the inspector on its leading edge. */
  protected abstract get edge(): GlassPaneEdge;

  /** The metric tokens that give the default width, minimum and maximum of this pane class. */
  protected abstract get metrics(): GlassPaneMetrics;

  /** Renders the native element (`part="base"`) around `content`, the default slot. */
  protected abstract renderPane(content: TemplateResult): TemplateResult;

  /** The smallest width in use, in px: `min-width`, else the minimum token. */
  get resolvedMinWidth(): number {
    return this.#number(this.minWidth) ?? this.#token(this.metrics.min, 0);
  }

  /** The largest width in use, in px: `max-width`, else the maximum token. A maximum below the minimum counts as the minimum. */
  get resolvedMaxWidth(): number {
    const max = this.#number(this.maxWidth) ?? this.#token(this.metrics.max, Number.POSITIVE_INFINITY);
    return Math.max(max, this.resolvedMinWidth);
  }

  /** The width in use, in px: `width` (or the default token) clamped to the minimum and maximum. */
  get resolvedWidth(): number {
    const wanted = this.#number(this.width) ?? this.#token(this.metrics.width, 0);
    return Math.min(Math.max(wanted, this.resolvedMinWidth), this.resolvedMaxWidth);
  }

  /**
   * The width the pane cannot go below on screen, in px: its minimum, or for a pane the user resized (it does not shrink) the
   * width it was given. The split view adds these up to see whether the row fits. Not part of the API.
   *
   * @internal
   */
  get unshrinkableWidth(): number {
    return this.#sized ? this.resolvedWidth : this.resolvedMinWidth;
  }

  /**
   * Called by the split view: the pane is the flexible last one, and the view is stacked (compact width). Neither
   * has a divider. Not part of the API.
   *
   * @internal
   */
  applyLayout(flexible: boolean, stacked: boolean): void {
    if (flexible === this.#flexible && stacked === this.#stacked) return;
    this.#flexible = flexible;
    this.#stacked = stacked;
    this.requestUpdate();
  }

  #number(value: number | null | undefined): number | undefined {
    return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
  }

  /** A metric token in px, read from the computed style of the host. */
  #token(name: string, fallback: number): number {
    if (!this.isConnected) return fallback;
    const value = parseFloat(getComputedStyle(this).getPropertyValue(name));
    return Number.isFinite(value) ? value : fallback;
  }

  /** +1 when a drag to the right (a larger x) widens the pane, -1 when it narrows it. The divider's edge and the direction decide. */
  #edgeSign(): number {
    const rtl = getComputedStyle(this).direction === 'rtl';
    return (this.edge === 'trailing') !== rtl ? 1 : -1;
  }

  /** Whether the pane takes part in the row now (a closed inspector and a hidden pane do not). */
  #inRow(): boolean {
    return this.isConnected && getComputedStyle(this).display !== 'none';
  }

  /**
   * The width the pane has on screen, in px. It is smaller than `resolvedWidth` when the view is too narrow and the pane
   * shrank. While the pane opens or closes (its width moves) and when it has no box, `resolvedWidth` stands in.
   */
  #renderedWidth(): number {
    const wanted = this.resolvedWidth;
    if (this.#flexible || this.#stacked || !this.#inRow() || this.hasCustomState('revealing')) return wanted;
    const box = this.getBoundingClientRect().width;
    return box > 0 ? Math.min(wanted, Math.round(box)) : wanted;
  }

  /** The smallest width the pane can have on screen: its minimum (it never renders below it). */
  #effectiveMin(): number {
    return this.resolvedMinWidth;
  }

  /**
   * The largest width the pane can have now, in px: its maximum, or the room of the view when that is less. The room is
   * what the other panes of the row leave when each keeps its minimum (a pane the user resized keeps its width).
   */
  #effectiveMax(): number {
    const max = this.resolvedMaxWidth;
    const parent = this.parentElement;
    if (!parent || !this.isConnected || this.#stacked) return max;
    let room = parent.clientWidth;
    if (room <= 0) return max;
    for (const sibling of parent.children) {
      if (sibling === this || !(sibling instanceof GlassPaneBase) || !sibling.#inRow()) continue;
      room -= sibling.#sized ? sibling.#renderedWidth() : sibling.resolvedMinWidth;
    }
    return Math.max(this.#effectiveMin(), Math.min(max, room));
  }

  /** Sets the width, rounded to a whole px and clamped to the minimum and the largest width that fits. A user action: the pane stops shrinking. */
  #setWidth(width: number): void {
    const clamped = Math.min(Math.max(Math.round(width), this.#effectiveMin()), this.#effectiveMax());
    this.#sized = true;
    this.setCustomState('sized', true);
    this.#userWidth = clamped;
    if (clamped !== this.width) this.width = clamped;
  }

  /** Whether the divider is rendered. */
  protected get hasDivider(): boolean {
    return !this.fixed && !this.#flexible && !this.#stacked;
  }

  /** Puts the pane back to its default width (the token), clamped like every user width. Nothing for a pane without a divider. */
  #resetWidth(): void {
    if (!this.hasDivider) return;
    this.#lastTap = undefined;
    this.#setWidth(this.#token(this.metrics.width, 0));
  }

  /** A double click with a mouse resets the width (S36-g). Not when it follows the end of a drag. */
  readonly #onDoubleClick = (event: MouseEvent): void => {
    if (this.#dragged || event.timeStamp - this.#dragEnd < DOUBLE_TAP_MS * 2) return;
    this.#resetWidth();
  };

  readonly #onPointerDown = (event: PointerEvent): void => {
    this.#down = { x: event.clientX, y: event.clientY, time: event.timeStamp };
    this.#dragged = false;
  };

  /**
   * A double tap (touch or pen) resets the width (S36-g). Detected here because not every engine fires `dblclick` for a double tap.
   * A press that moved past the slop, or became a drag, is no tap and cancels a pending first tap.
   */
  readonly #onPointerUp = (event: PointerEvent): void => {
    const down = this.#down;
    this.#down = undefined;
    if (event.pointerType === 'mouse' || !down) return;
    const tap = !this.#dragged && Math.hypot(event.clientX - down.x, event.clientY - down.y) <= DEFAULT_SLOP;
    if (!tap) {
      this.#lastTap = undefined;
      return;
    }
    const last = this.#lastTap;
    if (last && event.timeStamp - last.time <= DOUBLE_TAP_MS && Math.hypot(event.clientX - last.x, event.clientY - last.y) <= DOUBLE_TAP_SLOP) {
      this.#resetWidth();
      return;
    }
    this.#lastTap = { x: event.clientX, y: event.clientY, time: event.timeStamp };
  };

  /** A cancelled press (the browser took it for a scroll or a zoom) is no tap and ends a pending first tap. */
  readonly #onPointerCancel = (): void => {
    this.#down = undefined;
    this.#lastTap = undefined;
  };

  readonly #onKeyDown =(event: KeyboardEvent): void => {
    // Alt+ArrowLeft is "back" of a navigation stack around the pane; the other modifiers belong to the browser.
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const step = event.shiftKey ? KEY_STEP_LARGE : KEY_STEP;
    // From the size on screen: a pane that shrank below `width` moves from what the user sees.
    const width = this.#renderedWidth();
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
        next = width + step * this.#edgeSign();
        break;
      case 'ArrowLeft':
        next = width - step * this.#edgeSign();
        break;
      case 'Home':
        next = this.#effectiveMin();
        break;
      case 'End':
        next = this.#effectiveMax();
        break;
      default:
        return;
    }
    event.preventDefault();
    this.#setWidth(next);
  };

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    // A `width` the app set (not the one the user's drag or key wrote) puts the pane back to the normal layout.
    if (changed.has('width') && this.width !== this.#userWidth) this.#sized = false;
    this.setCustomState('flexible', this.#flexible);
    this.setCustomState('stacked', this.#stacked);
    this.setCustomState('sized', this.#sized);
    if (!this.isConnected) return;
    const min = this.#number(this.minWidth) ?? this.#token(this.metrics.min, 0);
    const max = this.#number(this.maxWidth) ?? this.#token(this.metrics.max, Number.POSITIVE_INFINITY);
    if (min > max) {
      if (!this.#warnedRange) {
        this.#warnedRange = true;
        devWarn(`<${this.localName}> has min-width ${min} above max-width ${max}. The minimum is used as the width.`);
      }
    } else {
      this.#warnedRange = false;
    }
    // The layout reads the width and the minimum from the host (a flex item), not from a template.
    this.style.setProperty('--_glass-pane-width', `${this.resolvedWidth}px`);
    this.style.setProperty('--_glass-pane-min-width', `${this.resolvedMinWidth}px`);
  }

  protected override render(): TemplateResult {
    let divider: TemplateResult | typeof nothing = nothing;
    if (this.hasDivider) {
      // The values are what is on screen: the size the pane has and the room that is left, not the width that was asked for.
      const min = this.#effectiveMin();
      const max = this.#effectiveMax();
      const now = Math.min(Math.max(this.#renderedWidth(), min), max);
      divider = html`<div
        part="divider"
        role="separator"
        aria-orientation="vertical"
        aria-controls=${PANE_ELEMENT_ID}
        aria-label=${ifDefined(this.label || undefined)}
        aria-valuenow=${now}
        aria-valuemin=${min}
        aria-valuemax=${max}
        tabindex="0"
        @keydown=${this.#onKeyDown}
        @dblclick=${this.#onDoubleClick}
        @pointerdown=${this.#onPointerDown}
        @pointerup=${this.#onPointerUp}
        @pointercancel=${this.#onPointerCancel}
      ></div>`;
    }
    return html`${this.renderPane(html`<slot></slot>`)}${divider}`;
  }
}
