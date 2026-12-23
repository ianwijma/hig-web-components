import { css, type CSSResultGroup, type PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassPreferencesController } from '../a11y/preferences';
import { resolveSetting } from '../config/resolve';
import type { GlassSurfaceTail } from '../glass/renderer';
import { readInsets } from '../layout/insets';
import { SIZE_CLASS_BREAKPOINT_HORIZONTAL } from '../layout/size-class';
import type { MotionMap } from '../motion/motion-map';
import { GlassDialogBase } from './dialog-base';

/** Where the dialog sits: at the bottom edge of the window, next to the element that opened it, or in the middle. */
export type GlassDialogPlacement = 'bottom' | 'anchored' | 'centred';

const PLACEMENTS: readonly GlassDialogPlacement[] = ['bottom', 'anchored', 'centred'];

/** With less room than this next to the source (px) an anchored dialog that does not fit goes to the middle of the window. */
const MIN_ANCHORED_ROOM = 160;

/** The native `command` event. The TypeScript DOM lib does not have it yet. */
interface CommandEventLike extends Event {
  readonly command: string;
  readonly source: Element | null;
}

/**
 * Base class of the dialogs that change place with the room they have (B5, S21): `glass-action-sheet` and `glass-activity-view`. It is
 * abstract and has no tag. It is a {@link GlassDialogBase} (one modal native `<dialog>`), so focus, Esc, the scroll lock and the events
 * are the same in every place.
 *
 * - **Place.** The subclass says where the dialog goes (`resolvePlacement()`), read at each open: `bottom` (a floating card at the bottom edge),
 *   `anchored` (next to its source, like a popover) or `centred` (like an alert). It is shown as the custom state `placement-<place>`.
 * - **Source.** An anchored dialog points at the element that opened it: the argument of `show(source)`, else the button of a
 *   `commandfor` command, else the `source` property. Without a source that is on screen it is centred.
 * - **Why no CSS anchor positioning.** Anchor names are tree scoped: the `<dialog>` is in a shadow root and its source is in the page, so
 *   `position-anchor` does not find it. The page cannot scroll under a modal, so the place is computed once per open and again when the
 *   window or the dialog changes size. It is below the source when it fits there, else above, else on the side with more room (the
 *   content scrolls).
 * - **Tail.** `tail` is the arrow for the `glass-surface` (`drawsTail()`), with the popover's arrow tokens. None in forced colours. The
 *   subclass gives its surface the class `surface`, `.tail` and `data-tail-side`.
 * - **Closing.** `closedby` is `any` by default: a tap outside asks the dialog to close, like Esc.
 * - **Motion.** `bottom` slides, `anchored` grows out of its source, `centred` settles from a little larger. Reduce Motion: a fade.
 *
 * @cssstate placement-bottom - The dialog is a card at the bottom edge.
 * @cssstate placement-anchored - The dialog is next to its source.
 * @cssstate placement-centred - The dialog is in the middle of the window.
 *
 * @attr {'window' | 'container'} sheet-by - Whether the width of the window or of the container makes the dialog a bottom card (setting).
 */
export abstract class GlassAnchoredDialogBase extends GlassDialogBase {
  /** Movement and fade are CSS transitions of the dialog with these tokens (the slide of a bottom card uses `spring.smooth`). */
  static override motion: MotionMap = {
    enter: { token: 'spring.snappy' },
    exit: { token: 'fade' },
  };

