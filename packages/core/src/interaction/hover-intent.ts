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
 *   can cross onto the bubble, WCAG 1.4.13 "hoverable"), on blur, on a press of the anchor and on Esc.
 * - There is no timer that hides it on its own (WCAG 1.4.13 "persistent").
 *
 * The controller only decides. The host shows and hides through {@link HoverIntentOptions.show} and
 * {@link HoverIntentOptions.hide}, and tells it about real open and close with {@link HoverIntentController.opened}
 * and {@link HoverIntentController.closed} so the warm state is right whoever closed the bubble.
 * Fires no events of its own (D: P6). Nothing here runs at load (D: Q24): the shared warm state is made on first use.
 */
import type { ReactiveController, ReactiveControllerHost } from 'lit';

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
  /** Set by a press of the anchor, cleared when the pointer leaves: no new show while the pointer stays. */
  #suppressed = false;
  /** Whether this bubble counted itself in the shared state. */
  #counted = false;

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
  }

  /** The host tells that the bubble is now open (by any cause). Counts it for the warm state. */
  opened(): void {
    if (this.#counted) return;
    this.#counted = true;
    warmState().open++;
    // Only a `manual` bubble needs its own Esc: the browser closes a `hint` popover on Esc, and an early hide here
    // would let the same Esc reach the `auto` popover below it.
    if (this.#host.getAttribute('popover') === 'manual') document.addEventListener('keydown', this.#onKeydown, true);
  }

  /** The host tells that the bubble is now closed (by any cause). */
  closed(): void {
    document.removeEventListener('keydown', this.#onKeydown, true);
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
    if (this.#options.isOpen()) this.#hideSoon();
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
    if (this.#options.isOpen() && !this.#overAnchor) this.#hideSoon();
  };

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

/** `:focus-visible`, false in an engine that cannot parse it. */
function focusVisible(element: Element): boolean {
  try {
    return element.matches(':focus-visible');
  } catch {
    return false;
  }
}
