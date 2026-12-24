/**
 * Scroll handoff: who gets a vertical touch gesture inside a draggable panel, the panel or the content scroller (S11).
 *
 * A bottom sheet has two things that want the same finger: the sheet (drag to resize or dismiss) and a scroller in its
 * content. The decision is made once per gesture, on the first move past the slop, from the scrollable ancestors of
 * the pressed element inside the panel (looking through shadow roots and slots):
 *
 * - no scroller (or none that can scroll) -> the sheet drags;
 * - every scroller is at its top and the finger moves down -> the sheet drags (one that is scrolled down, an inner list
 *   or the content around it, scrolls first: the browser chains the scroll to it);
 * - the finger moves up and the sheet can still grow (`canExpand`) -> the sheet drags (expands, UIKit default);
 * - otherwise -> the scroller scrolls natively, and the sheet does nothing for this gesture;
 * - a press that the panel does not drag from (`canDrag` false: a text field keeps its pointer) -> the browser's;
 * - a mouse or a pen cannot scroll by dragging, so the sheet drags; a mostly horizontal move is not the sheet's.
 *
 * When the answer is `drag`, the first `touchmove` is cancelled (a non-passive listener), so the browser does not start
 * its pan and the pointer events go on, for a `DragTracker`. Known limit of the web: a scroll that has started cannot be
 * taken over by the sheet in the same touch (the browser makes `touchmove` non-cancelable and sends `pointercancel`).
 * UIKit hands over in the middle of a gesture; here it happens at the start only. Wheel and trackpad scrolling never
 * reach this helper: it listens to `pointerdown` and `touchmove` only.
 *
 * Use it next to a `DragTracker`: `onStart` asks `handoff.decide(state.event)` and calls `drag.cancel()` for `scroll`.
 * The decision is the same wherever it is asked first. The panel sets `touch-action: pan-y` on the part that holds the
 * scroller, so the browser may pan it.
 *
 * Nothing here runs at load (D: Q24): listeners are added when the host connects. The helper does not read
 * `defaultPrevented` of any event, so an ancestor that prevents `pointerdown` or `touchmove` does not change the decision.
 */
import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { DEFAULT_SLOP } from './thresholds';

/** `pending` until the first move past the slop of a gesture; then `drag` (the panel's) or `scroll` (the content's). */
export type HandoffDecision = 'pending' | 'drag' | 'scroll';

/** The part of a pointer event or a touch that the helper reads. */
export interface HandoffPoint {
  readonly clientX: number;
  readonly clientY: number;
}

/** Options of {@link ScrollHandoff}. */
export interface ScrollHandoffOptions {
  /** The element that listens: the panel. The host by default. A function is resolved on connect and after each update, for parts in the shadow root. */
  target?: HTMLElement | (() => HTMLElement | null | undefined);
  /** Whether the panel can still grow, so a move up is its drag (the sheet is not at its largest detent). Default: it cannot. */
  canExpand?: () => boolean;
  /** Whether the helper acts (the `gestures` setting). When it returns false every gesture is the content's. Default: always. */
  enabled?: () => boolean;
  /**
   * Whether the panel drags from this press at all. Give the same answer as `shouldStart` of the `DragTracker`: a press
   * the panel does not drag from (a text field that keeps its pointer) is the content's, so the browser may scroll.
   * Default: every press.
   */
  canDrag?: (event: PointerEvent) => boolean;
  /** Distance in px before a pointer move decides. Default `DEFAULT_SLOP`. */
  slop?: number;
  /** Called once per gesture, when it is decided. */
  onDecision?(decision: 'drag' | 'scroll', point: HandoffPoint): void;
}

/** A touch that has moved this far decides on its first `touchmove`: the browser sends that event only after its own slop, and it is the only cancelable one. */
export const TOUCH_DECISION_MIN = 4;

