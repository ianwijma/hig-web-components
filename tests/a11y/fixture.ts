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

/** The shadow button has `aria-describedby="hint"`, and the hint is rendered only when `showHint` is set. */
export class GlassA11yHintTestElement extends GlassElement {
  static tagName = 'glass-a11y-hint-test-element';
  static properties = { showHint: { type: Boolean } };

  declare showHint: boolean;

  constructor() {
    super();
    this.showHint = false;
  }

  #label = new GlassLabelController(this, () => this.renderRoot.querySelector('button'));

  get button(): HTMLButtonElement {
    return this.renderRoot.querySelector('button')!;
  }

  protected override render() {
    return html`<button type="button" aria-describedby="hint">X</button>${this.showHint ? html`<span id="hint">Hint text</span>` : null}`;
  }
}

/** The shadow button has a Lit-bound `aria-label`. */
export class GlassA11yBoundTestElement extends GlassElement {
  static tagName = 'glass-a11y-bound-test-element';
  static properties = { own: { type: String } };

  declare own: string;

  constructor() {
    super();
    this.own = 'A';
  }

  #label = new GlassLabelController(this, () => this.renderRoot.querySelector('button'));

  get button(): HTMLButtonElement {
    return this.renderRoot.querySelector('button')!;
  }

  protected override render() {
    return html`<button type="button" aria-label=${this.own}>X</button>`;
  }
}

/** The shadow button has an own `aria-labelledby` that points at a span in the shadow root. */
export class GlassA11yOwnLabelledTestElement extends GlassElement {
  static tagName = 'glass-a11y-own-labelled-test-element';

  #label = new GlassLabelController(this, () => this.renderRoot.querySelector('button'));

  protected override render() {
    return html`<span id="own-name">Own name</span><button type="button" aria-labelledby="own-name">X</button>`;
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
  GlassA11yHintTestElement,
  GlassA11yBoundTestElement,
  GlassA11yOwnLabelledTestElement,
  GlassInternalsTestElement,
  defineAll: () =>
    define(
      GlassConfig,
      GlassA11yTestElement,
      GlassA11yOwnAriaTestElement as unknown as typeof GlassA11yTestElement,
      GlassA11yHintTestElement as unknown as typeof GlassA11yTestElement,
      GlassA11yBoundTestElement as unknown as typeof GlassA11yTestElement,
      GlassA11yOwnLabelledTestElement as unknown as typeof GlassA11yTestElement,
      GlassInternalsTestElement as unknown as typeof GlassA11yTestElement,
    ),
};

declare global {
  interface Window {
    glassA11y: typeof api;
  }
}

window.glassA11y = api;
