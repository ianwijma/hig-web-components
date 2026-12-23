/**
 * Resize handle: the window splitter that sets the width of a column (APG window splitter, S36-d, S37).
 *
 * One helper for every element that has a draggable edge: the panes of a split view (`GlassPaneBase`) and the sidebar. It holds
 * what they share: which way a pointer drag or an arrow key moves the edge (the edge it is on and the text direction decide),
 * the steps of the keys (10 px, Shift 50 px, Home the minimum, End the maximum) and the pointer drag through
 * {@link DragTracker}. The element keeps its own state: it says what the width is now, what the limits are and how to write a
 * new width, and renders the `role="separator"` element itself.
 *
 * Fires no event (D: P6). Nothing here runs at load (D: Q24).
 */
import { css, type ReactiveControllerHost } from 'lit';
import { DragTracker } from '../gestures/drag-tracker';
import { DEFAULT_SLOP } from '../gestures/thresholds';

/** Two taps on the handle within this time (ms) and this distance (px) are a double tap that resets the width (S36-g). */
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_SLOP = 30;

/**
 * The look of the element with `part="divider"` that carries the handle: a hit area (8 px with a fine pointer, the hit target with
 * a coarse one) with a thin accent line while it is hot (hover, focus, drag). The element that adds this to its styles puts the
 * handle on an edge (`inset-inline-start` or `-end`) and draws the line the column has. The drag state is the custom state `resizing`.
 */
export const resizeDividerStyles = css`
  :host {
    --_glass-divider-hit: var(--glass-size-split-divider-hit);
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
  /* The visible line is the border of the column; the divider shows an accent line while it is hot. */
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
`;

/** px per arrow key press on the handle, and with Shift (APG window splitter, S36-d). */
export const RESIZE_KEY_STEP = 10;
export const RESIZE_KEY_STEP_LARGE = 50;

/** Which edge of the column the handle sits on: its trailing edge (a split pane, the sidebar) or its leading edge (the inspector). */
export type GlassResizeEdge = 'leading' | 'trailing';

/** +1 when a move to the right (a larger x) widens the column, -1 when it narrows it. The edge and the text direction decide. */
export function resizeEdgeSign(host: Element, edge: GlassResizeEdge): 1 | -1 {
  const rtl = getComputedStyle(host).direction === 'rtl';
  return (edge === 'trailing') !== rtl ? 1 : -1;
}

/** What {@link resizeKeyWidth} needs to know. */
export interface ResizeKeyState {
  /** The width now, in px. */
  readonly width: number;
  /** The smallest and the largest width, in px. */
  readonly min: number;
  readonly max: number;
  /** The sign of {@link resizeEdgeSign}. */
  readonly sign: 1 | -1;
}

/**
 * The width a key press asks for, or `null` when the key is not a resize key. Arrow Left and Right change the width by 10 px (Shift:
 * 50 px) towards the direction the edge moves, so it follows right-to-left text and the edge the handle is on. Home is the minimum,
 * End the maximum. Control, Alt and Meta belong to the browser (Alt+ArrowLeft is "back").
 */
export function resizeKeyWidth(event: KeyboardEvent, state: ResizeKeyState): number | null {
  if (event.ctrlKey || event.altKey || event.metaKey) return null;
  const step = event.shiftKey ? RESIZE_KEY_STEP_LARGE : RESIZE_KEY_STEP;
  switch (event.key) {
    case 'ArrowRight':
      return state.width + step * state.sign;
    case 'ArrowLeft':
      return state.width - step * state.sign;
    case 'Home':
      return state.min;
    case 'End':
      return state.max;
    default:
      return null;
  }
}

/** Options of {@link ResizeHandleController}. */
export interface ResizeHandleOptions {
  /** The handle element (a part in the shadow root). It is not always there, so it is looked up each time. */
  handle: () => HTMLElement | null | undefined;
  /** The edge the handle is on. */
  edge: () => GlassResizeEdge;
  /** The width on screen now, in px: where a drag or a key press starts from. */
  width: () => number;
  /** The smallest and the largest width, in px. */
  min: () => number;
  max: () => number;
  /** Writes a width (already a whole number of px; the owner clamps it). */
  setWidth: (width: number) => void;
  /**
   * Puts the width back to its default (S36-g, WCAG 2.5.7). When given, an element that binds `dblclick`, `pointerdown`,
   * `pointerup` and `pointercancel` of the controller to its handle gets a double click (mouse) and a double tap (touch, pen) reset.
   */
  reset?: () => void;
  /** A pointer drag started (the slop is passed). */
  onStart?: () => void;
  /** A pointer drag moved: the width the pointer asks for, not clamped. The owner usually calls `setWidth` with it. */
  onMove?: (wanted: number) => void;
  /** The drag ended: the last width the pointer asked for (not clamped). */
  onEnd?: (wanted: number) => void;
  /** The drag was interrupted. */
  onCancel?: () => void;
}

