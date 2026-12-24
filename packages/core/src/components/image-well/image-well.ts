import { html, nothing, type PropertyDeclaration, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassLabelController } from '../../a11y/label';
import { GlassPreferencesController } from '../../a11y/preferences';
import { devWarn } from '../../config/dev';
import { DragAndDrop } from '../../gestures/drag-drop';
import { GlassElement } from '../../glass-element';
import { tablerPhoto, tablerX } from '../../icons/tabler.generated';
import { FocusRingController, focusRingStyles } from '../../interaction/focus-ring';
import { DEFAULT_CLEAR_IMAGE_LABEL } from '../../locale/strings';
import { FormAssociatedMixin, type GlassFormValue } from '../../mixins/form-associated';
import { upgradeProperties } from '../../mixins/upgrade-properties';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { GlassImage } from '../image/image';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { imageWellStyles } from './image-well.styles';

/** How the picture fits the well. */
export type GlassImageWellFit = 'contain' | 'cover';

/** The highlight while an image is dragged over the well (0 to 1). A fade channel, so Reduce Motion keeps it. */
const TARGET = '--glass-image-well-target';

let probe: HTMLInputElement | undefined;

/** The message of the browser (in the language of the page) for a required file input with no file. */
function missingMessage(): string {
  if (typeof document === 'undefined') return 'Required';
  probe ??= Object.assign(document.createElement('input'), { type: 'file', required: true });
  return probe.validationMessage || 'Required';
}

/** Whether a file fits an `accept` list, by the rules of a native file input: `.png`, `image/png`, `image/*`. */
function accepts(file: File, accept: string): boolean {
  const list = accept.split(',').map((entry) => entry.trim().toLowerCase()).filter((entry) => entry !== '');
  if (list.length === 0) return true;
  const type = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  return list.some((entry) => (entry.startsWith('.') ? name.endsWith(entry) : entry.endsWith('/*') ? type.startsWith(entry.slice(0, -1)) : type === entry));
}

/**
 * An image well (C2-18): a box that shows an image and takes a new one, dropped on it, picked from a file dialog, or pasted.
 *
 * It wraps a native `<input type="file">` (Q18), transparent over the whole box, so a click, Space and Enter open the file
 * dialog of the browser. That is the keyboard way to do what a drop does. Delete or Backspace clears the image, and so does the
 * small button in the corner. Cmd+V or Ctrl+V pastes an image while the well has the focus.
 *
 * `src` is the image to show while the user has not chosen one, for example the one stored on the server. It is only shown, never
 * sent. Clearing goes back to it, as the HIG asks of a well that needs an image.
 *
 * In a `<form>` it sends the file under its `name`, and nothing without one. `file` is the chosen `File`, or `null`. `value` is its
 * name, and can only be set to `''`, which clears it, like the native input; the `value` attribute has no effect. A dropped or
 * pasted file must fit `accept` (default `image/*`); one that does not is ignored, and of several the first that fits is taken.
 *
 * The native `dragenter`, `dragover`, `dragleave` and `drop` events reach the page as they are. Name the well with `<label for>`,
 * `aria-label` or `aria-labelledby`. Its size follows `control-size`; set `inline-size` and `block-size` on it for another one.
 *
 * @example
 * // <label for="p">Photo</label>
 * // <glass-image-well id="p" name="photo" src="/current.jpg"></glass-image-well>
 *
 * @tagname glass-image-well
 *
 * @csspart base - The box.
 * @csspart image - The picture (a `glass-image`).
 * @csspart placeholder - The icon that shows while there is no image.
 * @csspart input - The wrapped native `<input type="file">`. It is transparent and covers the box.
 * @csspart clear - The button that clears the chosen image. It is not a Tab stop: Delete does the same.
 * @slot placeholder - Replaces the icon that shows while there is no image.
 *
 * @cssstate has-file - The user chose an image.
 * @cssstate drop-target - A file is being dragged over the well.
 * @cssstate disabled - The well is disabled, by its own attribute or by a disabled `<fieldset>`.
 * @cssstate more-contrast - Increase Contrast is on.
 * @cssstate focus-ring-apple - The Apple focus ring is on (the `focusRing` setting).
 *
 * @attr {'small' | 'medium' | 'large'} control-size - Size of the box (setting).
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 * @attr {string} motion-state - Motion override of the drop highlight (setting).
 *
 * @fires input - The user chose, dropped, pasted or cleared an image. Native event, composed.
 * @fires change - The same moment, after `input`. Native event.
 * @fires dragenter - Something is dragged onto the well. Native `DragEvent`.
 * @fires drop - Something is dropped on the well. Native `DragEvent`. `file` holds the new file when `change` fires.
 */
