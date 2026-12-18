// Bundled and loaded in a real browser by a11y.test.ts.
import { html } from 'lit';
import {
  announce,
  clearAnnouncements,
  configure,
  define,
  FormAssociatedMixin,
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
import { type ManagedModal, registerModal, unregisterModal } from '../../packages/core/src/overlay/modal-manager';

export class GlassA11yTestElement extends GlassElement {
  static tagName = 'glass-a11y-test-element';

  /** Count of renders, to see that the controller requests updates. */
  renders = 0;

  #preferences = new GlassPreferencesController(this);
  /** The own name (`data-own-name`) is the fallback of the wiring, like the `label` of an icon button. */
  #label = new GlassLabelController(this, () => this.renderRoot.querySelector('button'), { fallbackName: () => this.getAttribute('data-own-name') });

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

/** A form-associated host that wraps a native input and wires its label to it (G2). */
export class GlassA11yFieldTestElement extends FormAssociatedMixin(GlassElement) {
  static tagName = 'glass-a11y-field-test-element';

  #label = new GlassLabelController(this, () => this.renderRoot.querySelector('input'));

  get input(): HTMLInputElement {
    return this.renderRoot.querySelector('input')!;
  }

  protected override get nativeControl() {
    return this.renderRoot.querySelector('input');
  }

  protected override render() {
    return html`<input type="checkbox" />`;
  }
}

/** The shadow button is replaced by a new element when `variant` changes (a different template, so Lit re-creates it). */
export class GlassA11ySwapTestElement extends GlassElement {
  static tagName = 'glass-a11y-swap-test-element';
  static properties = { variant: { type: Number } };

  declare variant: number;

  constructor() {
    super();
    this.variant = 0;
  }

  #label = new GlassLabelController(this, () => this.renderRoot.querySelector('button'));

  get button(): HTMLButtonElement {
    return this.renderRoot.querySelector('button')!;
  }

  protected override render() {
    return this.variant % 2 === 0 ? html`<button type="button">A</button>` : html`<button type="button" class="b">B</button>`;
  }
}

/** A plain element that sets its default role on internals, to test `setAria` on `ElementInternals`. */
export class GlassInternalsTestElement extends HTMLElement {
  static tagName = 'glass-internals-test-element';

  internals = this.attachInternals();
}

/** Opens a plain modal `<dialog>` and puts it on the modal stack, as the modal layer does. Returns a function that closes it. */
function openTestModal(): () => void {
  const dialog = document.createElement('dialog');
  dialog.id = 'test-modal';
  document.body.append(dialog);
  const managed: ManagedModal = { dialog, host: dialog, modal: true, native: true, closing: false, requestClose: async () => true, close: async () => {}, release: () => unregisterModal(managed) };
  dialog.showModal();
  registerModal(managed);
  return () => {
    unregisterModal(managed);
    dialog.close();
    dialog.remove();
  };
}

const api = {
  openTestModal,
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
  GlassA11ySwapTestElement,
  GlassA11yFieldTestElement,
  GlassInternalsTestElement,
  defineAll: () =>
    define(
      GlassConfig,
      GlassA11yTestElement,
      GlassA11yFieldTestElement as unknown as typeof GlassA11yTestElement,
      GlassA11ySwapTestElement as unknown as typeof GlassA11yTestElement,
      GlassInternalsTestElement as unknown as typeof GlassA11yTestElement,
    ),
};

declare global {
  interface Window {
    glassA11y: typeof api;
  }
}

window.glassA11y = api;