/**
 * The pointer drag and the keys of a resize handle. Create it in the constructor of the element; render the handle with
 * `@keydown=${this.resize.keydown}` and the separator attributes of the element.
 */
export class ResizeHandleController {
  readonly #host: ReactiveControllerHost & HTMLElement;
  readonly #options: ResizeHandleOptions;
  #start = 0;
  #wanted = 0;
  /** The press in progress, the last tap, whether the press became a drag, and when the last drag ended (S36-g). */
  #down: { x: number; y: number; time: number } | undefined;
  #lastTap: { x: number; y: number; time: number } | undefined;
  #dragged = false;
  #dragEnd = Number.NEGATIVE_INFINITY;
  readonly #tracker: DragTracker;

  constructor(host: ReactiveControllerHost & HTMLElement, options: ResizeHandleOptions) {
    this.#host = host;
    this.#options = options;
    // The tracker registers itself with the host.
    this.#tracker = new DragTracker(host, {
      target: () => options.handle(),
      axis: 'x',
      onStart: () => {
        this.#start = options.width();
        this.#wanted = this.#start;
        this.#dragged = true;
        this.#lastTap = undefined;
        options.onStart?.();
      },
      onMove: (state) => {
        this.#wanted = this.#start + state.dx * this.sign;
        if (options.onMove) options.onMove(this.#wanted);
        else options.setWidth(this.#wanted);
      },
      onEnd: () => {
        this.#dragEnd = performance.now();
        options.onEnd?.(this.#wanted);
      },
      onCancel: () => options.onCancel?.(),
    });
  }

  /** Stops the controller for good (its pointer listeners go and the host lets go of it). For an element that makes handles while it lives, like a table. */
  dispose(): void {
    this.#tracker.dispose();
  }

  /** The sign of a drag to the right for this handle. */
  get sign(): 1 | -1 {
    return resizeEdgeSign(this.#host, this.#options.edge());
  }

  /** The state a key press reads: the width on screen, the limits and the direction. */
  get keyState(): ResizeKeyState {
    return { width: this.#options.width(), min: this.#options.min(), max: this.#options.max(), sign: this.sign };
  }

  #reset(): void {
    this.#lastTap = undefined;
    this.#options.reset?.();
  }

  /** A double click with a mouse resets the width (S36-g). Not when it follows the end of a drag. */
  readonly dblclick = (event: MouseEvent): void => {
    if (this.#dragged || event.timeStamp - this.#dragEnd < DOUBLE_TAP_MS * 2) return;
    this.#reset();
  };

  /** Pointerdown of the handle: starts a press that may become a tap (S36-g). */
  readonly pointerdown = (event: PointerEvent): void => {
    this.#down = { x: event.clientX, y: event.clientY, time: event.timeStamp };
    this.#dragged = false;
  };

  /**
   * A double tap (touch or pen) resets the width (S36-g). Detected here because not every engine fires `dblclick` for a double tap.
   * A press that moved past the slop, or became a drag, is no tap and cancels a pending first tap.
   */
  readonly pointerup = (event: PointerEvent): void => {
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
      this.#reset();
      return;
    }
    this.#lastTap = { x: event.clientX, y: event.clientY, time: event.timeStamp };
  };

  /** A cancelled press (the browser took it for a scroll or a zoom) is no tap and ends a pending first tap. */
  readonly pointercancel = (): void => {
    this.#down = undefined;
    this.#lastTap = undefined;
  };

  /** Keydown of the handle: arrows, Shift+arrows, Home and End. Other keys are left alone. */
  readonly keydown = (event: KeyboardEvent): void => {
    const next = resizeKeyWidth(event, this.keyState);
    if (next === null) return;
    event.preventDefault();
    this.#options.setWidth(next);
  };
}
