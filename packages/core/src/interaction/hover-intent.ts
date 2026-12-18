/**
 * Hover intent: decides when a hover or focus help bubble (a tooltip) shows and hides (S09, C4-09).
 *
 * The rules, in one place:
 * - A mouse or pen over the anchor shows it after {@link TOOLTIP_DELAY_MS}, or at once while "warm": another
 *   bubble is open, or one closed less than {@link TOOLTIP_WARM_MS} ago (moving along a toolbar).
 * - Keyboard focus shows it at once, but only when the focused element matches `:focus-visible`. A tap focuses a
 *   button without `:focus-visible`, so touch never shows it.
 * - A touch pointer never shows it, and cancels a show that is waiting.
 * - It hides when the pointer leaves both the anchor and the bubble ({@link TOOLTIP_GRACE_MS} of grace, so the pointer
 *   can cross onto the bubble, WCAG 1.4.13 "hoverable"), on blur, on a press of the anchor and on Esc. The gap between
 *   anchor and bubble counts as hovering however slowly the pointer crosses it. It also hides when the open bubble's
 *   anchor is removed, hidden or becomes disabled or inert (no `focusout` or `pointerleave` comes then).
 * - There is no timer that hides it on its own (WCAG 1.4.13 "persistent").
 *
 * The controller only decides. The host shows and hides through {@link HoverIntentOptions.show} and
 * {@link HoverIntentOptions.hide}, and tells it about real open and close with {@link HoverIntentController.opened}
 * and {@link HoverIntentController.closed} so the warm state is right whoever closed the bubble.
 * Fires no events of its own (D: P6). Nothing here runs at load (D: Q24): the shared warm state is made on first use.
 */
import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { composedParent, composedRoots } from './composed-tree';

/** Hover time before a bubble shows (S09-e). */
export const TOOLTIP_DELAY_MS = 1000;
/** A bubble that closed less than this long ago keeps the next one "warm": it shows at once. */
export const TOOLTIP_WARM_MS = 300;
/** Time the pointer has to cross from the anchor onto the bubble (and back) before it hides. */
export const TOOLTIP_GRACE_MS = 100;

/** The state every controller shares: how many bubbles are open and when the last one closed. */
interface WarmState {
  open: number;
  closedAt: number;
}

let warm: WarmState | undefined;

/** Made on first use, not at load (Q24). */
function warmState(): WarmState {
  return (warm ??= { open: 0, closedAt: Number.NEGATIVE_INFINITY });
}

/** True while another bubble is open or one closed a moment ago. */
function isWarm(): boolean {
  const state = warmState();
  return state.open > 0 || performance.now() - state.closedAt < TOOLTIP_WARM_MS;
}

/** Options of {@link HoverIntentController}. */
export interface HoverIntentOptions {
  /** Shows the bubble. Called at most once until it is hidden. */
  show: () => void;
  /** Hides the bubble. */
  hide: () => void;
  /** True while the bubble is open. */
  isOpen: () => boolean;
}

/**
 * Hover and focus intent for one bubble. The host element is the bubble: its own pointer events keep it open.
 * Create it in the component constructor, then call {@link HoverIntentController.setAnchor} whenever the anchor changes.
 */
export class HoverIntentController implements ReactiveController {
  readonly #host: ReactiveControllerHost & HTMLElement;
  readonly #options: HoverIntentOptions;
  #anchor: Element | null = null;
  #connected = false;
  #showTimer: ReturnType<typeof setTimeout> | undefined;
  #hideTimer: ReturnType<typeof setTimeout> | undefined;
  #overAnchor = false;
  #overBubble = false;
  /** The pointer left the anchor or the bubble and is in the gap between them. */
  #overBridge = false;
  /** Set by a press of the anchor, cleared when the pointer leaves: no new show while the pointer stays. */
  #suppressed = false;
  /** Whether this bubble counted itself in the shared state. */
  #counted = false;
  /** Watch the open bubble's anchor for removal, hiding and `disabled` (see {@link HoverIntentController.opened}). */
  #resizeObserver: ResizeObserver | undefined;
  #mutationObserver: MutationObserver | undefined;

