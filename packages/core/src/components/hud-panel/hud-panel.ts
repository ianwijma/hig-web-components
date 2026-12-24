import { html, type CSSResultGroup, type TemplateResult } from 'lit';
import { GlassPanelBase } from '../../bases/panel-base';
import { GlassConfig } from '../config/config';
import { GlassSurface } from '../surface/surface';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { hudPanelStyles } from './hud-panel.styles';

/**
 * A HUD panel (S22, C4-20): the dark, see-through panel of apps for pictures, video and other media, where a bright panel would distract. Everything
 * else is as on `glass-panel`, see {@link GlassPanelBase}.
 *
 * - **Dark in both colour schemes.** The panel and its content are an area with `color-scheme="dark"`, so slotted glass components are dark too. A
 *   `color-scheme` on the panel does nothing.
 * - **Glass.** The box is a `glass-surface`, in all three renderers. The glass level is the normal one (`regular`), made for media.
 *   Over a white page the white text is weak on it (about 3.6:1): use `glass-level="thick"` there.
 *
 * Keep it small and use little colour.
 *
 * @example
 * // <glass-hud-panel heading="Adjust"><glass-slider aria-label="Exposure"></glass-slider></glass-hud-panel>
 *
 * @tagname glass-hud-panel
 *
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Glass method of the panel (setting).
 * @attr {string} glass-level - See-through level of the panel (setting). Default `regular`.
 */
export class GlassHudPanel extends GlassPanelBase {
  static tagName = 'glass-hud-panel';

  /** @internal The elements the template uses. `define(GlassHudPanel)` registers them first (G26-e). */
  static override dependencies = [GlassConfig, GlassSurface, GlassTablerIcon];

  static override styles: CSSResultGroup = [GlassPanelBase.styles, hudPanelStyles];

  protected override renderDialog(): TemplateResult {
    return html`<glass-config color-scheme="dark">${super.renderDialog()}</glass-config>`;
  }

  protected override renderSurface(frame: TemplateResult): TemplateResult {
    return html`<glass-surface class="surface" part="surface" radius="sheet">${frame}</glass-surface>`;
  }
}
