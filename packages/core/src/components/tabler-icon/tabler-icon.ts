import { nothing, svg, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { GlassIconBase } from '../../bases/icon-base';
import { getTablerRtl } from '../../icons/tabler-rtl';
import type { TablerIconData } from '../../icons/types';
import { tablerIconStyles } from './tabler-icon.styles';

/**
 * A Tabler icon (MIT, D: Q16). The app imports the icon it uses from
 * `@hig-web-components/core/icons/tabler` and passes it as a property, so bundlers drop
 * every other icon (G5-1, D: Q24):
 *
 * @example
 * import { GlassTablerIcon, define } from '@hig-web-components/core';
 * import { tablerHome } from '@hig-web-components/core/icons/tabler';
 * define(GlassTablerIcon);
 * // <glass-tabler-icon text-style="headline" label="Home"></glass-tabler-icon>
 * // el.icon = tablerHome;
 *
 * Size, stroke, scale, label and mirroring come from {@link GlassIconBase}. Direction
 * icons (arrows, chevrons, text-like icons) mirror in right-to-left text by default (G5-4).
 *
 * @tagname glass-tabler-icon
 */
export class GlassTablerIcon extends GlassIconBase {
  static tagName = 'glass-tabler-icon';

  static override styles = [GlassIconBase.styles, tablerIconStyles];

  /** The icon data, one `tabler<Name>` or `tabler<Name>Filled` export. Property only. */
  @property({ attribute: false })
  accessor icon: TablerIconData | undefined;

  protected override get flipsInRtl(): boolean {
    return this.icon !== undefined && getTablerRtl().has(this.icon.name);
  }

  protected override renderIcon(): TemplateResult | typeof nothing {
    const icon = this.icon;
    if (!icon) return nothing;
    return svg`<svg viewBox="0 0 24 24" class=${icon.filled ? 'filled' : 'outline'}>${icon.nodes.map(
      ([, attrs]) =>
        svg`<path
          d=${ifDefined(attrs.d)}
          fill=${ifDefined(attrs.fill)}
          stroke=${ifDefined(attrs.stroke)}
          opacity=${ifDefined(attrs.opacity)}
        ></path>`,
    )}</svg>`;
  }
}
