import { css, html, nothing, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassPreferencesController } from '../a11y/preferences';
import { GlassLabelController } from '../a11y/label';
import { GlassElement } from '../glass-element';
import { FocusRingController, focusRingStyles } from '../interaction/focus-ring';
import { HoverController } from '../interaction/hover';
import { PressController, type PressOrigin } from '../interaction/press';
import { FormOwnerMixin } from '../mixins/form-associated';
import { MotionController } from '../motion/motion-controller';
import type { MotionMap } from '../motion/motion-map';

/** What a button does when it is activated (like the native `type`). */
export type GlassButtonType = 'submit' | 'reset' | 'button';

/**
 * Structure shared by every button-like component: the reset of the inner `<button>`, the hit target on touch, the
 * loading and disabled rules and the forced-colours fallback. Looks (fills, colours) belong to the component.
 * A subclass puts it before its own styles: `static styles = [buttonBaseStyles, ...]`.
 */
export const buttonBaseStyles = [
  focusRingStyles,
  css`
    :host {
      display: inline-flex;
      vertical-align: middle;
      -webkit-tap-highlight-color: transparent;
    }
    :host([hidden]) {
      display: none;
    }
    /* The private form that carries the button's real type: no box of its own. */
    form {
      display: contents;
    }
    [part='base'] {
      position: relative;
      display: inline-flex;
      flex: 1 1 auto;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      min-inline-size: 0;
      margin: 0;
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      text-align: center;
      cursor: default;
      user-select: none;
      -webkit-user-select: none;
      touch-action: manipulation;
      -webkit-appearance: none;
      appearance: none;
    }
    /* A larger target on touch; the look keeps its height. */
    @media (pointer: coarse) {
      [part='base']::before {
        content: '';
        position: absolute;
        /* Negative insets grow the box evenly on both sides, to the hit target when the button is smaller (a centred box
           with auto margins would only grow towards the end). A container that must not let the hit areas overlap (the
           button group) sets these to 0px on its shared axis. */
        inset-inline: var(--glass-button-hit-inset-inline, min(0px, calc((100% - var(--glass-size-hit-target)) / 2)));
        inset-block: var(--glass-button-hit-inset-block, min(0px, calc((100% - var(--glass-size-hit-target)) / 2)));
      }
    }
    [part='base']:disabled {
      cursor: not-allowed;
    }
  `,
];

/**
 * Base class of the button components (B5): button, icon button, toggle button, chip. It owns the native
 * `<button>` in the shadow root, form submit and reset, the disabled and loading rules, press, hover and focus ring.
 * The subclass draws the look in {@link renderButton} and brings its own styles.
 *
 * The inner button sits in a private `<form novalidate>` and has the real `type`. The browser runs its activation
 * after the whole click dispatch and only if nothing cancelled the click, then fires `submit` or `reset` on that
 * inner form. The base catches it and calls `requestSubmit()` or `reset()` on the host's form (`button` does nothing).
 * A submit sends the `name` and `value` of this button for that submit only (G24b-h), never in a later one.
 * `formaction`, `formmethod`, `formtarget` and the like are not supported. Enter in a text field does not use
 * this button as the form's submit button (a browser limit for custom elements, G24b-i).
 *
 * While `loading` the button keeps focus and is `aria-busy`. A click does nothing and is hidden from outside
 * listeners, and it does not submit (G24b-f). While disabled (own attribute or a disabled `<fieldset>`) the inner
 * button is disabled, so it leaves the tab order like a native one.
 *
 * Fires no events of its own. The native `click` of the inner button is composed and reaches outside listeners.
 *
 * @csspart base - The inner `<button>`.
 * @cssstate pressed - The button is pressed (pointer, Space or Enter).
 * @cssstate hover - A mouse or pen is over the button (only where hover exists).
 * @cssstate focus-ring-apple - The `focusRing` setting is `apple`: the Apple focus ring replaces the browser's.
 * @cssstate disabled - The button is disabled by its own attribute or by a disabled `<fieldset>`.
 * @cssstate loading - The `loading` attribute is set.
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting).
 *
 * @attr {'submit' | 'reset' | 'button'} type - What a click does. Default `submit`, like a native button.
 * @attr {string} name - Name sent with the form when this button starts a submit.
 * @attr {string} value - Value sent with the form when this button starts a submit.
 * @attr {boolean} disabled - Disables the button.
 * @attr {boolean} loading - The button is busy: it keeps focus, ignores clicks and shows a spinner.
 * @attr {string} form - Id of the form the button belongs to, when it is not inside it. Native behaviour of a form-associated element.
 */
export abstract class GlassButtonBase extends FormOwnerMixin(GlassElement) {
  static override styles: CSSResultGroup = buttonBaseStyles;

  /** Press scales the inner button. `state` is the fade that plain CSS transitions use for hover and colour changes. */
  static motion: MotionMap = { press: { token: 'spring.snappy', interruptible: true }, state: { token: 'fade' } };

  readonly #motion = new MotionController(this);
  readonly #preferences = new GlassPreferencesController(this);
  #pressed = false;
  #pressOrigin: PressOrigin | null = null;

