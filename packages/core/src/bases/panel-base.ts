import { css, html, nothing, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassPreferencesController } from '../a11y/preferences';
import type { GlassElementClass } from '../define';
import { DragTracker, type DragState } from '../gestures/drag-tracker';
import { dragKeyDelta } from '../gestures/keyboard';
import { tablerX } from '../icons/tabler.generated';
import { FocusRingController, focusRingStyles } from '../interaction/focus-ring';
import { readInsets } from '../layout/insets';
import { DEFAULT_CLOSE_LABEL, DEFAULT_PANEL_MOVE_LABEL, DEFAULT_PANEL_RESIZE_LABEL } from '../locale/strings';
import { MotionController } from '../motion/motion-controller';
import type { MotionMap } from '../motion/motion-map';
import { GlassTablerIcon } from '../components/tabler-icon/tabler-icon';
import { GlassDialogBase } from './dialog-base';

/** The box of a panel in px, from the top left corner of its room. */
interface PanelBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The edges a resize moves: `e`, `sw` and so on. Physical, like the pointer. */
const EDGES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'] as const;
type PanelEdge = (typeof EDGES)[number];

/** A drag starts after this many px: a title bar is only for dragging, so less than the default of a gesture in content. */
const DRAG_SLOP = 4;

/** Two clicks or taps on a handle within this time (ms) and this distance (px) put the panel back. */
const DOUBLE_CLICK_MS = 500;
const DOUBLE_CLICK_SLOP = 30;

/** The native controls that can take the focus. */
const FOCUSABLE = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex]:not([tabindex="-1"]), [contenteditable]:not([contenteditable="false"])';

const ARROW_KEYS ='ArrowUp ArrowDown ArrowLeft ArrowRight';

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(value, max));

/** A finite number from a property, else `undefined`. */
const given = (value: number | null | undefined): number | undefined => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);

/**
 * Base class of the floating panels (B5, S22): `glass-panel` and `glass-hud-panel`. It is abstract and has no tag. It is a
 * {@link GlassDialogBase} whose native `<dialog>` is never modal (`isModeless()`): the page behind stays usable, nothing is
 * `inert`, the scroll is not locked and a click on the page does not close it.
 *
 * - **Content.** `heading` (or the slot `heading`) is the title in the title bar and names the dialog. The default slot is the content; it scrolls
 *   when the panel is too small for it.
 * - **Place.** `x` and `y` are px from the top left corner of the window (physical, also in right-to-left text, like a window). Without
 *   them the panel opens in the middle. The panel is always kept inside the window: when the window or the content changes size
 *   it moves in, and it goes back when there is room again.
 * - **Size.** `width` and `height` are px. Without them the width is a token and the height follows the content. `min-width`, `min-height`,
 *   `max-width` and `max-height` limit what the user can make of it.
 * - **Moving.** Drag the title bar. The title bar is a button for the keyboard: the arrow keys move the panel by 10 px, with Shift by 50 px.
 *   Two clicks or taps, Enter or Space put the panel back where it opens. `no-move` turns it off.
 * - **Resizing.** Drag an edge or a corner. The corner at the bottom inline end is a separator with the size as its value (as the split view
 *   divider): the arrow keys move that corner by 10 px, with Shift by 50 px, Home and End give the smallest and the largest size; two clicks or taps,
 *   Enter or Space give the default size back. `no-resize` turns it off.
 * - The user's changes are written to `x`, `y`, `width` and `height`. There is no event for them: read the properties, for example on `close`.
 *   The `gestures` setting turns off the pointer, never the keys.
 * - **Closing.** The close button and Esc (while the focus is inside) ask first: the host gets a cancelable `cancel`. `closedby="none"`
 *   turns Esc off and leaves out the close button. `any` is the same as `closerequest` here.
 * - **Order.** Panels are in the top layer, above the page. A panel that is clicked, gets the focus or is shown again comes to the front of the
 *   other panels. A modal that opens later is above every panel and blocks them until it closes.
 * - **Motion.** It fades and grows in a little, and fades out. Reduce Motion: a fade. A reset moves with the `drag` token.
 *
 * @slot - The content of the panel.
 * @slot heading - The title as rich text. Wins over the `heading` attribute.
 *
 * @csspart surface - The box of the panel: background, corners and shadow.
 * @csspart title-bar - The title bar.
 * @csspart mover - The button that covers the title bar: the drag handle, and the keyboard handle for moving.
 * @csspart heading - The title.
 * @csspart close - The close button.
 * @csspart content - The box of the content. It scrolls.
 * @csspart resizer - The separator in the bottom inline-end corner: a drag handle, and the keyboard handle for resizing.
 *
 * @cssstate moving - The user drags the panel.
 * @cssstate resizing - The user drags an edge or a corner.
 * @cssstate more-contrast - Increase Contrast is on (the `contrast` setting or the system).
 * @cssstate focus-ring-apple - The Apple focus ring is on (the `focusRing` setting).
 *
 * @cssprop {<length>} --glass-radius-panel - Corner radius of the panel.
 * @cssprop {<length>} --glass-size-panel-width - Width of a panel without `width`.
 *
 * @attr {boolean} gestures - Dragging the title bar and the edges (setting). `on` or `off`. The keys always work.
 */
