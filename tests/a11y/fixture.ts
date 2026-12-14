// Bundled and loaded in a real browser by a11y.test.ts.
import { html } from 'lit';
import {
  announce,
  clearAnnouncements,
  configure,
  define,
  GlassConfig,
  GlassElement,
  GlassLabelController,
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
  #label = new GlassLabelController(this, () => this.renderRoot.querySelector('button'));

  /** The preferences as the last render saw them. */
  seen: GlassPreferences | undefined;

  get button(): HTMLButtonElement {
    return this.renderRoot.querySelector('button')!;
  }

  protected override render() {
    this.renders++;
    this.seen = this.#preferences.value;
    return html`<button type="button">Press</button>`;
  }
}

/** An element whose shadow button has its own static `aria-label="Close"` and a static described-by element. */
export class GlassA11yOwnAriaTestElement extends GlassElement {
  static tagName = 'glass-a11y-own-aria-test-element';

  #label = new GlassLabelController(this, () => this.renderRoot.querySelector('button'));

  get button(): HTMLButtonElement {
    return this.renderRoot.querySelector('button')!;
  }

  protected override render() {
    return html`<button type="button" aria-label="Close" aria-describedby="own-desc">X</button><span id="own-desc">Own description</span>`;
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
  wireLabel,
  GlassConfig,
  GlassA11yTestElement,
  GlassA11yOwnAriaTestElement,
  GlassInternalsTestElement,
  defineAll: () =>
    define(
      GlassConfig,
      GlassA11yTestElement,
      GlassA11yOwnAriaTestElement as unknown as typeof GlassA11yTestElement,
      GlassInternalsTestElement as unknown as typeof GlassA11yTestElement,
    ),
};

declare global {
  interface Window {
    glassA11y: typeof api;
  }
}

window.glassA11y = api;