  constructor() {
    super();
    // The controllers add themselves to the host; nothing needs to hold them.
    new PressController(this, {
      onChange: (pressed, origin) => {
        this.#pressed = pressed;
        this.#pressOrigin = origin;
        this.setCustomState('pressed', pressed);
      },
      disabled: () => this.blocked,
      motion: this.#motion,
      motionTarget: () => this.nativeButton,
    });
    new HoverController(this, {
      onChange: (hovered) => this.setCustomState('hover', hovered),
      disabled: () => this.blocked,
    });
    new FocusRingController(this, {
      onChange: (style) => this.setCustomState('focus-ring-apple', style === 'apple'),
    });
    new GlassLabelController(this, () => this.nativeButton, { fallbackName: () => this.ownLabel });
  }

  /** The component's own accessible name, used when the host gives none (`aria-label`, `aria-labelledby`, a `<label>`). `null` for none. */
  protected get ownLabel(): string | null {
    return null;
  }

  /** What a click does: `submit` (default), `reset` or `button`. Any other value counts as `submit`. */
  @property()
  accessor type: GlassButtonType = 'submit';

  /** Value sent with the form when this button starts a submit and has a `name`. */
  @property()
  accessor value = '';

  /** The button is busy: it keeps focus, is `aria-busy` and ignores clicks (G24b-f). */
  @property({ type: Boolean, reflect: true })
  accessor loading = false;

  /** The inner `<button>`, or `null` before the first render. */
  protected get nativeButton(): HTMLButtonElement | null {
    return this.renderRoot?.querySelector<HTMLButtonElement>('button[part="base"]') ?? null;
  }

  /** True when a click must do nothing: disabled (own or fieldset) or loading. Also stops press and hover. */
  protected get blocked(): boolean {
    return this.formDisabled || this.loading;
  }

  /** True while the button is pressed. */
  protected get isPressed(): boolean {
    return this.#pressed;
  }

  /** Where the current pointer press started, in px from the host's top-left corner, or `null` (key press or none). */
  protected get pressPoint(): PressOrigin | null {
    return this.#pressOrigin;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // After the controllers (they listen on the same target), so the press swallow runs first.
    this.addEventListener('click', this.#onClickCapture, true);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener('click', this.#onClickCapture, true);
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('loading', this.loading);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
  }

  /**
   * Wraps `content` in the inner `<button part="base">`. The subclass calls it from `render()`.
   * The button is disabled for `disabled` and a disabled fieldset, and `aria-busy` while loading.
   */
  protected renderButton(content: unknown): TemplateResult {
    // The inner button has the real type inside a private `<form novalidate>`. The browser runs its activation
    // behaviour after the whole click dispatch and only when no listener cancelled the click, so `preventDefault()`
    // anywhere on the path (an ancestor too) stops it, like a native button. The inner form's `submit` and `reset`
    // are caught here and handed to the real form of the host.
    return html`<form novalidate @submit=${this.#onInnerSubmit} @reset=${this.#onInnerReset}>
      <button
        part="base"
        type=${this.type === 'reset' ? 'reset' : this.type === 'button' ? 'button' : 'submit'}
        ?disabled=${this.formDisabled}
        aria-busy=${this.loading ? 'true' : nothing}
      >${content}</button>
    </form>`;
  }

  /**
   * First look at a click (capture on the host). While blocked nothing outside sees it (G24b-f). A click aimed at
   * the host itself (`host.click()`, a `<label>`) goes to the inner button instead, so it activates it. The
   * forwarded click is the one outside listeners see. `loading` is judged here, at the start of the click only.
   */
  readonly #onClickCapture = (event: Event): void => {
    if (this.blocked) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (event.composedPath()[0] !== this) return;
    event.stopImmediatePropagation();
    this.nativeButton?.click();
  };

  /** The inner form submits (its button was activated and the click was not cancelled): submit the host's form. */
  readonly #onInnerSubmit = (event: Event): void => {
    event.preventDefault();
    event.stopPropagation();
    // `disabled` is checked again at the end, like a native button.
    const form = this.form;
    if (form && !this.formDisabled) this.#submit(form);
  };

  /** The inner form resets (same rule): reset the host's form. */
  readonly #onInnerReset = (event: Event): void => {
    event.preventDefault();
    event.stopPropagation();
    const form = this.form;
    if (form && !this.formDisabled) form.reset();
  };

  /** Submits with this button's own `name` and `value`, for this submit only (G24b-h). */
  #submit(form: HTMLFormElement): void {
    this.internals.setFormValue(this.value);
    // `<form method="dialog">`: a native submitter's `value` becomes the `returnValue` of the dialog it closes. `requestSubmit()`
    // has no submitter here (the real submitter is in our shadow root), so we set it after the dialog closed.
    const dialog = form.method === 'dialog' ? form.closest('dialog') : null;
    const wasOpen = dialog?.open ?? false;
    const before = dialog?.returnValue;
    try {
      form.requestSubmit();
    } finally {
      this.internals.setFormValue(null);
    }
    // Closed by this submit (not cancelled, not invalid) and nobody set `returnValue` on the way: the `close` event is async, so listeners see it.
    if (dialog && wasOpen && !dialog.open && dialog.returnValue === before && this.hasAttribute('value')) dialog.returnValue = this.value;
  }
}