export abstract class GlassPanelBase extends GlassDialogBase {
  /** @internal The elements the template uses. */
  static dependencies: readonly GlassElementClass[] = [GlassTablerIcon];

  /** The CSS transitions of the dialog play `enter` and `exit`. A drag follows the pointer; `drag` moves the panel back after a reset. */
  static override motion: MotionMap = {
    enter: { token: 'spring.snappy' },
    exit: { token: 'fade' },
    drag: { token: 'spring.smooth' },
  };

  static override styles: CSSResultGroup = [
    GlassDialogBase.styles,
    focusRingStyles,
    css`
      dialog[part='dialog'] {
        --_from-scale: var(--glass-panel-from-scale);
        --_radius: var(--glass-radius-panel);
        --_shadow: var(--glass-shadow-panel);
        --_edge: var(--glass-size-panel-resize-edge);
        --_corner: var(--glass-size-panel-resize-corner);
        position: fixed;
        /* The place is computed (see the class): numbers of px from the top left corner of the window. */
        inset: auto;
        left: calc(var(--_x, 0) * 1px);
        top: calc(var(--_y, 0) * 1px);
        inline-size: calc(var(--_w, 0) * 1px);
        block-size: var(--_h, fit-content);
        min-block-size: var(--_min-h, 0);
        max-block-size: var(--_max-h, 100%);
        overflow: visible;
        outline: none;
        font-family: var(--glass-font-sans);
        font-size: var(--glass-font-body-size);
        line-height: var(--glass-font-body-line-height);
        -webkit-tap-highlight-color: transparent;
        transition:
          opacity var(--glass-motion-fade-duration) var(--glass-motion-fade-easing),
          scale var(--glass-motion-snappy-duration) var(--glass-motion-snappy-easing);
      }
      dialog[part='dialog'][open] {
        display: flex;
        flex-direction: column;
        opacity: 1;
        scale: 1;
      }
      @starting-style {
        dialog[part='dialog'][open] {
          opacity: 0;
          scale: var(--_from-scale);
        }
      }
      dialog[part='dialog'][data-closing] {
        opacity: 0;
      }
      :host(:is(:state(motion-reduced), :state(motion-none))) dialog[part='dialog'] {
        --_from-scale: 1;
      }
      /* The motion rules of the modal styles come first; these are the same rules with the transitions above, so they go last. */
      dialog[part='dialog'][data-glass-motion='none'],
      dialog[part='dialog'][data-glass-instant] {
        transition: none;
      }

      .surface {
        display: flex;
        flex-direction: column;
        flex: 1 1 auto;
        min-block-size: 0;
        border-radius: var(--_radius);
      }
      .frame {
        position: relative;
        display: flex;
        flex-direction: column;
        flex: 1 1 auto;
        min-block-size: 0;
        overflow: hidden;
        border-radius: var(--_radius);
        /* Not on the dialog: the HUD panel is dark from its surface on, and a colour is resolved where it is set. */
        color: var(--glass-color-label);
      }

      .title-bar {
        position: relative;
        display: flex;
        align-items: center;
        flex: none;
        min-block-size: var(--_bar);
        --_bar: var(--glass-size-panel-title-bar);
        --_close: var(--glass-tip-close-size);
        --_pad: calc((var(--_bar) - var(--_close)) / 2);
      }
      /* As high as a finger needs, also with the macOS look: the frame would cut the touch target of the close button (as S16-j). */
      @media (pointer: coarse) {
        .title-bar {
          --_bar: max(var(--glass-size-panel-title-bar), var(--glass-size-hit-target));
        }
      }
      .mover {
        position: absolute;
        inset: 0;
        margin: 0;
        padding: 0;
        border: 0;
        background: none;
        border-start-start-radius: var(--_radius);
        border-start-end-radius: var(--_radius);
        cursor: grab;
        user-select: none;
        -webkit-user-select: none;
      }
      :host(:state(moving)) .mover {
        cursor: grabbing;
      }
      /* The frame cuts what is outside the title bar, so the ring is drawn inside it. */
      :is(.mover, .content):focus-visible {
        outline-offset: calc(-1 * var(--glass-width-focus-ring));
      }
      :host(:state(focus-ring-apple)) :is(.mover, .content):focus-visible {
        box-shadow: inset 0 0 0 var(--glass-width-focus-ring) color-mix(in srgb, var(--glass-color-accent) 50%, transparent);
      }
      /* The title and its text are not a target: the press goes to the button below them. */
      .heading {
        position: relative;
        flex: 1 1 auto;
        min-inline-size: 0;
        /* As much room at the end as the close button takes at the start, so the title is in the middle. */
        padding-inline: calc(var(--_close) + 2 * var(--_pad));
        pointer-events: none;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        text-align: center;
        font-size: var(--glass-font-headline-size);
        line-height: var(--glass-font-headline-line-height);
        font-weight: var(--glass-font-headline-weight);
        letter-spacing: var(--glass-font-headline-tracking);
      }
      :host(:state(window-inactive)) .heading {
        color: var(--glass-color-label-tertiary);
      }
      .close {
        position: absolute;
        z-index: 1;
        inset-inline-start: var(--_pad);
        inset-block-start: var(--_pad);
        display: grid;
        place-items: center;
        inline-size: var(--_close);
        block-size: var(--_close);
        margin: 0;
        padding: 0;
        border: 0;
        border-radius: var(--glass-radius-capsule);
        background: var(--glass-color-fill-tertiary);
        color: var(--glass-color-label);
        font-size: var(--glass-font-caption1-size);
        line-height: 1;
      }
      .close::before {
        content: '';
        position: absolute;
        inset: calc((var(--_close) - var(--glass-size-hit-target-min)) / 2);
      }
      @media (hover: hover) {
        .close:hover {
          background: var(--glass-color-fill);
        }
      }
      .close:active {
        background: var(--glass-color-fill);
      }

      .content {
        box-sizing: border-box;
        flex: 1 1 auto;
        min-block-size: 0;
        overflow: auto;
        overscroll-behavior: contain;
        padding: var(--glass-space-content);
        padding-block-start: calc(var(--glass-space-content) / 2);
      }

      /* The edges and corners for the pointer: half outside the panel. Physical, like the pointer, so left to right in every language. */
      .edges {
        position: absolute;
        inset: calc(-1 * var(--_edge) / 2);
        direction: ltr;
        pointer-events: none;
      }
      .edges > div {
        position: absolute;
        pointer-events: auto;
      }
      .edges > :is([data-edge='n'], [data-edge='s']) {
        inset-inline: 0;
        block-size: var(--_edge);
        cursor: ns-resize;
      }
      .edges > :is([data-edge='e'], [data-edge='w']) {
        inset-block: 0;
        inline-size: var(--_edge);
        cursor: ew-resize;
      }
      .edges > :is([data-edge='ne'], [data-edge='nw'], [data-edge='se'], [data-edge='sw']) {
        inline-size: calc(var(--_corner) / 2);
        block-size: calc(var(--_corner) / 2);
        cursor: nwse-resize;
      }
      .edges > :is([data-edge='ne'], [data-edge='sw']) {
        cursor: nesw-resize;
      }
      .edges > [data-edge^='n'] {
        inset-block-start: 0;
      }
      .edges > [data-edge^='s'] {
        inset-block-end: 0;
      }
      .edges > [data-edge$='e'] {
        inset-inline-end: 0;
      }
      .edges > [data-edge$='w'] {
        inset-inline-start: 0;
      }

      .resizer {
        position: absolute;
        inset-block-end: 0;
        inset-inline-end: 0;
        inline-size: var(--_corner);
        block-size: var(--_corner);
        margin: 0;
        padding: 0;
        border: 0;
        background: none;
        color: var(--glass-color-label-secondary);
        border-end-end-radius: var(--_radius);
        cursor: nwse-resize;
        user-select: none;
        -webkit-user-select: none;
      }
      .resizer:dir(rtl) {
        cursor: nesw-resize;
      }
      /* The grip: an arc along the corner. Always there for a finger, which cannot find the edge by its cursor; else on hover and focus. */
      .resizer::before {
        content: '';
        position: absolute;
        inset: 0;
        inset-block-end: calc(var(--_edge) / 2);
        inset-inline-end: calc(var(--_edge) / 2);
        border: 0 solid currentColor;
        border-block-end-width: calc(var(--_edge) / 3);
        border-inline-end-width: calc(var(--_edge) / 3);
        border-end-end-radius: calc(var(--_radius) - var(--_edge) / 2);
        opacity: 0;
      }
      .resizer:is(:hover, :focus-visible)::before,
      :host(:state(resizing)) .resizer::before {
        opacity: 1;
      }
      @media (pointer: coarse) {
        .resizer::before {
          opacity: 1;
        }
        /* The touch target grows out of the panel, not over its content. */
        .resizer::after {
          content: '';
          position: absolute;
          inset-block: 0 calc(var(--_corner) - var(--glass-size-hit-target));
          inset-inline: 0 calc(var(--_corner) - var(--glass-size-hit-target));
        }
        .close::before {
          inset: calc((var(--_close) - var(--glass-size-hit-target)) / 2);
        }
      }

      :host(:state(window-inactive)) dialog[part='dialog'] {
        --_shadow: var(--glass-shadow-panel-inactive);
      }
      /* Not \`visibility\`: that would take the focus out of the panel for good. */
      :host([hide-when-inactive]:state(window-inactive)) dialog[part='dialog'] {
        opacity: 0;
        pointer-events: none;
      }
      :host(:state(window-inactive-dim)) .frame {
        opacity: var(--glass-opacity-disabled);
      }

      /* Forced colours: system colours and a line around the panel. The box only: the property is inherited, so the content gets it back. */
      @media (forced-colors: active) {
        dialog[part='dialog'] {
          forced-color-adjust: none;
          background: Canvas;
          color: CanvasText;
          border: var(--glass-width-separator) solid CanvasText;
          border-radius: var(--_radius);
        }
        /* Its own background too: the tint of the HUD glass is not a system colour, and it lies over the dialog. */
        .frame {
          forced-color-adjust: auto;
          background: Canvas;
          color: CanvasText;
        }
        .resizer {
          color: CanvasText;
        }
      }
    `,
  ];

