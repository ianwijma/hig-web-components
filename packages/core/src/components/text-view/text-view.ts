import type { TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { devWarn } from '../../config/dev';
import { GlassTextInputBase, type GlassControlAttributes } from '../../bases/text-input-base';
import { textViewStyles } from './text-view.styles';

/** How the text wraps in the control: `soft` (default) or `off`. `hard` is not supported: it counts as `soft` and warns in a development build. */
export type GlassTextViewWrap = 'soft' | 'off';

/**
 * A multi-line text input that works in a plain `<form>` (C1-14). It wraps a native `<textarea>` and is filled, not glass:
 * the same fill and ring as the text field, with a box that is `rows` lines high. It does not resize and scrolls inside.
 * There is no clear button.
 *
 * `rows` (default 3) sets the height, `wrap` the wrapping. The form value is the text with its line breaks. The value, form
 * reset and restore, `required`, `minlength`, `maxlength`, autofill (`autocomplete`) and IME input work like a native
 * textarea. Name it with `aria-label`, `aria-labelledby` or a `<label for>`. See {@link GlassTextInputBase} for the shared
 * attributes, states and parts (`pattern` does not apply).
 *
 * @example
 * // <label for="m">Message</label>
 * // <glass-text-view id="m" name="message" rows="4" placeholder="Message"></glass-text-view>
 *
 * @tagname glass-text-view
 */
export class GlassTextView extends GlassTextInputBase {
  static tagName = 'glass-text-view';

  static override styles = [GlassTextInputBase.styles, textViewStyles];

  /** Number of text lines the box shows. Default 3. */
  @property({ type: Number, reflect: true })
  accessor rows = 3;

  /** How the text wraps: `soft` (default) or `off`. `hard` is not supported (see {@link GlassTextViewWrap}) and counts as `soft`. */
  @property({ reflect: true })
  accessor wrap: GlassTextViewWrap = 'soft';

  #warnedHard = false;

  protected override renderControl(): TemplateResult {
    return this.renderTextarea();
  }

  protected override controlAttributes(): GlassControlAttributes {
    const rows = Number.isFinite(this.rows) && this.rows >= 1 ? Math.floor(this.rows) : 3;
    // `hard` would add newlines to a native textarea's form value, but this host sends `value`, so it cannot work.
    if ((this.wrap as string) === 'hard' && !this.#warnedHard) {
      this.#warnedHard = true;
      devWarn('<glass-text-view> does not support wrap="hard" (the form value would not get the added line breaks). It wraps softly.');
    }
    return { rows: String(rows), wrap: this.wrap === 'off' ? 'off' : 'soft' };
  }
}