  constructor(host: ReactiveControllerHost & HTMLElement, options: HoverIntentOptions) {
    this.#host = host;
    this.#options = options;
    host.addController(this);
  }

  /** Lit lifecycle: listens on the bubble and, if an anchor is already set, on it. */
  hostConnected(): void {
    this.#connected = true;
    this.#host.addEventListener('pointerenter', this.#onBubbleEnter);
    this.#host.addEventListener('pointerleave', this.#onBubbleLeave);
    this.#listen(this.#anchor);
  }

  /** Lit lifecycle: removes every listener and timer. */
  hostDisconnected(): void {
    this.#connected = false;
    this.#host.removeEventListener('pointerenter', this.#onBubbleEnter);
    this.#host.removeEventListener('pointerleave', this.#onBubbleLeave);
    this.#unlisten(this.#anchor);
    this.#clearTimers();
    this.#overAnchor = false;
    this.#overBubble = false;
    this.closed();
  }

  /** Moves the listeners to a new anchor (or to none). Cancels what was pending for the old one. */
  setAnchor(anchor: Element | null): void {
    if (anchor === this.#anchor) return;
    this.#unlisten(this.#anchor);
    this.#anchor = anchor;
    this.#clearTimers();
    this.#overAnchor = false;
    this.#suppressed = false;
    this.#listen(anchor);
    if (this.#counted) this.#watchAnchor();
  }

  /** The host tells that the bubble is now open (by any cause). Counts it for the warm state. */
  opened(): void {
    if (this.#counted) return;
    this.#counted = true;
    warmState().open++;
    // Only a `manual` bubble needs its own Esc: the browser closes a `hint` popover on Esc, and an early hide here
    // would let the same Esc reach the `auto` popover below it.
    // The property too: where the browser has no `hint`, an attribute written as `hint` (a framework patching it) reads back as `manual`.
    if (this.#host.getAttribute('popover') === 'manual' || this.#host.popover === 'manual') document.addEventListener('keydown', this.#onKeydown, true);
    document.addEventListener('pointermove', this.#onPointerMove, { capture: true, passive: true });
    document.addEventListener('pointerout', this.#onPointerOut, true);
    this.#watchAnchor();
  }

  /**
   * While the bubble is open, hides it when the anchor is removed, hidden (no box any more) or becomes disabled or
   * inert. A removed element fires no `focusout` and no `pointerleave`, so without this the bubble would stay open
   * (a `manual` one has no light dismiss either). A `ResizeObserver` reports the anchor losing its box, also when
   * it is removed or an ancestor is hidden; a `MutationObserver` reports `disabled` and `inert`.
   */
  #watchAnchor(): void {
    this.#stopWatching();
    const anchor = this.#anchor;
    if (!anchor) return;
    const hadBox = anchor.getClientRects().length > 0;
    const wasBlocked = isBlocked(anchor);
    if (typeof ResizeObserver !== 'undefined' && hadBox) {
      // The first callback is the initial observation: it only sees the box that was there.
      this.#resizeObserver = new ResizeObserver(() => {
        if (!anchor.isConnected || anchor.getClientRects().length === 0) this.#hide();
      });
      this.#resizeObserver.observe(anchor);
    }
    if (typeof MutationObserver !== 'undefined' && !wasBlocked) {
      this.#mutationObserver = new MutationObserver(() => {
        if (isBlocked(anchor)) this.#hide();
      });
      // `disabled` (the anchor, or a `<fieldset disabled>` above it) and `inert` (the anchor or any ancestor): only these two
      // attributes, on every root above the anchor, so the page's other changes cost nothing.
      for (const root of composedRoots(anchor)) {
        this.#mutationObserver.observe(root, { attributes: true, attributeFilter: ['disabled', 'inert'], subtree: true });
      }
    }
  }

  #stopWatching(): void {
    this.#resizeObserver?.disconnect();
    this.#mutationObserver?.disconnect();
    this.#resizeObserver = undefined;
    this.#mutationObserver = undefined;
  }