  /** The title, as text. */
  @property()
  accessor heading = '';

  /** Px from the left edge of the window. Unset: the middle. Written when the user moves the panel. */
  @property({ type: Number, reflect: true })
  accessor x: number | null = null;

  /** Px from the top edge of the window. Unset: the middle. Written when the user moves the panel. */
  @property({ type: Number, reflect: true })
  accessor y: number | null = null;

  /** Width in px. Unset: the default width token. Written when the user resizes the panel. */
  @property({ type: Number, reflect: true })
  accessor width: number | null = null;

  /** Height in px. Unset: as high as the content. Written when the user resizes the panel. */
  @property({ type: Number, reflect: true })
  accessor height: number | null = null;

  /** The smallest width in px. Unset: a token. */
  @property({ type: Number, attribute: 'min-width' })
  accessor minWidth: number | null = null;

  /** The smallest height in px. Unset: a token. */
  @property({ type: Number, attribute: 'min-height' })
  accessor minHeight: number | null = null;

  /** The largest width in px. Unset: the window. */
  @property({ type: Number, attribute: 'max-width' })
  accessor maxWidth: number | null = null;

  /** The largest height in px. Unset: the window. */
  @property({ type: Number, attribute: 'max-height' })
  accessor maxHeight: number | null = null;

  /** The user cannot move the panel. */
  @property({ type: Boolean, reflect: true, attribute: 'no-move' })
  accessor noMove = false;

