/**
 * Hover controller: tracks "is a pointer hovering this control", only where hover exists (G12a).
 *
 * Hover counts when the `(hover: hover)` query matches, the pointer is not touch, and the control is not
 * disabled. On touch-only devices it never turns on. It fires no events of its own (D: P6).
 *
 * Nothing here runs at load (D: Q24): the query and the listeners start when the host connects.
 */
import { css, unsafeCSS, type CSSResult, type ReactiveController, type ReactiveControllerHost } from 'lit';

/** Media query that says the primary input can hover. */
export const HOVER_QUERY = '(hover: hover)';

/** Options of {@link HoverController}. */
export interface HoverControllerOptions {
  /** Called with the new state each time it changes. A host uses it to set the custom state `hover`. */
  onChange?: (hovered: boolean) => void;
  /** Returns true while the control is disabled. A disabled control is never hovered. */
  disabled?: () => boolean;
}

/**
 * Wraps style rules in `@media (hover: hover)`, for components that prefer CSS `:host(:hover)`.
 * Example: `hoverStyles(css`:host(:hover) { opacity: 0.9; }`)`.
 */
export function hoverStyles(rules: CSSResult): CSSResult {
  return css`
    @media ${unsafeCSS(HOVER_QUERY)} {
      ${rules}
    }
  `;
}

/**
 * Hover state for button-like components, gated by `(hover: hover)`. Fires no custom events.
 * Create it in the component constructor: `readonly hover = new HoverController(this, { onChange })`.
 */
export class HoverController implements ReactiveController {
  readonly #host: ReactiveControllerHost & HTMLElement;
  readonly #options: HoverControllerOptions;
  #query: MediaQueryList | undefined;
  #over = false;
  #hovered = false;

  constructor(host: ReactiveControllerHost & HTMLElement, options: HoverControllerOptions = {}) {
    this.#host = host;
    this.#options = options;
    host.addController(this);
  }

  /** True while a hovering pointer is over the control. */
  get hovered(): boolean {
    return this.#hovered;
  }

  /** Lit lifecycle: starts the query and the listeners. */
  hostConnected(): void {
    this.#query = globalThis.matchMedia?.(HOVER_QUERY);
    this.#query?.addEventListener('change', this.#onQuery);
    this.#host.addEventListener('pointerenter', this.#onEnter);
    this.#host.addEventListener('pointerleave', this.#onLeave);
  }

  /** Lit lifecycle: removes every listener and clears the hover state. */
  hostDisconnected(): void {
    this.#query?.removeEventListener('change', this.#onQuery);
    this.#query = undefined;
    this.#host.removeEventListener('pointerenter', this.#onEnter);
    this.#host.removeEventListener('pointerleave', this.#onLeave);
    this.#over = false;
    this.#sync();
  }

  #sync(): void {
    const hovered = this.#over && !(this.#options.disabled?.() ?? false) && (this.#query?.matches ?? true);
    if (hovered === this.#hovered) return;
    this.#hovered = hovered;
    this.#options.onChange?.(hovered);
    this.#host.requestUpdate();
  }

  readonly #onQuery = (): void => {
    if (!this.#query?.matches) this.#over = false;
    this.#sync();
  };

  readonly #onEnter = (event: PointerEvent): void => {
    this.#over = event.pointerType !== 'touch';
    this.#sync();
  };

  readonly #onLeave = (): void => {
    this.#over = false;
    this.#sync();
  };
}
