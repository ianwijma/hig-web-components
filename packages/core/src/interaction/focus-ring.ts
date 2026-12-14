/**
 * Focus ring: the browser's by default, the Apple ring by config (G12a, setting `focusRing`).
 *
 * `FocusRingController` follows the setting; the host mirrors it as the custom state `focus-ring-apple`.
 * `focusRingStyles` draws the Apple ring on the focused control inside the shadow root. In browser mode it
 * adds nothing, so the UA `:focus-visible` ring stays. It fires no events (D: P6).
 *
 * Nothing here runs at load (D: Q24): the subscription starts when the host connects.
 */
import { css, unsafeCSS, type CSSResult, type ReactiveController, type ReactiveControllerHost } from 'lit';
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

/** Ring colour: the accent colour at 50%. */
const RING_COLOR: CSSResult = css`color-mix(in srgb, var(--glass-color-accent) 50%, transparent)`;

/** Ring geometry: the whole ring is drawn outside the control, 3.5 plus 1 = 4.5px. */
const RING_SPREAD: CSSResult = css`calc(var(--glass-width-focus-ring) + var(--glass-width-focus-ring-inner))`;

/** The Apple ring as a `box-shadow` value. */
const RING_SHADOW: CSSResult = css`0 0 0 ${RING_SPREAD} ${RING_COLOR}`;

/** The declarations of the Apple ring. Every ring rule below uses these, so the look is defined once. */
const RING_DECLARATIONS: CSSResult = css`
  outline: none;
  box-shadow: ${RING_SHADOW};
`;

/** The same ring in forced colours: a system-colour outline. */
const RING_FORCED_DECLARATIONS: CSSResult = css`
  outline: var(--glass-width-focus-ring) solid Highlight;
  box-shadow: none;
`;

/**
 * The Apple ring for the element that matches `selector` inside the shadow root while the host has `hostState`
 * (the custom state `focus-ring-apple` by default). For a frozen look such as a story. The ring follows the
 * `border-radius` of that element. In forced colours it becomes a system-colour outline.
 */
export function focusRingRule(selector: string, hostState = ':state(focus-ring-apple)'): CSSResult {
  const target = unsafeCSS(`:host(${hostState}) ${selector}`);
  return css`
    ${target} {
      ${RING_DECLARATIONS}
    }
    @media (forced-colors: active) {
      ${target} {
        ${RING_FORCED_DECLARATIONS}
      }
    }
  `;
}

/**
 * Styles for the Apple focus ring. Add them to the component's `static styles`, and set the custom state
 * `focus-ring-apple` from `FocusRingController`. The ring follows the `border-radius` of the focused element.
 * In forced colours the ring becomes a system-colour outline. Same look as `focusRingRule(':focus-visible')`.
 */
export const focusRingStyles: CSSResult = css`
  :host(:state(focus-ring-apple)) :focus-visible {
    ${RING_DECLARATIONS}
  }
  @media (forced-colors: active) {
    :host(:state(focus-ring-apple)) :focus-visible {
      ${RING_FORCED_DECLARATIONS}
    }
  }
`;