/** Whether an element scrolls vertically: its `overflow-y` allows it and it has something to scroll. */
function scrollsVertically(element: HTMLElement): boolean {
  if (element.scrollHeight <= element.clientHeight) return false;
  return /^(auto|scroll|overlay)$/.test(getComputedStyle(element).overflowY);
}

/**
 * The nearest element that scrolls vertically on the way from the pressed element up to `root` (inclusive), in the
 * composed path (through shadow roots and slots). `null` when there is none.
 *
 * @param path - `event.composedPath()` of the press.
 * @param root - The panel. The search stops there.
 */
export function nearestScroller(path: readonly EventTarget[], root: Element): HTMLElement | null {
  return scrollersInPath(path, root)[0] ?? null;
}

/**
 * Every element that scrolls vertically on the way from the pressed element up to `root` (inclusive), nearest first, in
 * the composed path (through shadow roots and slots).
 *
 * @param path - `event.composedPath()` of the press.
 * @param root - The panel. The search stops there.
 */
export function scrollersInPath(path: readonly EventTarget[], root: Element): HTMLElement[] {
  const found: HTMLElement[] = [];
  for (const node of path) {
    if (node instanceof HTMLElement && scrollsVertically(node)) found.push(node);
    if (node === root) break;
  }
  return found;
}

/** What one gesture remembers. */
interface Gesture {
  readonly pointerId: number;
  readonly pointerType: string;
  readonly startX: number;
  readonly startY: number;
  /** The scrollers around the press, nearest first. */
  readonly scrollers: readonly HTMLElement[];
  decision: HandoffDecision;
}

/** The scroll handoff controller. See the file comment. */
export class ScrollHandoff implements ReactiveController {
  /** The host that owns the helper. */
  readonly host: ReactiveControllerHost & HTMLElement;
  readonly #options: ScrollHandoffOptions;
  #listening: HTMLElement | undefined;
  #gesture: Gesture | undefined;

  constructor(host: ReactiveControllerHost & HTMLElement, options: ScrollHandoffOptions = {}) {
    this.host = host;
    this.#options = options;
    host.addController(this);
  }

  /** The decision of the gesture that is under way: `pending` before the slop, and when no gesture runs. */
  get decision(): HandoffDecision {
    return this.#gesture?.decision ?? 'pending';
  }

  /** Lit lifecycle: starts listening on the target. */
  hostConnected(): void {
    this.#attach();
  }

  /** Lit lifecycle: stops listening. A gesture in progress is forgotten. */
  hostDisconnected(): void {
    this.#reset();
    this.#detach();
  }

  /** Lit lifecycle: picks up a target that only exists after the first render. */
  hostUpdated(): void {
    this.#attach();
  }

  /**
   * The decision for the current gesture at this pointer position. Decides at the first call past the slop and gives
   * the same answer afterwards, so a `DragTracker` and this helper agree whoever asks first. `pending` while the
   * pointer is inside the slop, or when no gesture was pressed on the target.
   *
   * @param point - A pointer event or a touch.
   */
  decide(point: HandoffPoint): HandoffDecision {
    return this.#decide(point, this.#options.slop ?? DEFAULT_SLOP);
  }