export class GlassImageWell extends FormAssociatedMixin(GlassElement) {
  static tagName = 'glass-image-well';

  /** @internal The elements the template uses. `define(GlassImageWell)` registers them first (G26-e). */
  static dependencies = [GlassImage, GlassTablerIcon];

  static override styles = [focusRingStyles, imageWellStyles];

  /** `state` is the drop highlight. A new picture fades in with the motion of `glass-image`. */
  static motion: MotionMap = { state: { token: 'fade' } };

  /** The image to show while no file is chosen. Never sent with the form. */
  @property()
  accessor src = '';

  /** Alternative text of the `src` image. */
  @property()
  accessor alt = '';

  /** The files it takes, like `accept` of a native file input. */
  @property()
  accessor accept = 'image/*';

  /** How the picture fits the box: `contain` (default) shows all of it, `cover` fills the box. */
  @property({ reflect: true })
  accessor fit: GlassImageWellFit = 'contain';

  /** The form is invalid while no file is chosen. A `src` image does not count. */
  @property({ type: Boolean, reflect: true })
  accessor required = false;

  /** Accessible name of the clear button. Default `Clear image`. */
  @property({ attribute: 'clear-label' })
  accessor clearLabel = '';

  readonly #motion = new MotionController(this);
  readonly #preferences = new GlassPreferencesController(this);

  #file: File | null = null;
  /** The object URL of the file, while it shows. */
  #url = '';
  #custom = '';
  #drop: DragAndDrop | undefined;

