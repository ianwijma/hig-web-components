import { html, svg, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassToggleInputBase } from '../../bases/toggle-input-base';
import { focusRingStyles } from '../../interaction/focus-ring';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import type { GlassNativeControl } from '../../mixins/form-associated';
import { toggleLayoutStyles } from '../../bases/toggle-layout-styles';
import { checkboxStyles } from './checkbox.styles';

/** How far the fill is faded in, 0 (off) to 1 (on or mixed). A motion channel on `.base`. */
const FILL = '--glass-checkbox-fill';

/** How far the check or dash mark is faded in, 0 to 1. A motion channel on `.base`. */
const MARK = '--glass-checkbox-mark';

/** How far the pressed shade is faded in, 0 to 1. A motion channel on `.base`. */
const PRESS = '--glass-checkbox-press';

/** The check mark, drawn on a 16 by 16 grid. Our own path, not a system symbol. */
const CHECK = svg`<path d="M3.75 8.75 6.75 11.75 12.25 4.5" />`;

/** The dash of the mixed state. */
const DASH = svg`<path d="M4 8h8" />`;

/**
 * A checkbox that works in a plain `<form>`, like a native `<input type="checkbox">` (S07, C1-07).
 *
 * It wraps `<input type="checkbox">`. The state, the form value (`value`, default `"on"`, left out while off), reset,
 * restore, `required`, and the label wiring come from {@link GlassToggleInputBase}. It carries its own label (S07-g): the default
 * slot is the trailing text, and a click on it toggles the checkbox once. A `<label for>` or a wrapping `<label>` works too,
 * and the input is named by all of them.
 *
 * Mixed: the `indeterminate` property and attribute are the native `indeterminate`. The wrapped input gets it, so the
 * accessibility tree says `aria-checked="mixed"` without ARIA of ours. A click, Space or a label click clears it (native),
 * and the property follows. The form value while mixed follows `checked`. A form reset does not touch it (native).
 *
 * On both platforms it has the macOS look (S07-a): a rounded square at the platform size, the accent colour when on or mixed,
 * and a white check or dash. iOS gets the same look at iOS sizes. Under Reduce Motion the fill and the mark fade.
 *
 * @example
 * // <glass-checkbox name="terms" required>I agree</glass-checkbox>
 *
 * @tagname glass-checkbox
 *
 * @slot - The label, trailing the box. Clicking it toggles the checkbox.
 *
 * @csspart base - The box that holds the drawn square and the input.
 * @csspart box - The drawn square with its fill and mark.
 * @csspart mark - The check or dash. Both are parts with this name; only one is shown.
 * @csspart control - The wrapped native input. It is transparent and covers the box.
 * @csspart label - The trailing label.
 * @cssstate indeterminate - The checkbox is mixed.
 * @cssstate disabled - The checkbox is disabled, by its own attribute or by a disabled `<fieldset>`.
 * @cssstate platform-ios - The resolved platform is iOS. The box is 22 px.
 * @cssstate platform-macos - The resolved platform is macOS. The box is 16 px.
 *
 * @attr {string} name - Name of the checkbox in the form data.
 * @attr {boolean} disabled - Disables the checkbox and leaves it out of the form data.
 * @attr {string} value - Value sent with the form while the checkbox is on. Default `on`.
 * @attr {boolean} indeterminate - Mixed state. A user toggle clears it.
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting). `reduced`: fades. `none`: no animation.
 * @attr {string} motion-state - Motion override of the fill and mark fade (setting).
 * @attr {string} motion-press - Motion override of the pressed shade (setting).
 *
 * @cssprop [--glass-color-accent] - Fill colour while on or mixed.
 */
export class GlassCheckbox extends GlassToggleInputBase {
  static tagName = 'glass-checkbox';

  static override styles = [focusRingStyles, toggleLayoutStyles, checkboxStyles];

  /** `state` fades the fill and the mark, `press` fades the pressed shade. All channels are fades, so Reduce Motion keeps them as fades. */
  static motion: MotionMap = {
    press: { token: 'spring.snappy', interruptible: true },
    state: { token: 'fade' },
  };

  readonly #motion = new MotionController(this);

  /** Mixed state. The wrapped input has it too (native), so assistive tech reads `mixed`. A user toggle clears it. */
  @property({ type: Boolean, reflect: true })
  accessor indeterminate = false;

  /** The end the fill is heading for or resting at (0 off, 1 on or mixed). `undefined` until the first render. */
  #target: 0 | 1 | undefined;

  /** The element that carries the motion channels. */
  get #base(): HTMLElement | null {
    return this.hasUpdated ? (this.renderRoot.querySelector('.base') as HTMLElement | null) : null;
  }

  protected override render(): TemplateResult {
    return html`<span class="base" part="base">
        <span class="box" part="box">
          <svg class="mark mark-check" part="mark" viewBox="0 0 16 16" aria-hidden="true" focusable="false">${CHECK}</svg>
          <svg class="mark mark-dash" part="mark" viewBox="0 0 16 16" aria-hidden="true" focusable="false">${DASH}</svg>
        </span>
        ${this.renderInput()}
      </span>
      ${this.renderLabel()}`;
  }

  /** The user's click clears the native `indeterminate`: the property follows it. */
  protected override readNativeControl(control: GlassNativeControl): void {
    super.readNativeControl(control);
    const mixed = (control as HTMLInputElement).indeterminate;
    if (mixed !== this.indeterminate) this.indeterminate = mixed;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('indeterminate', this.indeterminate);
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    const control = this.nativeControl as HTMLInputElement | null;
    if (control && control.indeterminate !== this.indeterminate) control.indeterminate = this.indeterminate;
    // First render: the fill goes to its end without animation, before the first paint.
    if (this.#target === undefined) this.#moveTo(this.#end, false);
    else if (changed.has('indeterminate')) this.#moveTo(this.#end, true);
  }

  protected override checkedChanged(): void {
    this.#moveTo(this.#end, true);
  }

  protected override pressChanged(pressed: boolean): void {
    const base = this.#base;
    if (base) void this.#motion.run('press', { [PRESS]: pressed ? 1 : 0 }, { target: base });
  }

  /** On or mixed. */
  get #end(): 0 | 1 {
    return this.checked || this.indeterminate ? 1 : 0;
  }

  /** Fades the fill and the mark to an end. The first render and a missing base jump. */
  #moveTo(end: 0 | 1, animate: boolean): void {
    const base = this.#base;
    if (!base) return;
    if (end === this.#target) return;
    const first = this.#target === undefined;
    this.#target = end;
    if (animate && !first) void this.#motion.run('state', { [FILL]: end, [MARK]: end }, { target: base });
    else this.#motion.track({ [FILL]: end, [MARK]: end, [PRESS]: 0 }, { target: base });
  }
}
