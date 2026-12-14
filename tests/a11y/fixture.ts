// Bundled and loaded in a real browser by a11y.test.ts.
import { html } from 'lit';
import {
  announce,
  clearAnnouncements,
  configure,
  define,
  GlassConfig,
  GlassElement,
  GlassPreferencesController,
  getPreferences,
  observePreferences,
  resetConfig,
  setAria,
  setAriaActiveDescendant,
  setAriaElements,
  wireLabel,
  type GlassPreferences,
} from '../../packages/core/src/index';

export class GlassA11yTestElement extends GlassElement {
  static tagName = 'glass-a11y-test-element';

  /** Count of renders, to see that the controller requests updates. */
  renders = 0;

  #preferences = new GlassPreferencesController(this);
  #unwire: (() => void) | undefined;

  /** The preferences as the last render saw them. */
  seen: GlassPreferences | undefined;

  get button(): HTMLButtonElement {
    return this.renderRoot.querySelector('button')!;
  }

  /** Stops the label wiring, as a component does on disconnect. */
  unwire(): void {
    this.#unwire?.();
    this.#unwire = undefined;
  }

  protected override firstUpdated(): void {
    this.#unwire = wireLabel(this, this.button);
  }

  override disconnectedCallback(): void {
    this.unwire();
    super.disconnectedCallback();
  }

  protected override render() {
    this.renders++;
    this.seen = this.#preferences.value;
    return html`<button type="button">Press</button>`;
  }
}

/** A plain element that sets its default role on internals, to test `setAria` on `ElementInternals`. */
export class GlassInternalsTestElement extends HTMLElement {
  static tagName = 'glass-internals-test-element';

  internals = this.attachInternals();
}

const api = {
  announce,
  clearAnnouncements,
  configure,
  resetConfig,
  getPreferences,
  observePreferences,
  setAria,
  setAriaElements,
  setAriaActiveDescendant,
  GlassConfig,
  GlassA11yTestElement,
  GlassInternalsTestElement,
  defineAll: () => define(GlassConfig, GlassA11yTestElement, GlassInternalsTestElement as unknown as typeof GlassA11yTestElement),
};

declare global {
  interface Window {
    glassA11y: typeof api;
  }
}

window.glassA11y = api;
