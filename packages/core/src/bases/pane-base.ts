import { css, html, nothing, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { GlassLabelController } from '../a11y/label';
import { devWarn } from '../config/dev';
import { GlassElement } from '../glass-element';
import { DragTracker } from '../gestures/drag-tracker';
import { FocusRingController, focusRingStyles } from '../interaction/focus-ring';
import { MotionController } from '../motion/motion-controller';
import type { MotionMap } from '../motion/motion-map';

/** px per arrow key press on the divider, and with Shift (APG window splitter, S36-d). */
const KEY_STEP = 10;
const KEY_STEP_LARGE = 50;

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
 *   and `aria-valuemax` are the width, minimum and maximum in px, and the name is the `label`.
 *   Arrow Left and Right change the width by 10 px (Shift: 50 px, towards the direction the divider moves, so it follows
 *   right-to-left text and the edge the divider is on), Home sets the minimum and End the maximum. The keys work when the
 *   `gestures` setting is off (P11). A pointer drag uses the drag tracker and is off with `gestures` off.
 * - The width changes fire no event (S36-e): the app reads `width`.
 * - The pane does not scroll; it cuts its content. Put a `glass-scroll-view` in it for long content.
 *
 * @cssstate resizing - The divider is being dragged.
 * @cssstate flexible - The pane fills the rest of the row (the last split pane of a view). It has no divider.
 * @cssstate stacked - The view is in compact width: the pane is not resizable and shows no divider.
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
      [part='divider'] {
        position: absolute;
        inset-block: 0;
        inline-size: var(--_glass-divider-hit);
        z-index: 1;
        cursor: col-resize;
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
        this.#startWidth = this.resolvedWidth;
        this.setCustomState('resizing', true);
      },
      onMove: (state) => this.#setWidth(this.#startWidth + state.dx * this.#edgeSign()),
      onEnd: () => this.setCustomState('resizing', false),
      onCancel: () => this.setCustomState('resizing', false),
    });
  }

  override disconnectedCallback(): void {
    // The drag tracker ends a drag in progress without a callback when the host disconnects: the state would stay on.
    this.setCustomState('resizing', false);
    super.disconnectedCallback();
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

  /** Sets the width, rounded to a whole px and clamped. */
  #setWidth(width: number): void {
    const clamped = Math.min(Math.max(Math.round(width), this.resolvedMinWidth), this.resolvedMaxWidth);
    if (clamped !== this.width) this.width = clamped;
  }

  /** Whether the divider is rendered. */
  protected get hasDivider(): boolean {
    return !this.fixed && !this.#flexible && !this.#stacked;
  }

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    // Alt+ArrowLeft is "back" of a navigation stack around the pane; the other modifiers belong to the browser.
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const step = event.shiftKey ? KEY_STEP_LARGE : KEY_STEP;
    const width = this.resolvedWidth;
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
        next = width + step * this.#edgeSign();
        break;
      case 'ArrowLeft':
        next = width - step * this.#edgeSign();
        break;
      case 'Home':
        next = this.resolvedMinWidth;
        break;
      case 'End':
        next = this.resolvedMaxWidth;
        break;
      default:
        return;
    }
    event.preventDefault();
    this.#setWidth(next);
  };

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('flexible', this.#flexible);
    this.setCustomState('stacked', this.#stacked);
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
    const divider = this.hasDivider
      ? html`<div
          part="divider"
          role="separator"
          aria-orientation="vertical"
          aria-label=${ifDefined(this.label || undefined)}
          aria-valuenow=${this.resolvedWidth}
          aria-valuemin=${this.resolvedMinWidth}
          aria-valuemax=${this.resolvedMaxWidth}
          tabindex="0"
          @keydown=${this.#onKeyDown}
        ></div>`
      : nothing;
    return html`${this.renderPane(html`<slot></slot>`)}${divider}`;
  }
}
