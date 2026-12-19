import { html, nothing, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import { GlassButtonBase, buttonBaseStyles } from '../../bases/button-base';
import { resolveSetting } from '../../config/resolve';
import { materialTokenStyles } from '../../tokens/material.generated';
import { GlassSurface } from '../surface/surface';
import { shortcutTileStyles } from './shortcut-tile.styles';

/**
 * A shortcut tile (C7-09): the App Shortcuts tile of Spotlight and Shortcuts. A rounded rectangle filled with a colour,
 * with a white icon at the top-start corner and a one or two line label at the bottom-start corner. It wraps a native
 * `<button part="base">` on the button base (B5: `GlassButtonBase`), so it is focusable, activates with Enter and Space
 * and reports a native `click`. It has no event of its own.
 *
 * `color` is any CSS colour and fills the tile (default: the accent colour of the settings). The icon and the label are white,
 * so pick a colour that gives enough contrast (the default accent is the solid shade). With `glass` the tile is a glass
 * surface tinted with the colour instead of a solid fill.
 *
 * No form association (S46-j): the tile is a plain button. `type` is `button` by default, so it never submits a form, and it
 * sends no value. `type="submit"` and `type="reset"` still work like the button's.
 *
 * Hover lightens the fill, and a press scales the tile to 0.96 with `spring.snappy` (the `press` motion of the base).
 * Size and corner radius are tokens (iOS 160x100 radius 16, macOS 150x88 radius 12, PROVISIONAL, S46-k). The height is a
 * minimum: larger text (Dynamic Type, `textScale`) makes the tile taller and does not cut the label.
 *
 * @example
 * // <glass-shortcut-tile color="#34c759"><glass-tabler-icon slot="icon"></glass-tabler-icon>Start a run</glass-shortcut-tile>
 *
 * @tagname glass-shortcut-tile
 *
 * @slot - The label (up to two lines).
 * @slot icon - The icon at the top-start corner, white. Any icon element, for example `glass-tabler-icon`.
 * @csspart surface - The glass surface of the `glass` look.
 * @csspart fill - The layer that carries the colour.
 * @csspart icon - The wrapper of the icon slot.
 * @csspart label - The wrapper of the label.
 * @cssstate glass - The `glass` look is on.
 * @cssstate platform-ios - The resolved platform is iOS.
 * @cssstate platform-macos - The resolved platform is macOS.
 *
 * @attr {string} color - The colour of the tile, any CSS colour. Default: the accent colour.
 * @attr {boolean} glass - A glass surface tinted with the colour, instead of a solid fill.
 * @attr {string} glass-level - Glass level of the `glass` look (setting).
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Renderer of the `glass` look (setting).
 * @attr {'ios' | 'macos' | 'auto'} platform - Platform look (setting).
 * @attr {string} accent - Accent colour (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 *
 * @cssprop {<length>} [--glass-shortcut-tile-width] - Width of the tile. Default: the size token.
 * @cssprop {<length>} [--glass-shortcut-tile-height] - Height of the tile. Default: the size token.
 */
export class GlassShortcutTile extends GlassButtonBase {
  static tagName = 'glass-shortcut-tile';

  /** @internal The elements the template uses. `define(GlassShortcutTile)` registers them first (G26-e). */
  static dependencies = [GlassSurface];

  static override styles: CSSResultGroup = [materialTokenStyles, buttonBaseStyles, shortcutTileStyles];

  /** The colour of the tile, any CSS colour. Empty: the accent colour. */
  @property({ reflect: true })
  accessor color = '';

  /** A glass surface tinted with the colour, instead of a solid fill. */
  @property({ type: Boolean, reflect: true })
  accessor glass = false;

  #hasIcon = false;
  #radius: number | undefined;

  constructor() {
    super();
    // A tile never submits a form unless the page asks for it with `type` (S46-j).
    this.type = 'button';
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.syncGlassLevelStates();
    this.setCustomState('glass', this.glass);
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // The glass needs the radius of the tile in px (the `svg` and `webgl` renderers). The base has the radius from CSS.
    const base = this.nativeButton;
    if (this.glass && base) {
      const radius = parseFloat(getComputedStyle(base).borderStartStartRadius);
      if (Number.isFinite(radius) && radius !== this.#radius) {
        this.#radius = radius;
        // Straight to the surface: no second update (the template gives the same value from now on).
        const surface = this.renderRoot.querySelector<GlassSurface>('[part="surface"]');
        if (surface) surface.radius = radius;
      }
    }
  }

  protected override render(): TemplateResult {
    return this.renderButton(html`
      ${this.glass
        ? html`<glass-surface
            class="surface"
            part="surface"
            aria-hidden="true"
            .radius=${this.#radius ?? 'large'}
            .glassLevel=${resolveSetting(this, 'glassLevel')}
            .renderer=${resolveSetting(this, 'renderer')}
            ?pressed=${this.isPressed}
            .pressOrigin=${this.pressPoint}
          ></glass-surface>`
        : nothing}
      <span class="fill" part="fill" aria-hidden="true" style=${styleMap(this.color ? { '--_tile-color': this.color } : {})}></span>
      <span class="icon" part="icon" ?hidden=${!this.#hasIcon}
        ><slot name="icon" @slotchange=${this.#onIconSlot}></slot
      ></span>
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
