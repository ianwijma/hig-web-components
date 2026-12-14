/**
 * Focus ring: the browser's by default, the Apple ring by config (G12a, setting `focusRing`).
 *
 * `FocusRingController` follows the setting; the host mirrors it as the custom state `focus-ring-apple`.
 * `focusRingStyles` draws the Apple ring on the focused control inside the shadow root. In browser mode it
 * adds nothing, so the UA `:focus-visible` ring stays. It fires no events (D: P6).
 *
 * Nothing here runs at load (D: Q24): the subscription starts when the host connects.
 */
import { css, type CSSResult, type ReactiveController, type ReactiveControllerHost } from 'lit';
import { resolveSetting } from '../config/resolve';
import { onConfigChange } from '../config/store';

/** Options of {@link FocusRingController}. */
export interface FocusRingControllerOptions {
  /** Called with the new style each time it changes. A host uses it to set the custom state `focus-ring-apple`. */
  onChange?: (style: 'browser' | 'apple') => void;
}

/**
 * Follows the `focusRing` setting of the host (component, area, global). Fires no custom events.
 * Create it in the component constructor: `readonly focusRing = new FocusRingController(this, { onChange })`.
 */
export class FocusRingController implements ReactiveController {
  readonly #host: ReactiveControllerHost & HTMLElement;
  readonly #options: FocusRingControllerOptions;
  #style: 'browser' | 'apple' = 'browser';
  #unsubscribe: (() => void) | undefined;

  constructor(host: ReactiveControllerHost & HTMLElement, options: FocusRingControllerOptions = {}) {
    this.#host = host;
    this.#options = options;
    host.addController(this);
  }

  /** The ring style in use. */
  get style(): 'browser' | 'apple' {
    return this.#style;
  }

  /** Lit lifecycle: reads the setting and subscribes to changes. */
  hostConnected(): void {
    this.#update();
    this.#unsubscribe = onConfigChange(this.#update);
  }

  /** Lit lifecycle: unsubscribes. */
  hostDisconnected(): void {
    this.#unsubscribe?.();
    this.#unsubscribe = undefined;
  }

  readonly #update = (): void => {
    const style = resolveSetting(this.#host, 'focusRing');
    if (style === this.#style) return;
    this.#style = style;
    this.#options.onChange?.(style);
    this.#host.requestUpdate();
  };
}

/**
 * Styles for the Apple focus ring. Add them to the component's `static styles`, and set the custom state
 * `focus-ring-apple` from `FocusRingController`. The ring follows the `border-radius` of the focused element.
 * In forced colours the ring becomes a system-colour outline.
 */
export const focusRingStyles: CSSResult = css`
  :host(:state(focus-ring-apple)) :focus-visible {
    outline: none;
    box-shadow: 0 0 0 calc(var(--glass-width-focus-ring) + var(--glass-width-focus-ring-inner))
      color-mix(in srgb, var(--glass-color-accent) 50%, transparent);
  }
  @media (forced-colors: active) {
    :host(:state(focus-ring-apple)) :focus-visible {
      outline: var(--glass-width-focus-ring) solid Highlight;
      box-shadow: none;
    }
  }
`;
