import { html, nothing, type CSSResultGroup, type TemplateResult } from 'lit';
import { GlassButtonLookBase } from '../../bases/button-look-base';
import { GlassSpinner } from '../spinner/spinner';
import { GlassSurface } from '../surface/surface';
import { buttonStyles } from './button.styles';

export type { GlassButtonRole, GlassButtonVariant } from '../../bases/button-look-base';

/**
 * A push button in the Apple look. It works in a plain `<form>`: `type="submit"` (default) submits, `type="reset"`
 * resets, `type="button"` does nothing (see {@link GlassButtonBase}).
 *
 * Looks (`variant`, G24b-a): `borderless`, `bordered` (default), `bordered-tinted`, `bordered-prominent`, `glass`
 * and `glass-prominent`. The glass looks embed a `glass-surface`, so they follow the `renderer` and `glass-level`
 * settings of the button. Define `GlassSurface` for them, `GlassSpinner` for `loading`, and an icon element for
 * the `icon` slot: `define(GlassButton, GlassSurface, GlassSpinner)`.
 *
 * Roles (`button-role`, G24b-b, c, d) change the look only: `primary` is always filled with the accent colour,
 * `destructive` is red, `cancel` looks like `normal`. They add no key handling: Return does not press a primary
 * button and Escape does not press a cancel button.
 *
 * Loading (G24b-e, f): the spinner takes the place of the leading icon and the label stays. The button keeps focus
 * and is `aria-busy`; a click does nothing and does not submit.
 *
 * The accessible name is the text in the default slot, or `aria-label` / `aria-labelledby` on the host.
 *
 * @example
 * // <glass-button variant="bordered-prominent">Save</glass-button>
 * // <glass-button variant="glass" type="button"><glass-tabler-icon slot="icon"></glass-tabler-icon>Share</glass-button>
 *
 * @tagname glass-button
 *
 * @slot - The label text.
 * @slot icon - A leading icon (for example `glass-tabler-icon`). The spinner replaces it while loading. In right-to-left text it sits on the right.
 * @csspart surface - The embedded `glass-surface` of the glass looks.
 * @csspart fill - The layer behind the content that carries the fill and, under Increase Contrast, the border.
 * @csspart icon - The wrapper of the icon slot.
 * @csspart label - The wrapper of the label.
 * @csspart spinner - The spinner shown while loading.
 * @cssstate platform-ios - The resolved platform is iOS.
 * @cssstate platform-macos - The resolved platform is macOS.
 * @cssstate control-size-small - The resolved control size is small.
 * @cssstate control-size-medium - The resolved control size is medium.
 * @cssstate control-size-large - The resolved control size is large.
 *
 * @attr {'borderless' | 'bordered' | 'bordered-tinted' | 'bordered-prominent' | 'glass' | 'glass-prominent'} variant - The look. Default `bordered`.
 * @attr {'normal' | 'primary' | 'destructive' | 'cancel'} button-role - The role, a look only. Default `normal`.
 * @attr {'small' | 'medium' | 'large'} control-size - Size of the button (setting).
 * @attr {'ios' | 'macos' | 'auto'} platform - Platform look (setting).
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Renderer of the glass looks (setting).
 * @attr {string} glass-level - Glass level of the glass looks (setting).
 * @attr {string} accent - Accent colour (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 * @attr {string} motion-press - Motion override of the press animation (setting).
 *
 * @cssprop [--glass-color-accent] - Accent colour of the prominent and tinted looks and of the label.
 */
export class GlassButton extends GlassButtonLookBase {
  static tagName = 'glass-button';

  /** @internal The elements the template uses. `define(GlassButton)` registers them first (G26-e). */
  static dependencies = [GlassSurface, GlassSpinner];

  static override styles: CSSResultGroup = [GlassButtonLookBase.styles, buttonStyles];

  #hasIcon = false;

  protected override render(): TemplateResult {
    return this.renderButton(html`
      ${this.renderLookLayers()}
      <span class="icon" part="icon" ?hidden=${this.loading || !this.#hasIcon}
        ><slot name="icon" @slotchange=${this.#onIconSlot}></slot
      ></span>
      ${this.loading ? html`<glass-spinner class="spinner" part="spinner" aria-hidden="true"></glass-spinner>` : nothing}
      <span class="label" part="label"><slot></slot></span>
    `);
  }

  readonly #onIconSlot = (event: Event): void => {
    const has = (event.target as HTMLSlotElement).assignedNodes().length > 0;
    if (has === this.#hasIcon) return;
    this.#hasIcon = has;
    this.requestUpdate();
  };
}
