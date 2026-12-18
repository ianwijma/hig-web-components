import { html, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassPopoverBase, popoverBaseStyles, type GlassSheetDismiss } from '../../bases/popover-base';
import { devWarn } from '../../config/dev';
import type { GlassLevel } from '../../config/settings';
import { upgradeProperties } from '../../mixins/upgrade-properties';
import { GlassButton } from '../button/button';
import { GlassSurface } from '../surface/surface';
import { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { popoverComponentStyles } from './popover.styles';

const SHEET_DISMISS_VALUES: readonly GlassSheetDismiss[] = ['grabber', 'close', 'both'];

/**
 * A popover: a glass panel that opens next to the control that invoked it, with an arrow that points at it.
 * In a narrow window (or container, see `sheet-by`) it is a sheet from the bottom edge instead.
 *
 * It is the native `popover` API on the host, so it works with no script: write
 * `<button commandfor="p" command="toggle-popover">` and `<glass-popover id="p">`. Light dismiss and Esc (`popover="auto"`,
 * the default), focus handling and the invoker's `aria-expanded` are the browser's. An author `popover="manual"` wins.
 * Open it from script with `showPopover({ source: button })`. The invoker is the anchor. Anchor and popover must be
 * in the same tree scope (both in the document, or both in one shadow root). A `<glass-button commandfor>` invoker works
 * too: its host is the anchor.
 *
 * The arrow follows the browser: it flips with the popover, clamps near a window edge and still points at the anchor,
 * and is left out in forced colours or when the anchor overlaps the popover. In forced colours the panel is `Canvas` with
 * a 1px `CanvasText` border. Reduce Motion: the popover fades, it does not scale. Reduce Transparency and Increase
 * Contrast are handled by the glass surface.
 *
 * The glass level is `thick` by default (Apple's kit, decision S09-h). Set `glass-level` on the popover, on an area, or
 * with `configure()` to change it, in that order of priority.
 *
 * Sheet: `sheet-dismiss` picks the controls that close it. `grabber` (default) is a bar at the top: drag it down to
 * dismiss (with rubber band and fling; press, Enter or Space closes it too). `close` is a round close button at the top end,
 * `both` shows both. The `gestures` setting turns the drag off. A popover never has an accessible role of its own: when the
 * content is interactive, give it `role="dialog"` and a label.
 *
 * Server markup: write `popover` on the tag (`<glass-popover popover>`), so the user agent hides it before it is upgraded.
 *
 * @tagname glass-popover
 *
 * @slot - The content of the popover.
 * @csspart surface - The glass surface behind the content.
 * @csspart body - The padded content box.
 * @csspart close - The round close button of a sheet.
 * @csspart grabber - The grabber button of a sheet.
 * @csspart panel - The box that moves while a sheet is dragged.
 * @cssprop {<length>} [--glass-popover-padding=var(--glass-space-content)] - Padding of the body.
 * @cssprop {<length>} [--glass-popover-max-inline-size=min(var(--glass-width-popover), 100vw - 2 * gap)] - Maximum width of the popover (the width token is a placeholder, not in the kit).
 * @fires beforetoggle - Before it opens or closes. Only an open (`newState` `open`) is cancelable: `preventDefault()` keeps it closed. A close cannot be cancelled. Native `ToggleEvent`.
 * @fires toggle - After it opened or closed. Native `ToggleEvent`.
 *
 * @attr {'auto' | 'manual'} [popover=auto] Native popover mode. `auto` (default) has light dismiss and Esc, `manual` has neither. The wrappers print it in server markup, so the page hides the content until the element is upgraded.
 * @attr {'window' | 'container'} sheet-by - Whether the width of the window or of the container makes it a sheet (setting).
 * @attr {string} glass-level - Glass level (setting). Default `thick`.
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Glass method (setting).
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 */
export class GlassPopover extends GlassPopoverBase {
  static tagName = 'glass-popover';

  /** @internal The elements the template uses. `define(GlassPopover)` registers them first (G26-e). */
  static override dependencies = [GlassSurface, GlassButton, GlassTablerIcon];

  static override defaultGlassLevel: GlassLevel = 'thick';

  static override styles = [...popoverBaseStyles, popoverComponentStyles];

  /**
   * Which controls dismiss the popover while it is a sheet: `grabber` (the bar at the top, default), `close` (a round
   * close button) or `both`. Has no effect in the popover presentation.
   */
  @property({ attribute: 'sheet-dismiss', reflect: true })
  accessor sheetDismiss: GlassSheetDismiss = 'grabber';

  override connectedCallback(): void {
    upgradeProperties(this, ['sheetDismiss']);
    super.connectedCallback();
  }

  protected override sheetDismissMode(): GlassSheetDismiss {
    if (SHEET_DISMISS_VALUES.includes(this.sheetDismiss)) return this.sheetDismiss;
    devWarn(`Invalid sheet-dismiss "${String(this.sheetDismiss)}" on <${this.localName}>. Use grabber, close or both. Using grabber.`);
    return 'grabber';
  }

  protected override render(): TemplateResult {
    return this.renderPanel(html`<slot></slot>`);
  }
}
