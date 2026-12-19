import type { PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassToolbarBase } from '../../bases/toolbar-base';
import { devWarn } from '../../config/dev';
import { windowToolbarStyles } from './window-toolbar.styles';

/** The look of a window toolbar: `unified` (the title in the row), `compact` (a lower row) or `expanded` (the title above the row). */
export type GlassWindowToolbarStyle = 'unified' | 'compact' | 'expanded';

/** Whether the empty area of the bar drags the window: `auto` (default) or `none`. */
export type GlassWindowToolbarDragRegion = 'auto' | 'none';

const STYLES: readonly GlassWindowToolbarStyle[] = ['unified', 'compact', 'expanded'];
const DRAG_REGIONS: readonly GlassWindowToolbarDragRegion[] = ['auto', 'none'];

/**
 * The toolbar in the titlebar of a macOS window (C5-03), for apps in an Electron or Tauri window with a custom titlebar. It is
 * the toolbar base (B5, S32) with the sizes of a macOS window toolbar and three looks, chosen with `toolbar-style` (a look only,
 * so an attribute and not another tag, D: P16): `unified` (default, Apple's automatic style: 52 high, items 36), `compact`
 * (38 high, items 24; sizes PROVISIONAL, Apple gives no number) and `expanded` (a title row of 31 above a toolbar row of 44).
 *
 * Window controls: the room for the traffic lights comes from the titlebar insets (`--glass-space-titlebar-x` and
 * `--glass-space-titlebar-height`, set by `setTitlebarInsets()` or by the browser's `env(titlebar-area-*)`), never from a number
 * in the bar. Without insets nothing is reserved.
 *
 * Drag region: the bar's empty area drags the window. The shadow box has `app-region: drag` (and `-webkit-app-region: drag`), and
 * every slotted item and the overflow button have `no-drag`. For Tauri the host has the attribute `data-tauri-drag-region`
 * (slotted items keep their own event target, so they stay clickable; a press on the empty area of the shadow retargets to the
 * host). The elements slotted in `title` get the attribute too (Tauri reads the pressed element only), and lose it when they leave
 * the slot. `drag-region="none"` turns all of it off.
 *
 * Inactive window (macOS always does this): while the window is not active the title takes the tertiary label colour and the glass
 * items lose their tint. Dimming the whole bar is the global `windowInactiveDim` setting (`:state(window-inactive-dim)`).
 *
 * Same behaviour as `glass-toolbar` otherwise: role `toolbar`, one Tab stop, arrow keys, Home and End, overflow of the
 * centre items into a menu, glass items that merge and morph.
 *
 * @example
 * // <glass-window-toolbar aria-label="Window" toolbar-style="unified">
 * //   <glass-icon-button slot="leading" label="Sidebar" variant="glass"></glass-icon-button>
 * //   <span slot="title">Documents</span>
 * //   <glass-button slot="trailing" variant="glass">Share</glass-button>
 * // </glass-window-toolbar>
 *
 * @tagname glass-window-toolbar
 *
 * @slot - The centre items. They overflow into the menu of the overflow button when they do not fit (`overflow="never"` on an item keeps it).
 * @slot leading - Items at the inline start, after the room for the window controls. They never overflow.
 * @slot trailing - Items at the inline end. They never overflow.
 * @slot title - The title of the window.
 *
 * @csspart base - The box that lays the zones out. It is the drag region.
 * @csspart leading - The wrapper of the `leading` slot.
 * @csspart title - The wrapper of the `title` slot.
 * @csspart items - The wrapper of the centre items and the overflow button.
 * @csspart trailing - The wrapper of the `trailing` slot.
 * @csspart overflow - The overflow button.
 * @csspart menu - The overflow menu.
 *
 * @cssstate overflowing - At least one centre item is hidden in the overflow menu.
 * @cssstate scrolled-under - Content is scrolled under the bar.
 * @cssstate has-title - The `title` slot has content.
 * @cssstate window-inactive - The window is not active: the title is tertiary and the items have no tint.
 * @cssstate window-inactive-dim - The window is inactive and the global `windowInactiveDim` setting is on: the bar is dimmed.
 *
 * @cssprop {<length>} [--glass-window-toolbar-inline-size=100%] - Width of the bar.
 * @cssprop {<number>} [--glass-toolbar-scroll-edge=0] - 0 to 1: how much content is scrolled under the bar.
 *
 * @attr {'unified' | 'compact' | 'expanded'} [toolbar-style=unified] - The look of the bar.
 * @attr {'auto' | 'none'} [drag-region=auto] - `none` turns the window drag region off.
 * @attr {string} overflow-label - Accessible name of the overflow button. Default `More`.
 * @attr {string} scroll-target - The id of the scroller behind the bar (looked up in the root of the bar). Without it: the page.
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 */
export class GlassWindowToolbar extends GlassToolbarBase {
  static override tagName = 'glass-window-toolbar';

  static override styles = windowToolbarStyles;

  /** The look of the bar: `unified` (default), `compact` or `expanded`. */
  @property({ attribute: 'toolbar-style', reflect: true })
  accessor toolbarStyle: GlassWindowToolbarStyle = 'unified';

  /** `auto` (default): the empty area of the bar drags the window. `none`: it does not. */
  @property({ attribute: 'drag-region', reflect: true })
  accessor dragRegion: GlassWindowToolbarDragRegion = 'auto';

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    // A removed attribute sets the property to `null`: that is the default, not a mistake.
    if (changed.has('toolbarStyle') && this.toolbarStyle != null && !STYLES.includes(this.toolbarStyle)) {
      devWarn(`Invalid toolbar-style "${this.toolbarStyle}" on <glass-window-toolbar>. It is shown as "unified".`);
    }
    if (changed.has('dragRegion') && this.dragRegion != null && !DRAG_REGIONS.includes(this.dragRegion)) {
      devWarn(`Invalid drag-region "${this.dragRegion}" on <glass-window-toolbar>. It works as "auto".`);
    }
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // Tauri looks for this attribute on the element that is pressed. It is on the host, so a press on the empty shadow area
    // (retargeted to the host) drags the window, and a slotted item (its own target) stays a button.
    this.toggleAttribute('data-tauri-drag-region', this.dragRegion !== 'none');
    this.#markTitles();
  }

  /** The slotted title elements that carry `data-tauri-drag-region` (set by the bar, so only these are removed again). */
  readonly #marked = new Set<Element>();

  /**
   * A press on a slotted title is its own event target, so the host attribute does not reach it: the elements slotted in `title`
   * get the attribute too, and lose it when they leave the slot, when `drag-region` is `none` or when the bar disconnects. Only
   * the direct slotted element is marked (Tauri reads the attribute of the pressed element only).
   */
  #markTitles(): void {
    const slot = this.renderRoot?.querySelector<HTMLSlotElement>('slot[name="title"]');
    const wanted = this.dragRegion === 'none' || !this.isConnected ? [] : (slot?.assignedElements() ?? []);
    for (const element of this.#marked) {
      if (!wanted.includes(element)) {
        element.removeAttribute('data-tauri-drag-region');
        this.#marked.delete(element);
      }
    }
    for (const element of wanted) {
      if (element.hasAttribute('data-tauri-drag-region')) continue;
      element.setAttribute('data-tauri-drag-region', '');
      this.#marked.add(element);
    }
  }

  readonly #onTitleChange = (): void => this.#markTitles();

  protected override firstUpdated(changed: PropertyValues): void {
    super.firstUpdated(changed);
    this.renderRoot.querySelector('slot[name="title"]')?.addEventListener('slotchange', this.#onTitleChange);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#markTitles();
  }
}