  /** The user cannot resize the panel. */
  @property({ type: Boolean, reflect: true, attribute: 'no-resize' })
  accessor noResize = false;

  /** The panel is not shown while the window is not active, like a macOS panel. It stays open and keeps the focus. */
  @property({ type: Boolean, reflect: true, attribute: 'hide-when-inactive' })
  accessor hideWhenInactive = false;

  /** Accessible name of the close button. Unset: the English `Close`. */
  @property({ attribute: 'close-label' })
  accessor closeLabel: string | null = null;

  /** Accessible name of the title bar as a move handle. Unset: the English `Move, use the arrow keys`. */
  @property({ attribute: 'move-label' })
  accessor moveLabel: string | null = null;

  /** Accessible name of the resize handle. Unset: the English `Resize, use the arrow keys`. */
  @property({ attribute: 'resize-label' })
  accessor resizeLabel: string | null = null;

  readonly #motion = new MotionController(this);
  readonly #preferences = new GlassPreferencesController(this);
  /** Where the panel is now. */
  #box: PanelBox = { x: 0, y: 0, width: 0, height: 0 };
  /** The top of a panel without `y`, from its first layout until it closes, is put back or gets a `y`. */
  #openY: number | undefined;
  /** Where it was when the drag started. */
  #start: PanelBox = this.#box;
  #edge: PanelEdge = 'se';
  #lastClick: { handle: EventTarget | null; x: number; y: number; time: number } | undefined;
  #observer: ResizeObserver | undefined;
  readonly #trackers: DragTracker[] = [];