  /** The host tells that the bubble is now closed (by any cause). */
  closed(): void {
    document.removeEventListener('keydown', this.#onKeydown, true);
    document.removeEventListener('pointermove', this.#onPointerMove, true);
    document.removeEventListener('pointerout', this.#onPointerOut, true);
    this.#overBridge = false;
    this.#stopWatching();
    this.#clearTimers();
    if (!this.#counted) return;
    this.#counted = false;
    const state = warmState();
    state.open = Math.max(0, state.open - 1);
    state.closedAt = performance.now();
  }

  #listen(anchor: Element | null): void {
    if (!anchor || !this.#connected) return;
    anchor.addEventListener('pointerenter', this.#onAnchorEnter as EventListener);
    anchor.addEventListener('pointerleave', this.#onAnchorLeave as EventListener);
    anchor.addEventListener('pointercancel', this.#onAnchorLeave as EventListener);
    anchor.addEventListener('pointerdown', this.#onAnchorDown as EventListener);
    anchor.addEventListener('focusin', this.#onFocusIn as EventListener);
    anchor.addEventListener('focusout', this.#onFocusOut as EventListener);
  }

  #unlisten(anchor: Element | null): void {
    if (!anchor) return;
    anchor.removeEventListener('pointerenter', this.#onAnchorEnter as EventListener);
    anchor.removeEventListener('pointerleave', this.#onAnchorLeave as EventListener);
    anchor.removeEventListener('pointercancel', this.#onAnchorLeave as EventListener);
    anchor.removeEventListener('pointerdown', this.#onAnchorDown as EventListener);
    anchor.removeEventListener('focusin', this.#onFocusIn as EventListener);
    anchor.removeEventListener('focusout', this.#onFocusOut as EventListener);
  }

  #clearTimers(): void {
    clearTimeout(this.#showTimer);
    clearTimeout(this.#hideTimer);
    this.#showTimer = undefined;
    this.#hideTimer = undefined;
  }

  #show(): void {
    clearTimeout(this.#showTimer);
    clearTimeout(this.#hideTimer);
    this.#showTimer = undefined;
    this.#hideTimer = undefined;
    if (!this.#options.isOpen()) this.#options.show();
  }

  #hide(): void {
    this.#clearTimers();
    if (this.#options.isOpen()) this.#options.hide();
  }

  /** Hides after the grace time, unless the pointer is on the anchor or the bubble again by then. */
  #hideSoon(): void {
    clearTimeout(this.#hideTimer);
    this.#hideTimer = setTimeout(() => {
      this.#hideTimer = undefined;
      if (!this.#overAnchor && !this.#overBubble) this.#hide();
    }, TOOLTIP_GRACE_MS);
  }

  readonly #onAnchorEnter = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') {
      // Touch never shows a bubble, and a show that was waiting is cancelled.
      clearTimeout(this.#showTimer);
      this.#showTimer = undefined;
      return;
    }
    this.#overAnchor = true;
    clearTimeout(this.#hideTimer);
    this.#hideTimer = undefined;
    if (this.#suppressed || this.#options.isOpen()) return;
    clearTimeout(this.#showTimer);
    if (isWarm()) this.#show();
    else this.#showTimer = setTimeout(() => this.#show(), TOOLTIP_DELAY_MS);
  };

  readonly #onAnchorLeave = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') return;
    this.#overAnchor = false;
    this.#suppressed = false;
    clearTimeout(this.#showTimer);
    this.#showTimer = undefined;
    this.#leave(event);
  };

  readonly #onAnchorDown = (event: PointerEvent): void => {
    // A press is a decision: the bubble goes, and it does not come back while the pointer stays.
    if (event.pointerType !== 'touch') this.#suppressed = true;
    this.#hide();
  };

  readonly #onBubbleEnter = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') return;
    this.#overBubble = true;
    clearTimeout(this.#hideTimer);
    this.#hideTimer = undefined;
  };

  readonly #onBubbleLeave = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') return;
    this.#overBubble = false;
    if (!this.#overAnchor) this.#leave(event);
  };

  /**
   * The pointer left the anchor or the bubble. While it is in the safe area between the two (the gap), it still counts
   * as hovering, however slowly it crosses (WCAG 1.4.13 "hoverable"). Otherwise the bubble hides after the grace time.
   */
  #leave(event: PointerEvent): void {
    if (!this.#options.isOpen()) return;
    this.#overBridge = this.#inBridge(event.clientX, event.clientY);
    if (this.#overBridge) {
      clearTimeout(this.#hideTimer);
      this.#hideTimer = undefined;
    } else {
      this.#hideSoon();
    }
  }

  /** While the pointer is in the gap and moves out of it (not onto the anchor or the bubble), the grace time starts. */
  readonly #onPointerMove = (event: PointerEvent): void => {
    if (event.pointerType === 'touch' || !this.#overBridge) return;
    if (this.#overAnchor || this.#overBubble) {
      this.#overBridge = false;
      return;
    }
    if (this.#inBridge(event.clientX, event.clientY)) return;
    this.#overBridge = false;
    this.#hideSoon();
  };

  /** The pointer left the window (`relatedTarget` null), maybe from the gap where no `pointerleave` of the anchor or the bubble comes: the grace time starts. */
  readonly #onPointerOut = (event: PointerEvent): void => {
    if (event.pointerType === 'touch' || event.relatedTarget !== null || !this.#options.isOpen()) return;
    this.#overAnchor = false;
    this.#overBubble = false;
    this.#overBridge = false;
    this.#hideSoon();
  };

  /** Whether a point is in the strip between the anchor and the bubble (their boxes do not overlap on that axis). */
  #inBridge(x: number, y: number): boolean {
    const anchor = this.#anchor?.getBoundingClientRect();
    if (!anchor) return false;
    const bubble = this.#host.getBoundingClientRect();
    const left = Math.min(anchor.left, bubble.left);
    const right = Math.max(anchor.right, bubble.right);
    const top = Math.min(anchor.top, bubble.top);
    const bottom = Math.max(anchor.bottom, bubble.bottom);
    const between = (a1: number, a2: number, b1: number, b2: number): [number, number] | null =>
      a2 <= b1 ? [a2, b1] : b2 <= a1 ? [b2, a1] : null;
    const vertical = between(anchor.top, anchor.bottom, bubble.top, bubble.bottom);
    if (vertical && x >= left && x <= right && y >= vertical[0] && y <= vertical[1]) return true;
    const horizontal = between(anchor.left, anchor.right, bubble.left, bubble.right);
    return !!horizontal && y >= top && y <= bottom && x >= horizontal[0] && x <= horizontal[1];
  }

  readonly #onFocusIn = (event: FocusEvent): void => {
    // The deepest focused element decides (a glass-button focuses its inner button in its shadow root).
    const target = event.composedPath()[0];
    if (!(target instanceof Element) || !focusVisible(target)) return;
    this.#show();
  };

  readonly #onFocusOut = (event: FocusEvent): void => {
    const next = event.relatedTarget;
    const anchor = this.#anchor;
    // Focus moving between parts of the anchor keeps the bubble.
    if (anchor && next instanceof Node && (anchor.contains(next) || anchor.shadowRoot?.contains(next))) return;
    this.#hide();
  };

  readonly #onKeydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || !this.#options.isOpen()) return;
    this.#hide();
    // The same Esc must not also close the `auto` popover below the bubble (the browser would, as the bubble is not on its stack).
    event.preventDefault();
  };
}

/** An anchor that can no longer be used: disabled or inert. */
function isBlocked(anchor: Element): boolean {
  if (anchor.hasAttribute('disabled') || anchor.matches(':disabled')) return true;
  for (let node: Node | null = anchor; node; node = composedParent(node)) {
    if (node instanceof Element && node.hasAttribute('inert')) return true;
  }
  return false;
}

/** `:focus-visible`, false in an engine that cannot parse it. */
function focusVisible(element: Element): boolean {
  try {
    return element.matches(':focus-visible');
  } catch {
    return false;
  }
}
