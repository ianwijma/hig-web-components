import { html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { cardBaseStyles, GlassCardBase } from '../../bases/card-base';
import { devWarn } from '../../config/dev';
import type { GlassLevel } from '../../config/settings';
import { widgetStyles } from './widget.styles';

/** The widget families, named like Apple's `WidgetFamily` (S46-b). */
export const WIDGET_FAMILIES = [
  'system-small',
  'system-medium',
  'system-large',
  'system-extra-large',
  'accessory-circular',
  'accessory-rectangular',
  'accessory-inline',
] as const;

/** A widget family. */
export type GlassWidgetFamily = (typeof WIDGET_FAMILIES)[number];

/** The rendering modes, named like Apple's `WidgetRenderingMode` (S46-c). */
export const WIDGET_RENDERING_MODES = ['full-color', 'accented', 'vibrant'] as const;

/** A widget rendering mode. */
export type GlassWidgetRenderingMode = (typeof WIDGET_RENDERING_MODES)[number];

/**
 * A widget card (C7-01): the Home Screen, StandBy and Lock Screen widget look in every family and rendering mode. It wraps
 * an `<article part="base">` on the card base (B5: `GlassCardBase`) with a glass surface behind the content. It is a
 * look only (P16): `family` and `rendering-mode` change how the card draws, not what it does. It has no event, is not
 * focusable and is not a link (put a link inside it).
 *
 * `family` (Apple's `WidgetFamily`): `system-small` (default), `system-medium`, `system-large`, `system-extra-large`,
 * `accessory-circular`, `accessory-rectangular` and `accessory-inline` (one line of text without background). The sizes are
 * tokens (iOS and macOS sets) and PROVISIONAL, see decision S46-b. Set `--glass-widget-width` and `--glass-widget-height`
 * on the host to give a card another size. The height is a minimum (except `accessory-circular`): larger text makes the card
 * taller and does not cut the content. The content margin is 16 on the system families and none on the accessory
 * families, where the content fills the shape.
 *
 * `rendering-mode` (Apple's `WidgetRenderingMode`): `full-color` (default) is the glass card with the content in full
 * colour. `accented` is the tinted Home Screen look: the glass is tinted with the accent colour (`accent` setting), the
 * content is monochrome, the elements that carry the attribute `widget-accentable` (Apple's `widgetAccentable`) take the accent colour, and the `background` slot
 * is not shown (Apple removes the background there). `vibrant` is the Lock Screen look: clear glass, no background slot,
 * monochrome content. The accessory families use `vibrant` when `rendering-mode` is not set (by rule P19). Light and dark
 * follow the `color-scheme` setting.
 *
 * Under Reduce Transparency the glass is the opaque material (surface behaviour), under Increase Contrast and forced
 * colours the card gets an outline. When the content of the default slot changes it cross-fades (`state` motion,
 * Reduce Motion: a fade, `motion="none"`: none). `enter` and `exit` are run by the container.
 *
 * Server rendering: before the tag is defined the content is plain text on the page and the `background` content is drawn
 * as it is. Hide the background until then with `glass-widget:not(:defined) > [slot="background"] { display: none; }` in the
 * page's CSS.
 *
 * @example
 * // <glass-widget family="system-medium"><strong>Weather</strong><span>21°</span></glass-widget>
 * // <glass-widget family="system-small" rendering-mode="accented"><span widget-accentable>7</span> tasks</glass-widget>
 *
 * @tagname glass-widget
 *
 * @slot - The content of the widget.
 * @slot background - Optional full-bleed background (an image, a gradient). Not shown in the `accented` and `vibrant` modes.
 * @csspart base - The `<article>`.
 * @csspart surface - The glass surface. Not rendered in `accessory-inline`.
 * @csspart background - The wrapper of the `background` slot.
 * @csspart tint - The accent tint of the `accented` mode.
 * @csspart content - The wrapper of the default slot.
 * @cssstate rendering-full-color - The effective rendering mode is `full-color`.
 * @cssstate rendering-accented - The effective rendering mode is `accented`.
 * @cssstate rendering-vibrant - The effective rendering mode is `vibrant`.
 * @cssstate more-contrast - Increase Contrast is on. The widget has an outline.
 *
 * @cssprop {<length>} [--glass-widget-width] - Width of the widget. Default: the size of the family.
 * @cssprop {<length>} [--glass-widget-height] - Height of the widget. Default: the size of the family.
 * @cssprop {<length>} [--glass-widget-radius] - Corner radius. Default: the radius of the family.
 * @cssprop {<length>} [--glass-widget-padding] - Content margin. Default: the content margin of the family.
 *
 * @attr {'system-small' | 'system-medium' | 'system-large' | 'system-extra-large' | 'accessory-circular' | 'accessory-rectangular' | 'accessory-inline'} [family=system-small] - The widget family (size and shape).
 * @attr {'full-color' | 'accented' | 'vibrant'} rendering-mode - How the widget draws. Default `full-color`, `vibrant` for the accessory families.
 * @attr {string} label - The accessible name of the article. `aria-label` and `aria-labelledby` of the host win.
 * @attr {string} glass-level - See-through level (setting). `vibrant` always uses `clear`.
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Glass method (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 */
export class GlassWidget extends GlassCardBase {
  static tagName = 'glass-widget';

  static override styles = [cardBaseStyles, widgetStyles];

  /** The widget family. An unknown value warns and draws `system-small`. */
  @property({ reflect: true })
  accessor family: GlassWidgetFamily = 'system-small';

  /** How the widget draws. Unset: `full-color`, and `vibrant` for the accessory families. An unknown value is ignored with a warning. */
  @property({ attribute: 'rendering-mode', reflect: true })
  accessor renderingMode: GlassWidgetRenderingMode | null | undefined;

  /** The family in use: `family`, or `system-small` when it is not a known family. */
  get resolvedFamily(): GlassWidgetFamily {
    return (WIDGET_FAMILIES as readonly string[]).includes(this.family) ? this.family : 'system-small';
  }

  /** The rendering mode in use: `rendering-mode`, else `vibrant` for an accessory family and `full-color` for the rest. */
  get resolvedRenderingMode(): GlassWidgetRenderingMode {
    const mode = this.renderingMode;
    if (mode && (WIDGET_RENDERING_MODES as readonly string[]).includes(mode)) return mode;
    return this.resolvedFamily.startsWith('accessory-') ? 'vibrant' : 'full-color';
  }

  protected override willUpdate(changed: PropertyValues): void {
    // The mode and family states come first: the base reads the radius (a CSS custom property of the family) in `willUpdate`.
    // A removed attribute sets the property to `null`: that is the default, not a wrong value.
    if (changed.has('family') && this.family && this.family !== this.resolvedFamily) {
      devWarn(`<glass-widget> family "${this.family}" is not one of ${WIDGET_FAMILIES.join(', ')}. system-small is used.`);
    }
    if (changed.has('renderingMode') && this.renderingMode && this.renderingMode !== this.resolvedRenderingMode) {
      devWarn(`<glass-widget> rendering-mode "${this.renderingMode}" is not one of ${WIDGET_RENDERING_MODES.join(', ')}. It is ignored.`);
    }
    const mode = this.resolvedRenderingMode;
    for (const name of WIDGET_RENDERING_MODES) this.setCustomState(`rendering-${name}`, name === mode);
    super.willUpdate(changed);
  }

  protected override showSurface(): boolean {
    return this.resolvedFamily !== 'accessory-inline';
  }

  /** Lock Screen glass is clear (S46-c). The other modes use the level of the settings. */
  protected override surfaceLevel(): GlassLevel {
    return this.resolvedRenderingMode === 'vibrant' ? 'clear' : super.surfaceLevel();
  }

  protected override render(): TemplateResult {
    return this.renderCard(
      html`<slot></slot>`,
      html`<div part="background" aria-hidden="true"><slot name="background"></slot></div><div part="tint" aria-hidden="true"></div>`,
    );
  }
}