  constructor() {
    super();
    new FocusRingController(this, { onChange: (style) => this.setCustomState('focus-ring-apple', style === 'apple') });
    const mover = new DragTracker(this, {
      target: () => this.#part('mover'),
      slop: DRAG_SLOP,
      onStart: () => this.#startDrag('moving'),
      onMove: (state) => this.#moveTo(this.#start.x + state.dx, this.#start.y + state.dy),
      onEnd: () => this.#endDrag(),
      onCancel: () => this.#endDrag(),
    });
    this.#trackers.push(mover);
    for (const target of ['resizer', 'edges']) {
      const resizer = new DragTracker(this, {
        target: () => this.renderRoot?.querySelector<HTMLElement>(`.${target}`),
        slop: DRAG_SLOP,
        shouldStart: (event) => {
          this.#edge = ((event.composedPath()[0] as HTMLElement).dataset?.edge as PanelEdge | undefined) ?? this.#cornerEdge();
          return true;
        },
        onStart: () => this.#startDrag('resizing'),
        onMove: (state: DragState) => this.#resizeBy(this.#start, state.dx, state.dy),
        onEnd: () => this.#endDrag(),
        onCancel: () => this.#endDrag(),
      });
      this.#trackers.push(resizer);
    }
  }

  protected override isModeless(): boolean {
    return true;
  }

  /** Opens the panel without blocking the page. A panel that is open already comes to the front. Resolves `true` when it is open, `false` when something refused it. */
  override show(): Promise<boolean> {
    if (this.modalLayer.open) this.modalLayer.raise();
    return super.show();
  }

  // Template

  /** The box of the panel around `frame` (the title bar and the content). It has the class and the part `surface`. */
  protected abstract renderSurface(frame: TemplateResult): TemplateResult;