  static override styles: CSSResultGroup = [
    GlassDialogBase.styles,
    css`
      dialog[part='dialog'] {
        --_margin: var(--glass-alert-margin);
        --_from-scale: 1;
        --_from-translate: 0 0;
        position: fixed;
        inset: 0;
        margin: auto;
        block-size: fit-content;
        /* Centred, so the larger of the two insets counts on both sides. */
        max-block-size: calc(100% - 2 * max(var(--_margin), var(--glass-space-safe-area-top), var(--glass-space-safe-area-bottom)));
        overflow: visible;
        outline: none;
        -webkit-tap-highlight-color: transparent;
        transition:
          opacity var(--glass-motion-fade-duration) var(--glass-motion-fade-easing),
          scale var(--glass-motion-snappy-duration) var(--glass-motion-snappy-easing),
          translate var(--glass-motion-smooth-duration) var(--glass-motion-smooth-easing);
      }
      dialog[part='dialog'][open] {
        display: flex;
        flex-direction: column;
      }
      dialog[part='dialog']:is(:modal, [data-glass-modal]) {
        scale: 1;
        translate: 0 0;
      }
      @starting-style {
        dialog[part='dialog']:is(:modal, [data-glass-modal]) {
          scale: var(--_from-scale);
          translate: var(--_from-translate);
        }
      }

      :host(:state(placement-centred)) dialog[part='dialog'] {
        --_from-scale: var(--glass-alert-from-scale);
      }

      /* The place is computed (see the class): plain numbers of px from the edges of the room, physical like the rectangles they come from. */
      :host(:state(placement-anchored)) dialog[part='dialog'] {
        --_margin: var(--glass-space-bar-gap);
        --_from-scale: 0.9;
        --glass-modal-scrim: transparent;
        inset: auto;
        left: calc(var(--_x, 0) * 1px);
        top: calc(var(--_y, 0) * 1px);
        margin: 0;
        max-block-size: calc(var(--_room, 100000) * 1px);
        transform-origin: var(--_origin, 50% 0);
      }

      :host(:state(placement-bottom)) dialog[part='dialog'] {
        --_edge: max(var(--_margin), var(--glass-space-safe-area-bottom));
        --_from-translate: 0 calc(100% + var(--_edge));
        inset: auto 0 var(--_edge) 0;
        margin: 0 auto;
        max-block-size: calc(100% - var(--_edge) - max(var(--_margin), var(--glass-space-safe-area-top)));
      }
      :host(:state(placement-bottom)) dialog[part='dialog'][data-closing] {
        translate: var(--_from-translate);
      }
      /* It slides at full strength, like a sheet. Only its scrim fades. */
      :host(:state(placement-bottom):state(motion-full)) dialog[part='dialog'] {
        opacity: 1;
      }
      @starting-style {
        :host(:state(placement-bottom):state(motion-full)) dialog[part='dialog']:is(:modal, [data-glass-modal]) {
          opacity: 1;
        }
      }

      /* Reduce Motion: the fade stays, the movement goes. Motion none: nothing moves. */
      :host(:is(:state(motion-reduced), :state(motion-none)):is(:state(placement-bottom), :state(placement-anchored), :state(placement-centred))) dialog[part='dialog'] {
        --_from-scale: 1;
        --_from-translate: 0 0;
      }
      /* The motion rules of the modal styles come first; these are the same rules with the transitions above, so they go last. */
      dialog[part='dialog'][data-glass-motion='none'],
      dialog[part='dialog'][data-glass-instant] {
        transition: none;
      }

      .surface {
        display: flex;
        flex-direction: column;
        flex: 0 1 auto;
        min-block-size: 0;
      }
      .surface::part(content) {
        display: flex;
        flex-direction: column;
        flex: 1 1 auto;
        min-block-size: 0;
      }
      /* The arrow is part of the box of the surface: it reaches out of the dialog by its height, and the content stays where it is. */
      .surface[data-tail-side='top'] {
        margin-block-start: calc(var(--_arrow, 0) * -1px);
        padding-block-start: calc(var(--_arrow, 0) * 1px);
      }
      .surface[data-tail-side='bottom'] {
        margin-block-end: calc(var(--_arrow, 0) * -1px);
        padding-block-end: calc(var(--_arrow, 0) * 1px);
      }

      /* Forced colours: system colours and a line around the dialog. The box only: the property is inherited, so the content gets it back. */
      @media (forced-colors: active) {
        dialog[part='dialog'] {
          forced-color-adjust: none;
          background: Canvas;
          color: CanvasText;
          border: var(--glass-width-stroke) solid CanvasText;
        }
        .body {
          forced-color-adjust: auto;
          color: CanvasText;
        }
      }
    `,
  ];

