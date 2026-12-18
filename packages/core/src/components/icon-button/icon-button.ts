import { html, nothing, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassButtonLookBase } from '../../bases/button-look-base';
import { devWarn } from '../../config/dev';
import type { TablerIconData } from '../../icons/types';
import { GlassSpinner } from '../spinner/spinner';
import { GlassSurface } from '../surface/surface';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { iconButtonStyles } from './icon-button.styles';

/**
 * An icon-only button in the Apple look (C1-02). It is a {@link GlassButtonLookBase}: the native inner `<button>`,
 * `type` (`submit` by default, `reset`, `button`), `name`, `value`, `disabled`, `loading`, press, hover, focus ring,
 * the six looks (`variant`, default `bordered`) and the roles (`button-role`) work as on `glass-button`, in a plain
 * `<form>` too. The glass looks embed a `glass-surface`: define `GlassSurface`, `GlassSpinner` and `GlassTablerIcon`
 * with it: `define(GlassIconButton, GlassSurface, GlassSpinner, GlassTablerIcon)`.
 *
 * The icon is the `icon` property (Tabler icon data, drawn by an internal `glass-tabler-icon`), or any icon element
 * in the default slot when `icon` is not set. It is as large as the label text of a button. While `loading` the
 * spinner takes the place of the icon.
 *
 * Shape (S06): a square, as wide as the control height of the size. On iOS it is a circle; on macOS small and
 * medium are rounded rectangles and large is a circle (like the text button, G24b-g).
 *
 * The accessible name is the `label` attribute, or `aria-label` / `aria-labelledby` on the host (these win over `label`),
 * or a `<label>`. With no name the button warns in development builds.
 *
 * @example
 * // el.icon = tablerSettings;
 * // <glass-icon-button label="Settings" variant="glass"></glass-icon-button>
 * // <glass-icon-button label="Add"><glass-tabler-icon></glass-tabler-icon></glass-icon-button>
 *
 * @tagname glass-icon-button
 *
 * @slot - An icon element (for example `glass-tabler-icon`), used when the `icon` property is not set. The spinner replaces it while loading.
 * @csspart icon - The wrapper of the icon.
 * @csspart glyph - The internal `glass-tabler-icon` that draws the `icon` property.
 * @csspart spinner - The spinner shown while loading.
 * @cssstate platform-ios - The resolved platform is iOS.
 * @cssstate platform-macos - The resolved platform is macOS.
 * @cssstate control-size-small - The resolved control size is small.
 * @cssstate control-size-medium - The resolved control size is medium.
 * @cssstate control-size-large - The resolved control size is large.
 *
 * @attr {string} label - The accessible name, set as `aria-label` of the inner button.
 * @attr {'small' | 'medium' | 'large'} control-size - Size of the button (setting).
 * @attr {'ios' | 'macos' | 'auto'} platform - Platform look (setting).
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Renderer of the glass looks (setting).
 * @attr {string} glass-level - Glass level of the glass looks (setting).
 * @attr {string} accent - Accent colour (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 * @attr {string} motion-press - Motion override of the press animation (setting).
 */
export class GlassIconButton extends GlassButtonLookBase {
  static tagName = 'glass-icon-button';

  /** @internal The elements the template uses. `define(GlassIconButton)` registers them first (G26-e). */
  static dependencies = [GlassSurface, GlassSpinner, GlassTablerIcon];

  static override styles: CSSResultGroup = [GlassButtonLookBase.styles, iconButtonStyles];

  /** The icon: one Tabler icon export (`tablerSettings`, ...). Property only. Without it the default slot is shown. */
  @property({ attribute: false })
  accessor icon: TablerIconData | undefined;

  /** The accessible name, `aria-label` of the inner button. `aria-label` and `aria-labelledby` on the host win. */
  @property({ reflect: true })
  accessor label = '';

  protected override get ownLabel(): string | null {
    return this.label.trim() || null;
  }

  #warned = false;

  protected override firstUpdated(changed: PropertyValues): void {
    super.firstUpdated(changed);
    // After the label wiring and a late `label` or `<label>` had their turn.
    queueMicrotask(() => this.#warnWithoutName());
  }

  #warnWithoutName(): void {
    if (this.#warned || !this.isConnected) return;
    const named =
      this.ownLabel !== null ||
      this.getAttribute('aria-label')?.trim() ||
      this.hasAttribute('aria-labelledby') ||
      this.labels.length > 0 ||
      this.textContent?.trim() ||
      // A slotted icon with its own name (`<glass-tabler-icon label="Add">`) names the button.
      [...this.children].some((child) => child.getAttribute('label')?.trim() || child.getAttribute('aria-label')?.trim());
    if (named) return;
    this.#warned = true;
    devWarn('<glass-icon-button> has no accessible name. Set the "label" attribute, or aria-label or aria-labelledby on the host.');
  }

  protected override render(): TemplateResult {
    return this.renderButton(html`
      ${this.renderLookLayers()}
      <span class="icon" part="icon" ?hidden=${this.loading}>
        ${this.icon
          ? html`<glass-tabler-icon part="glyph" aria-hidden="true" .icon=${this.icon}></glass-tabler-icon>`
          : html`<slot></slot>`}
      </span>
      ${this.loading ? html`<glass-spinner class="spinner" part="spinner" aria-hidden="true"></glass-spinner>` : nothing}
    `);
  }
}