  protected override renderDialog(): TemplateResult {
    const frame = html`<div class="frame">
      <div class="title-bar" part="title-bar">
        ${this.noMove
          ? nothing
          : html`<button
              class="mover"
              part="mover"
              type="button"
              aria-label=${this.moveLabel || DEFAULT_PANEL_MOVE_LABEL}
              aria-keyshortcuts=${ARROW_KEYS}
              @keydown=${this.#onMoveKey}
              @click=${this.#onHandleClick}
            ></button>`}
        ${this.closedBy === 'none'
          ? nothing
          : html`<button class="close" part="close" type="button" aria-label=${this.closeLabel || DEFAULT_CLOSE_LABEL} @click=${this.#onCloseClick}>
              <glass-tabler-icon .icon=${tablerX} aria-hidden="true"></glass-tabler-icon>
            </button>`}
        <div class="heading" part="heading"><slot name="heading" @slotchange=${this.#onHeadingSlot}>${this.heading}</slot></div>
      </div>
      <div class="content" part="content"><div class="inner"><slot></slot></div></div>
    </div>`;
    return html`${this.renderSurface(frame)}
    ${this.noResize
      ? nothing
      : html`<div class="edges">${EDGES.map((edge) => html`<div data-edge=${edge}></div>`)}</div>
          <div
            class="resizer"
            part="resizer"
            role="separator"
            tabindex="0"
            aria-label=${this.resizeLabel || DEFAULT_PANEL_RESIZE_LABEL}
            aria-keyshortcuts=${ARROW_KEYS}
            @keydown=${this.#onResizeKey}
            @click=${this.#onHandleClick}
          ></div>`}`;
  }

  #part(name: string): HTMLElement | null {
    return (this.renderRoot as ParentNode | undefined)?.querySelector<HTMLElement>(`[part="${name}"]`) ?? null;
  }

  protected override dialogLabelElements(): readonly Element[] {
    const heading = this.#part('heading');
    const named = this.heading.trim() !== '' || [...this.children].some((child) => child.slot === 'heading' && child.textContent?.trim());
    return heading && named ? [heading] : [];
  }

  readonly #onHeadingSlot = (): void => this.requestUpdate();

  readonly #onCloseClick = (): void => void this.requestClose();

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.#layout();
  }

  // Open and close

  protected override didOpen(): void {
    super.didOpen();
    this.#layout();
    const dialog = this.#part('dialog');
    if (!dialog) return;
    this.#observer ??= new ResizeObserver(this.#layout);
    this.#observer.observe(dialog);
    // The content can grow inside a panel that keeps its size: it may scroll from then on.
    const inner = this.renderRoot.querySelector('.inner');
    if (inner) this.#observer.observe(inner);
    window.addEventListener('resize', this.#layout);
    // The browser gave the focus to the first thing in the dialog, the title bar. It is for the content.
    this.focusInitialContent(dialog as HTMLDialogElement, { preventScroll: true });
    // WebKit has scrolled to its own choice while it opened the dialog. The panel starts at the top, unless the app chose the control.
    if (!this.querySelector('[autofocus]')) this.#part('content')?.scrollTo(0, 0);
    dialog.addEventListener('pointerdown', this.#toFront, true);
    dialog.addEventListener('focusin', this.#toFront);
  }

  protected override didClose(): void {
    super.didClose();
    this.#openY = undefined;
    this.#observer?.disconnect();
    window.removeEventListener('resize', this.#layout);
    const dialog = this.#part('dialog');
    dialog?.removeEventListener('pointerdown', this.#toFront, true);
    dialog?.removeEventListener('focusin', this.#toFront);
    this.#stopDrag();
  }

  /** The panel closes: a pointer that still holds it moves it no more. */
  protected override exitMotion(): Promise<unknown> {
    this.#stopDrag();
    return super.exitMotion();
  }

  #stopDrag(): void {
    for (const tracker of this.#trackers) tracker.cancel();
    // The tracker ends a drag without a callback when the element is removed.
    this.#endDrag();
  }

  readonly #toFront = (): void => this.modalLayer.raise();

  // Place and size

  /** The room the panel lives in: the window. The story preview answers its frame. */
  protected panelRoom(): { width: number; height: number } {
    return { width: document.documentElement.clientWidth, height: window.innerHeight };
  }

  /** The limits now: the room inside the safe areas, and the smallest and largest size. The room wins over a minimum that does not fit. */
  #limits(dialog: Element): { left: number; top: number; right: number; bottom: number; minWidth: number; minHeight: number; maxWidth: number; maxHeight: number } {
    const style = getComputedStyle(dialog);
    const token = (name: string): number => parseFloat(style.getPropertyValue(name)) || 0;
    const room = this.panelRoom();
    const { safeArea } = readInsets(dialog);
    const [left, top, right, bottom] = [safeArea.left, safeArea.top, room.width - safeArea.right, room.height - safeArea.bottom];
    const minWidth = Math.min(given(this.minWidth) ?? token('--glass-size-panel-min-width'), right - left);
    const minHeight = Math.min(given(this.minHeight) ?? token('--glass-size-panel-min-height'), bottom - top);
    return {
      left,
      top,
      right,
      bottom,
      minWidth,
      minHeight,
      maxWidth: clamp(given(this.maxWidth) ?? Infinity, minWidth, right - left),
      maxHeight: clamp(given(this.maxHeight) ?? Infinity, minHeight, bottom - top),
    };
  }

  /** Puts the panel where the properties say, inside the window. Runs when a property, the window or the content changes. */
  readonly #layout = (): void => {
    const dialog = this.#part('dialog');
    if (!dialog || !this.modalLayer.open) return;
    const limits = this.#limits(dialog);
    const style = getComputedStyle(dialog);
    const token = (name: string): number => parseFloat(style.getPropertyValue(name)) || 0;
    const write = (name: string, value: string | null): void => {
      if (value === null) dialog.style.removeProperty(name);
      else if (dialog.style.getPropertyValue(name) !== value) dialog.style.setProperty(name, value);
    };
    const width = clamp(given(this.width) ?? token('--glass-size-panel-width'), limits.minWidth, limits.maxWidth);
    const wanted = given(this.height);
    write('--_w', String(width));
    write('--_h', wanted === undefined ? null : `${clamp(wanted, limits.minHeight, limits.maxHeight)}px`);
    write('--_min-h', `${limits.minHeight}px`);
    write('--_max-h', `${limits.maxHeight}px`);
    const height = dialog.offsetHeight;
    // Without a place it is in the middle, on whole px so the edges stay sharp.
    const x = clamp(given(this.x) ?? Math.round((limits.left + limits.right - width) / 2), limits.left, Math.max(limits.left, limits.right - width));
    // The middle is taken once: content that grows must not move the title bar.
    if (given(this.y) !== undefined) this.#openY = undefined;
    else this.#openY ??= Math.round((limits.top + limits.bottom - height) / 2);
    const y = clamp(given(this.y) ?? this.#openY ?? 0, limits.top, Math.max(limits.top, limits.bottom - height));
    write('--_x', String(x));
    write('--_y', String(y));
    this.#box = { x, y, width, height };
    this.#syncScroller();
    // The splitter pattern (S36) has one value: the width. The text says both sizes.
    // The other side stays where it is, so the room on the side of the corner counts too.
    const room = style.direction === 'rtl' ? x + width - limits.left : limits.right - x;
    const values = { valuemin: limits.minWidth, valuemax: Math.min(limits.maxWidth, room), valuenow: width, valuetext: `${Math.round(width)} × ${Math.round(height)}` };
    for (const [name, value] of Object.entries(values)) this.#part('resizer')?.setAttribute(`aria-${name}`, String(typeof value === 'number' ? Math.round(value) : value));
  };

  /** Content that scrolls and has no control in it is a Tab stop, so the keys can scroll it. Chromium and Firefox do that by themselves, Safari does not. */
  #syncScroller(): void {
    const content = this.#part('content');
    if (!content) return;
    const scrolls = content.scrollHeight > content.clientHeight || content.scrollWidth > content.clientWidth;
    // A native control, or an element that has its control in its shadow root.
    const hasControl = (): boolean => [...this.querySelectorAll('*')].some((element) => element.matches(FOCUSABLE) || element.shadowRoot?.delegatesFocus === true);
    if (scrolls && !hasControl()) content.tabIndex = 0;
    else content.removeAttribute('tabindex');
  }

  #moveTo(x: number, y: number): void {
    const dialog = this.#part('dialog');
    if (!dialog) return;
    const { left, top, right, bottom } = this.#limits(dialog);
    this.x = Math.round(clamp(x, left, Math.max(left, right - this.#box.width)));
    this.y = Math.round(clamp(y, top, Math.max(top, bottom - this.#box.height)));
  }

  /** Moves the edges of `#edge` by a distance, from the box `from`. The opposite edges stay where they are. */
  #resizeBy(from: PanelBox, dx: number, dy: number): void {
    const dialog = this.#part('dialog');
    if (!dialog) return;
    const limits = this.#limits(dialog);
    const right = from.x + from.width;
    const bottom = from.y + from.height;
    if (/[ew]/.test(this.#edge)) {
      const west = this.#edge.endsWith('w');
      const room = west ? right - limits.left : limits.right - from.x;
      const width = Math.round(clamp(from.width + (west ? -dx : dx), limits.minWidth, Math.min(limits.maxWidth, room)));
      this.width = width;
      this.x = Math.round(west ? right - width : from.x);
    }
    if (/[ns]/.test(this.#edge)) {
      const north = this.#edge.startsWith('n');
      const room = north ? bottom - limits.top : limits.bottom - from.y;
      const height = Math.round(clamp(from.height + (north ? -dy : dy), limits.minHeight, Math.min(limits.maxHeight, room)));
      this.height = height;
      this.y = Math.round(north ? bottom - height : from.y);
    }
  }

  /** The corner the resize button is in. */
  #cornerEdge(): PanelEdge {
    return getComputedStyle(this).direction === 'rtl' ? 'sw' : 'se';
  }

  #startDrag(state: 'moving' | 'resizing'): void {
    this.#start = this.#box;
    this.#lastClick = undefined;
    this.setCustomState(state, true);
  }

  #endDrag(): void {
    this.setCustomState('moving', false);
    this.setCustomState('resizing', false);
  }

  readonly #onMoveKey = (event: KeyboardEvent): void => {
    const step = dragKeyDelta(event);
    if (!step) return;
    event.preventDefault();
    this.#moveTo(this.#box.x + step.x, this.#box.y + step.y);
  };

  readonly #onResizeKey = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!event.repeat) [this.width, this.height] = [null, null];
      return;
    }
    if (event.key === 'Home' || event.key === 'End') {
      // The smallest and the largest size, from the corner: more than any window, the limits stop it.
      event.preventDefault();
      const far = event.key === 'End' ? 1e6 : -1e6;
      this.#edge = this.#cornerEdge();
      this.#resizeBy(this.#box, this.#edge === 'sw' ? -far : far, far);
      return;
    }
    const step = dragKeyDelta(event);
    if (!step) return;
    event.preventDefault();
    this.#edge = this.#cornerEdge();
    const { height, y } = this;
    this.#resizeBy(this.#box, step.x, step.y);
    // A key moves one side: a panel that is as high as its content stays so when only its width changes.
    if (step.y === 0) [this.height, this.y] = [height, y];
  };

  /**
   * Enter or Space on a handle (a click without a pointer), or the second of two clicks or taps, puts the panel back. The clicks are
   * counted here, because not every engine sends `dblclick` for two taps. A drag sends no click.
   */
  readonly #onHandleClick = (event: MouseEvent): void => {
    const handle = event.currentTarget;
    const last = this.#lastClick;
    this.#lastClick = { handle, x: event.clientX, y: event.clientY, time: event.timeStamp };
    if (event.detail !== 0) {
      const second = last?.handle === handle && event.timeStamp - last.time <= DOUBLE_CLICK_MS && Math.hypot(event.clientX - last.x, event.clientY - last.y) <= DOUBLE_CLICK_SLOP;
      if (!second) return;
    }
    this.#lastClick = undefined;
    if (handle === this.#part('mover')) void this.#resetPlace();
    else [this.width, this.height] = [null, null];
  };

  /** Back to where the panel opens. It travels there, unless motion is reduced or off. */
  async #resetPlace(): Promise<void> {
    const dialog = this.#part('dialog');
    const from = this.#box;
    [this.x, this.y] = [null, null];
    this.#openY = undefined;
    this.requestUpdate();
    await this.updateComplete;
    if (!dialog || !this.modalLayer.open || this.#motion.modeFor('drag') !== 'full') return;
    void this.#motion.run('drag', { x: 0, y: 0 }, { target: dialog, from: { x: from.x - this.#box.x, y: from.y - this.#box.y } });
  }
}
