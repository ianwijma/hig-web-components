import { css, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassTextInputBase, type GlassControlAttributes } from '../../bases/text-input-base';
import { formatNumber, getNumberFormat } from '../../locale/format';
import { resolveLocale } from '../../locale/resolve';

/** Whether the number shows formatted for the locale while the field is not focused. */
export type GlassNumberFieldFormat = 'auto' | 'none';

const numberFieldStyles = css`
  /* The control and the formatted overlay share one box; the overlay lies on top of the control. */
  .number {
    position: relative;
    display: flex;
    flex: 1 1 0;
    align-items: center;
    inline-size: 0;
    min-inline-size: 0;
  }
  .number .control {
    inline-size: 100%;
  }
  /* HIG has no spinner arrows (the arrow keys still step the value). */
  .control {
    appearance: textfield;
    -moz-appearance: textfield;
  }
  .control::-webkit-inner-spin-button,
  .control::-webkit-outer-spin-button {
    appearance: none;
    margin: 0;
    display: none;
  }
  .formatted {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    pointer-events: none;
    user-select: none;
    color: inherit;
    font: inherit;
    font-size: var(--glass-font-body-size);
    line-height: var(--glass-font-body-line-height);
    font-weight: var(--glass-font-field-weight);
    letter-spacing: var(--glass-font-body-tracking);
  }
  :host(:state(more-contrast)) .formatted {
    font-weight: var(--glass-font-body-weight-emphasized);
  }
  .formatted[hidden],
  :host(:state(focused)) .formatted {
    display: none;
  }
  /* The overlay shows the number, so the native text is hidden while the field is not focused. */
  :host(:state(formatted):not(:state(focused))) .control,
  :host(:state(formatted):not(:state(focused))) .control:-webkit-autofill,
  :host(:state(formatted):not(:state(focused))) .control:autofill {
    color: transparent;
    -webkit-text-fill-color: transparent;
  }
  @media (forced-colors: active) {
    .formatted {
      color: FieldText;
    }
  }
`;

let probe: HTMLInputElement | undefined;

/** What a native `<input type="number">` makes of the text: the text when it is a valid number, else `''`. */
function sanitizeNumber(text: string): string {
  if (text === '' || typeof document === 'undefined') return text;
  probe ??= Object.assign(document.createElement('input'), { type: 'number' });
  probe.value = text;
  return probe.value;
}

/**
 * A single-line number field that works in a plain `<form>` (C1-13). It wraps a native `<input type="number">` (Q18), so the
 * keyboard, `min`, `max`, `step` and validity (`rangeUnderflow`, `rangeOverflow`, `stepMismatch`, `badInput`) are the browser's.
 * It is filled, not glass, like the text field.
 *
 * While the field is not focused and has a valid number, the number shows formatted for the locale (grouping, decimal
 * separator and digits of `lang`, the nearest `<glass-config>` or the page) in an `aria-hidden` overlay, and the native text
 * is transparent. On focus the overlay hides and the plain number is edited. The formatter never rounds the shown value.
 * `format="none"` turns the overlay off. The `value` property and the form value always stay the plain number string
 * (`1234.5`), never the formatted text. The native spinner arrows are hidden; ArrowUp and ArrowDown still step the value.
 *
 * Name the field with `aria-label`, `aria-labelledby` or a `<label for>`. See {@link GlassTextInputBase} for the shared
 * attributes, states and parts.
 *
 * @example
 * // <label for="q">Quantity</label>
 * // <glass-number-field id="q" name="qty" lang="de-DE" min="0" step="0.5" value="1234.5"></glass-number-field>
 *
 * @tagname glass-number-field
 *
 * @cssstate formatted - The formatted overlay has a number to show (it is visible while the field is not focused).
 *
 * @csspart formatted - The overlay with the formatted number.
 */
export class GlassNumberField extends GlassTextInputBase {
  static tagName = 'glass-number-field';

  static override styles = [GlassTextInputBase.styles, numberFieldStyles];

  /** Smallest valid number. Empty means no limit. */
  @property()
  accessor min = '';

  /** Largest valid number. Empty means no limit. */
  @property()
  accessor max = '';

  /** Step of the value, and of ArrowUp and ArrowDown. A number, or `any`. Empty means the browser default (1). */
  @property()
  accessor step = '';

  /** `auto` (default) shows the number formatted for the locale while the field is not focused; `none` never does. */
  @property({ reflect: true })
  accessor format: GlassNumberFieldFormat = 'auto';

  /**
   * The value, sanitized like a native `<input type="number">`: what the control accepts, `''` for anything else
   * (`abc`, `0x10`, ` 12`). The form value and the overlay read it too.
   */
  protected override sanitizeValue(raw: string): string {
    return sanitizeNumber(raw);
  }

  protected override renderControl(): TemplateResult {
    const text = this.#formatted();
    return html`<span class="number">
      ${this.renderInput('number')}
      ${this.format === 'none' ? '' : html`<span class="formatted" part="formatted" aria-hidden="true" aria-disabled=${this.disabled ? 'true' : nothing} ?hidden=${text === ''}>${text}</span>`}
    </span>`;
  }

  protected override controlAttributes(): GlassControlAttributes {
    return { min: this.min || undefined, max: this.max || undefined, step: this.step || undefined };
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('formatted', this.#formatted() !== '');
  }

  /** The locale text of the value, or `''` when there is none to show (no overlay, empty or not a number). */
  #formatted(): string {
    if (this.format === 'none') return '';
    const raw = this.value.trim();
    if (raw === '') return '';
    // A half typed or bad input has no value in the native control: the native text stays visible then.
    if (this.nativeControl?.validity.badInput) return '';
    const locale = resolveLocale(this);
    const options = { maximumFractionDigits: 20 };
    // `Intl.NumberFormat` reads a decimal string exactly; `Number(raw)` would round 9007199254740993.
    try {
      return getNumberFormat(locale, options).format(raw as unknown as number);
    } catch {
      const number = Number(raw);
      return Number.isFinite(number) ? formatNumber(number, locale, options) : '';
    }
  }
}