  /** The element an anchored dialog points at when `show()` gets none and no `commandfor` button opened it. */
  @property({ attribute: false })
  accessor source: Element | null = null;

  readonly #preferences = new GlassPreferencesController(this);
  /** The button of a `--show` command that is on its way to `show()`. */
  #invoker: Element | null = null;
  /** The source of this open. */
  #anchor: Element | null = null;
  /** What the subclass asked for at this open. An anchored dialog can still end up centred. */
  #wanted: GlassDialogPlacement = 'centred';
  #placement: GlassDialogPlacement = 'centred';
  #tail: GlassSurfaceTail | null = null;
  #observer: ResizeObserver | undefined;

  constructor() {
    super();
    this.closedBy = 'any';
    // The base calls `show()` for a `--show` command without its button: note it first (this listener is older than the base's).
    this.addEventListener('command', (event) => {
      const { command, source } = event as CommandEventLike;
      if (command === '--show' || command === '--show-modal') this.#invoker = source;
    });
  }

  /** Where the dialog goes at this open. Called by `show()`. */
  protected abstract resolvePlacement(): GlassDialogPlacement;

  /** Whether an anchored dialog has an arrow. Default: yes. */
  protected drawsTail(): boolean {
    return true;
  }

  /** The custom property with the corner radius of the surface: the arrow stays clear of the corners. */
  protected tailRadiusToken(): string {
    return '--glass-radius-alert';
  }

  /** Where the dialog is now, or was at its last open. */
  protected get placement(): GlassDialogPlacement {
    return this.#placement;
  }

  /** The arrow of the surface now, or `null`. */
  protected get tail(): GlassSurfaceTail | null {
    return this.#tail;
  }

  /** The room the dialog lives in: the window. The story preview answers its frame. */
  protected placementRoom(): DOMRectReadOnly {
    return new DOMRectReadOnly(0, 0, document.documentElement.clientWidth, window.innerHeight);
  }

  /** Whether the width is compact, by the window or by the container (the `sheetBy` setting, as for a popover: G15a-a). */
  protected isCompact(): boolean {
    if (resolveSetting(this, 'sheetBy') === 'container') return this.horizontalSizeClass === 'compact';
    return window.innerWidth < SIZE_CLASS_BREAKPOINT_HORIZONTAL;
  }

  /** The source of the open that starts now: the argument of `show()`, else the button of the command that is on its way. The button counts once. */
  protected takeSource(source: Element | undefined): Element | undefined {
    const taken = source ?? this.#invoker ?? undefined;
    this.#invoker = null;
    return taken;
  }