  #decide(point: HandoffPoint, slop: number): HandoffDecision {
    const gesture = this.#gesture;
    if (!gesture) return 'pending';
    if (gesture.decision !== 'pending') return gesture.decision;
    const dx = point.clientX - gesture.startX;
    const dy = point.clientY - gesture.startY;
    if (Math.hypot(dx, dy) < slop) return 'pending';
    gesture.decision = this.#choose(gesture, dx, dy);
    this.#options.onDecision?.(gesture.decision, point);
    return gesture.decision;
  }

  #choose(gesture: Gesture, dx: number, dy: number): 'drag' | 'scroll' {
    if (this.#options.enabled && !this.#options.enabled()) return 'scroll';
    // A mostly horizontal move is for a horizontal scroller or a swipe, not for the panel.
    if (Math.abs(dx) > Math.abs(dy)) return 'scroll';
    // A mouse or a pen cannot pan a scroller by dragging.
    if (gesture.pointerType !== 'touch') return 'drag';
    if (gesture.scrollers.length === 0) return 'drag';
    // Down: the sheet's only when no scroller around the press can scroll up any more.
    if (dy > 0) return gesture.scrollers.every((scroller) => scroller.scrollTop <= 0) ? 'drag' : 'scroll';
    return this.#options.canExpand?.() ? 'drag' : 'scroll';
  }

  #resolveTarget(): HTMLElement | undefined {
    const target = this.#options.target;
    const resolved = typeof target === 'function' ? target() : (target ?? this.host);
    return resolved ?? undefined;
  }

  /** Listens on the current target, moving the listeners when the target changed. */
  #attach(): void {
    const target = this.#resolveTarget();
    if (target === this.#listening) return;
    this.#reset();
    this.#detach();
    if (!target) return;
    this.#listening = target;
    // Capture: the press is recorded before a handler of the content can stop it.
    target.addEventListener('pointerdown', this.#onDown, true);
    target.addEventListener('touchmove', this.#onTouchMove, { passive: false });
  }

  #detach(): void {
    this.#listening?.removeEventListener('pointerdown', this.#onDown, true);
    this.#listening?.removeEventListener('touchmove', this.#onTouchMove);
    this.#listening = undefined;
  }

  /** The listeners of a pointer in progress are on the document: it can leave the target before the slop, and the up can land elsewhere. */
  #listen(add: boolean): void {
    const doc = this.#listening?.ownerDocument;
    if (!doc) return;
    const method = add ? 'addEventListener' : 'removeEventListener';
    doc[method]('pointermove', this.#onMove as EventListener);
    doc[method]('pointerup', this.#onEnd as EventListener);
    doc[method]('pointercancel', this.#onEnd as EventListener);
  }

  #reset(): void {
    if (this.#gesture) this.#listen(false);
    this.#gesture = undefined;
  }

  readonly #onDown = (event: PointerEvent): void => {
    const target = this.#listening;
    if (!target) return;
    // A second finger while the first is undecided is a pinch or a two finger scroll: not the panel's.
    if (!event.isPrimary) {
      const gesture = this.#gesture;
      if (gesture?.pointerType === 'touch' && gesture.decision === 'pending') {
        gesture.decision = 'scroll';
        this.#options.onDecision?.('scroll', event);
      }
      return;
    }
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    // A pointer whose end was never seen: start over.
    this.#reset();
    // A press the panel does not drag from is the browser's from the start: its `touchmove` is never cancelled.
    const own = this.#options.canDrag ? !this.#options.canDrag(event) : false;
    this.#gesture = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      startX: event.clientX,
      startY: event.clientY,
      scrollers: own ? [] : scrollersInPath(event.composedPath(), target),
      decision: own ? 'scroll' : 'pending',
    };
    this.#listen(true);
    if (own) this.#options.onDecision?.('scroll', event);
  };

  readonly #onMove = (event: PointerEvent): void => {
    if (event.pointerId !== this.#gesture?.pointerId) return;
    this.decide(event);
  };

  readonly #onEnd = (event: PointerEvent): void => {
    if (event.pointerId === this.#gesture?.pointerId) this.#reset();
  };

  /** The first `touchmove` of a gesture that is the panel's is cancelled, so the browser does not start a pan. */
  readonly #onTouchMove = (event: TouchEvent): void => {
    const gesture = this.#gesture;
    if (!gesture || gesture.pointerType !== 'touch' || event.touches.length !== 1) return;
    const decision = this.#decide(event.touches[0]!, Math.min(this.#options.slop ?? DEFAULT_SLOP, TOUCH_DECISION_MIN));
    if (decision === 'drag' && event.cancelable) event.preventDefault();
  };
}
