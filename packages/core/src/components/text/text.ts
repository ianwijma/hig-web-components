import { html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { styleMap } from 'lit/directives/style-map.js';
import { GlassPreferencesController } from '../../a11y/preferences';
import { GlassElement } from '../../glass-element';
import type { GlassTextStyleName } from '../../tokens/metrics';
import { textStyles } from './text.styles';

/** Label colour steps of the `color` attribute. Absent means the colour is inherited. */
export type GlassTextColor = 'primary' | 'secondary' | 'tertiary' | 'quaternary';

/**
 * Text in one of the 11 text styles. Size, line height, weight and tracking come from the `--glass-font-<style>-*`
 * tokens, so the platform, `textSizing` and `textScale` apply without extra code.
 *
 * The text stays in the light DOM: `<h1><glass-text text-style="large-title">` keeps its heading meaning, and
 * selection, find in page and copy work. The colour is inherited unless `color` or `--glass-text-color` is set, so
 * text on buttons, tinted fills and clear glass keeps the colour of its container. The font family is inherited too.
 * Under Increase Contrast the emphasized weight is used.
 *
 * @example
 * // <glass-text text-style="title-2" emphasized color="secondary">Recents</glass-text>
 *
 * @tagname glass-text
 *
 * @slot - The text.
 * @csspart base - The box that holds the text and carries its style.
 * @cssstate more-contrast - Increase Contrast is on (media query or the `contrast` setting). The emphasized weight is used.
 * @cssstate line-limited - A `line-limit` is set. The text is a block that clips after that many lines.
 * @cssstate platform-ios - The resolved platform is iOS. The text style tokens are the iOS ones.
 * @cssstate platform-macos - The resolved platform is macOS. The text style tokens are the macOS ones.
 * @cssprop [--glass-text-color] - Text colour. Overrides the `color` attribute.
 *
 * @attr {'primary' | 'secondary' | 'tertiary' | 'quaternary'} color - Label colour step. Absent: the colour is inherited.
 */
export class GlassText extends GlassElement {
  static tagName = 'glass-text';

  static override styles = [textStyles];

  readonly #preferences = new GlassPreferencesController(this);

  /** Text style that sets size, line height, weight and tracking. */
  @property({ attribute: 'text-style', reflect: true })
  accessor textStyle: GlassTextStyleName = 'body';

  /** Use the emphasized weight of the text style. */
  @property({ type: Boolean, reflect: true })
  accessor emphasized = false;

  /** Label colour step. Absent: the colour is inherited. */
  @property({ reflect: true })
  accessor color: GlassTextColor | undefined;

  /** Number of lines before the text is cut off. 1 shows an ellipsis, more clamp the lines. Absent: no limit. */
  @property({ attribute: 'line-limit', type: Number })
  accessor lineLimit: number | undefined;

  /** Use the monospaced font. */
  @property({ type: Boolean, reflect: true })
  accessor monospaced = false;

  /** The line limit when it is a whole number of 1 or more, otherwise none. */
  get #lines(): number | undefined {
    const limit = this.lineLimit;
    return typeof limit === 'number' && Number.isFinite(limit) && limit >= 1 ? Math.floor(limit) : undefined;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
    this.setCustomState('line-limited', this.#lines !== undefined);
  }

  protected override render(): TemplateResult {
    const lines = this.#lines;
    return html`<span
      class=${classMap({ base: true, single: lines === 1, multi: lines !== undefined && lines > 1 })}
      part="base"
      style=${styleMap(lines !== undefined && lines > 1 ? { '--_glass-text-lines': String(lines) } : {})}
      ><slot></slot
    ></span>`;
  }
}