  /**
   * Opens the dialog as a modal. Resolves `true` when it is open, `false` when something refused it.
   *
   * @param source - The element an anchored dialog points at, for this open. Default: the `commandfor` button that opens it, else the `source` property.
   */
  override show(source?: Element): Promise<boolean> {
    const anchor = this.takeSource(source) ?? this.source;
    if (!this.modalLayer.open) {
      this.#anchor = anchor;
      this.#wanted = this.resolvePlacement();
      this.#setPlacement(this.#wanted === 'anchored' && !this.#anchorBox() ? 'centred' : this.#wanted);
    }
    return super.show();
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    for (const name of PLACEMENTS) this.setCustomState(`placement-${name}`, name === this.#placement);
  }

  protected override didOpen(): void {
    super.didOpen();
    this.#place();
    if (this.#wanted !== 'anchored') return;
    const dialog = this.renderRoot.querySelector('dialog');
    this.#observer ??= new ResizeObserver(this.#place);
    if (dialog) this.#observer.observe(dialog);
    window.addEventListener('resize', this.#place);
  }

  protected override didClose(): void {
    super.didClose();
    this.#observer?.disconnect();
    window.removeEventListener('resize', this.#place);
    this.#anchor = null;
  }

  #setPlacement(placement: GlassDialogPlacement): void {
    if (placement === this.#placement) return;
    this.#placement = placement;
    this.requestUpdate();
  }

  #setTail(tail: GlassSurfaceTail | null): void {
    const last = this.#tail;
    if (tail?.side === last?.side && tail?.offset === last?.offset && tail?.width === last?.width && tail?.height === last?.height) return;
    this.#tail = tail;
    this.requestUpdate();
  }

  /** The box of the source, or `null` when it is gone or not rendered. */
  #anchorBox(): DOMRect | null {
    if (!this.#anchor?.isConnected) return null;
    const box = this.#anchor.getBoundingClientRect();
    return box.width > 0 || box.height > 0 ? box : null;
  }

  /** Puts an anchored dialog next to its source. Reads layout sizes, which the open scale does not change. */
  readonly #place = (): void => {
    const dialog = this.renderRoot.querySelector('dialog');
    if (!dialog || this.#wanted !== 'anchored') {
      this.#setTail(null);
      return;
    }
    const anchor = this.#anchorBox();
    if (!anchor) return this.#centre();
    const style = getComputedStyle(dialog);
    const px = (name: string): number => parseFloat(style.getPropertyValue(name)) || 0;
    const dpr = window.devicePixelRatio || 1;
    const hasTail = this.drawsTail() && !this.#preferences.value.forcedColors;
    // In whole device pixels, like the popover's: an edge of the glass on half a pixel is drawn differently from frame to frame.
    const arrow = hasTail ? Math.round(px('--glass-popover-arrow-height') * dpr) / dpr : 0;
    const margin = px('--glass-space-bar-gap');
    const room = this.placementRoom();
    const { safeArea } = readInsets(dialog);
    const edge = { top: Math.max(margin, safeArea.top), bottom: Math.max(margin, safeArea.bottom), left: Math.max(margin, safeArea.left), right: Math.max(margin, safeArea.right) };

    dialog.style.removeProperty('--_room');
    const width = dialog.offsetWidth;
    const natural = dialog.offsetHeight;
    const below = room.bottom - edge.bottom - (anchor.bottom + margin + arrow);
    const above = anchor.top - margin - arrow - (room.top + edge.top);
    const isBelow = natural <= below || (natural > above && below >= above);
    const available = isBelow ? below : above;
    if (available < Math.min(natural, MIN_ANCHORED_ROOM)) return this.#centre();
    const height = Math.min(natural, available);
    if (natural > available) dialog.style.setProperty('--_room', String(available));

    const centre = anchor.left + anchor.width / 2;
    const left = Math.max(room.left + edge.left, Math.min(centre - width / 2, room.right - edge.right - width));
    const top = isBelow ? anchor.bottom + margin + arrow : anchor.top - margin - arrow - height;
    dialog.style.setProperty('--_x', String(Math.round(left - room.left)));
    dialog.style.setProperty('--_y', String(Math.round(top - room.top)));
    dialog.style.setProperty('--_arrow', String(arrow));
    dialog.style.setProperty('--_origin', `${centre - left}px ${isBelow ? -arrow : height + arrow}px`);
    this.#setPlacement('anchored');
    if (!hasTail) return this.#setTail(null);
    const arrowWidth = px('--glass-popover-arrow-width');
    const clear = Math.min(px(this.tailRadiusToken()) + arrowWidth / 2, width / 2);
    const offset = Math.round(Math.max(clear, Math.min(centre - left, width - clear)));
    this.#setTail({ side: isBelow ? 'top' : 'bottom', offset, width: arrowWidth, height: arrow });
  };

  #centre(): void {
    this.#setTail(null);
    this.#setPlacement('centred');
  }
}