  constructor() {
    super();
    new GlassLabelController(this, () => this.#input);
    new FocusRingController(this, { onChange: (style) => this.setCustomState('focus-ring-apple', style === 'apple') });
    // First of the host's click listeners: see `#onHostClick`.
    this.addEventListener('click', this.#onHostClick);
    this.addEventListener('paste', this.#onPaste);
  }

  /** The chosen file, or `null`. Setting it shows the image and fires no event. */
  get file(): File | null {
    return this.#file;
  }

  set file(file: File | null) {
    if (file != null && !(file instanceof File)) {
      devWarn(`<${this.localName}>: file must be a File or null.`);
      return;
    }
    this.#setFile(file ?? null);
  }

  override connectedCallback(): void {
    upgradeProperties(this, ['src', 'alt', 'accept', 'fit', 'required', 'clearLabel', 'file']);
    super.connectedCallback();
    this.#listenForDrops();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#drop?.disconnect();
    this.#drop = undefined;
    this.#releaseUrl();
  }

  /** The name of the file. The raw text that was set does not matter: only `''` has an effect. */
  protected override sanitizeValue(_raw: string): string {
    return this.#file?.name ?? '';
  }

  /** `value = ''` clears, as on a native file input. Any other text is ignored. */
  override requestUpdate(name?: PropertyKey, oldValue?: unknown, options?: PropertyDeclaration): void {
    super.requestUpdate(name, oldValue, options);
    if (name === 'value' && this.assignedValue === '' && this.#file) this.#setFile(null);
  }

  protected override formValue(): GlassFormValue {
    // The mixin calls this right after it set its own validity.
    this.#applyValidity();
    return this.#file;
  }

  protected override formState(): GlassFormValue {
    return this.#file;
  }

  override formResetCallback(): void {
    this.#setFile(null);
    super.formResetCallback();
  }

  override formStateRestoreCallback(state: string | File | FormData | null, _mode: 'restore' | 'autocomplete'): void {
    if (state instanceof File) this.#setFile(state);
  }

  override setCustomValidity(message: string): void {
    this.#custom = message;
    super.setCustomValidity(message);
  }

  protected override validityChanged(): void {
    this.#applyValidity();
  }

  #applyValidity(): void {
    const missing = this.required && !this.formDisabled && this.#file === null;
    if (missing || this.#custom !== '') {
      this.internals.setValidity({ valueMissing: missing, customError: this.#custom !== '' }, this.#custom || missingMessage(), this.#input ?? undefined);
    } else {
      this.internals.setValidity({});
    }
  }

  get #input(): HTMLInputElement | null {
    return (this.renderRoot as ParentNode | undefined)?.querySelector<HTMLInputElement>('.control') ?? null;
  }

  get #base(): HTMLElement | null {
    return (this.renderRoot as ParentNode | undefined)?.querySelector<HTMLElement>('.base') ?? null;
  }

  #releaseUrl(): void {
    if (this.#url) URL.revokeObjectURL(this.#url);
    this.#url = '';
  }

  #setFile(file: File | null): void {
    if (file === this.#file) return;
    this.#file = file;
    this.#releaseUrl();
    this.setCustomState('has-file', file !== null);
    this.#syncInput();
    this.syncFormState();
    this.requestUpdate();
  }

  /** The native input holds the same file, so assistive technology reads its name. Setting `files` fires no event. */
  #syncInput(): void {
    const input = this.#input;
    if (!input || (input.files?.[0] ?? null) === this.#file) return;
    if (!this.#file) {
      input.value = '';
      return;
    }
    const transfer = new DataTransfer();
    transfer.items.add(this.#file);
    input.files = transfer.files;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
    // Only while in the page (an update can still run after a removal): connecting asks for a new update, which makes it again.
    if (this.#file && !this.#url && this.isConnected) this.#url = URL.createObjectURL(this.#file);
  }

  protected override render(): TemplateResult {
    const src = this.#url || this.src;
    return html`<span class="base" part="base">
      ${src
        ? html`<glass-image class="image" part="image" .src=${src} .alt=${this.#url ? '' : (this.alt ?? '')} .fit=${this.fit === 'cover' ? 'cover' : 'contain'}></glass-image>`
        : html`<span class="placeholder" part="placeholder"
            ><slot name="placeholder"><glass-tabler-icon .icon=${tablerPhoto} text-style="title-1" aria-hidden="true"></glass-tabler-icon></slot
          ></span>`}
      <span class="highlight"></span>
      <input
        class="control"
        part="input"
        type="file"
        accept=${this.accept || nothing}
        ?required=${this.required}
        ?disabled=${this.formDisabled}
        @input=${this.#stop}
        @change=${this.#onChange}
        @keydown=${this.#onKeyDown}
      />
      ${this.#file && !this.formDisabled
        ? html`<button class="clear" part="clear" type="button" tabindex="-1" aria-label=${this.clearLabel || DEFAULT_CLEAR_IMAGE_LABEL} @click=${this.#onClear}>
            <glass-tabler-icon .icon=${tablerX} text-style="caption-1" aria-hidden="true"></glass-tabler-icon>
          </button>`
        : nothing}
    </span>`;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.#syncInput();
  }

  /** Takes a file from the user (or `null` for a clear) and fires `input` and `change` when it is another one. */
  #choose(file: File | null): void {
    if (this.formDisabled || file === this.#file) return;
    this.#setFile(file);
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    this.dispatchEvent(new Event('change', { bubbles: true }));
  }

  #chooseFrom(files: Iterable<File>): boolean {
    const file = [...files].find((entry) => accepts(entry, this.accept ?? ''));
    if (file) this.#choose(file);
    return file !== undefined;
  }

  readonly #stop = (event: Event): void => event.stopPropagation();

  /** The file dialog. Its own `input` is held back, because the file is only read here; `#choose` fires both events. */
  readonly #onChange = (event: Event): void => {
    event.stopPropagation();
    this.#choose((event.currentTarget as HTMLInputElement).files?.[0] ?? null);
  };

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if ((event.key !== 'Delete' && event.key !== 'Backspace') || event.altKey || event.ctrlKey || event.metaKey || !this.#file) return;
    event.preventDefault();
    this.#choose(null);
  };

  readonly #onClear = (): void => {
    this.#choose(null);
    // The button is gone now: keep the focus in the well.
    this.#input?.focus();
  };

  /** A click on the host itself comes from a `<label>` or from `click()`: pass it to the input once, so listeners see one click (section 27). */
  readonly #onHostClick = (event: MouseEvent): void => {
    if (event.composedPath()[0] !== this) return;
    event.stopImmediatePropagation();
    this.#input?.click();
  };

  readonly #onPaste = (event: ClipboardEvent): void => {
    if (event.defaultPrevented || !event.clipboardData) return;
    if (this.#chooseFrom(event.clipboardData.files)) event.preventDefault();
  };

  #listenForDrops(): void {
    const base = this.#base;
    if (!base || this.#drop) return;
    // Only native drops: there are no sources in the page, so the helper has nothing to announce. The file dialog is the keyboard way.
    const silent = (): string => '';
    this.#drop = new DragAndDrop({ messages: { pickedUp: silent, dropped: silent, cancelled: silent } });
    this.#drop.target(base, {
      label: silent,
      accept: (types) => types.includes('Files') && !this.formDisabled,
      dropEffect: 'copy',
      onEnter: () => this.#highlight(true),
      onLeave: () => this.#highlight(false),
      onDrop: ({ files }) => void this.#chooseFrom(files),
    });
  }

  #highlight(on: boolean): void {
    this.setCustomState('drop-target', on);
    const base = this.#base;
    if (base) void this.#motion.run('state', { [TARGET]: on ? 1 : 0 }, { target: base });
  }
}
