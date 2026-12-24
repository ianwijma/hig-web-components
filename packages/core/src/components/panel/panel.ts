import { html, type CSSResultGroup, type TemplateResult } from 'lit';
import { GlassPanelBase } from '../../bases/panel-base';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { panelStyles } from './panel.styles';

/**
 * A panel (S22, C4-19): a small floating window with controls or information for what the user works on (fonts, colours, an inspector). It never
 * blocks the page. See {@link GlassPanelBase} for the title bar, moving and resizing by pointer and keyboard, place, size, closing and the order of
 * several panels, and {@link GlassDialogBase} for `open`, `show()`, `close()`, `requestClose()`, `returnValue` and the events.
 *
 * It is a macOS pattern and draws the macOS look on both platforms, with larger sizes on iOS. Its background is solid, not glass: use
 * `glass-hud-panel` for the dark see-through one, in apps for media. On a phone a `glass-sheet` with `undimmed-detent` is usually the better choice.
 *
 * Give it a short noun as its title ("Fonts", "Colors").
 *
 * @example
 * // <button commandfor="fonts" command="--show">Fonts</button>
 * // <glass-panel id="fonts" heading="Fonts">...</glass-panel>
 *
 * @tagname glass-panel
 */
export class GlassPanel extends GlassPanelBase {
  static tagName = 'glass-panel';

  /** @internal The elements the template uses. `define(GlassPanel)` registers them first (G26-e). */
  static override dependencies = [GlassTablerIcon];

  static override styles: CSSResultGroup = [GlassPanelBase.styles, panelStyles];

  protected override renderSurface(frame: TemplateResult): TemplateResult {
    return html`<div class="surface" part="surface">${frame}</div>`;
  }
}
