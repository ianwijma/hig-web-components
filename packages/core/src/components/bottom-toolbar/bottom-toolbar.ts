import { GlassToolbarBase } from '../../bases/toolbar-base';
import { bottomToolbarStyles } from './bottom-toolbar.styles';

/**
 * The bottom bar of an iOS screen (C5-02): the actions of the current view, as glass items over the content. It is the
 * toolbar base (B5, S32) with the sizes of a bottom bar: on iPhone 4 above, 28 at the sides and 32 below (84 high); in a
 * regular width (the iPad bar) 4/10/10/10 (58 high). The space below is at least the bottom safe area
 * (`--glass-space-safe-area-bottom`, the home indicator), so the items clear it. On macOS the bar keeps its shape with
 * macOS sizes (D: A4, the same as the tab bar). It has no title: the `title` slot is not shown.
 *
 * Same behaviour as `glass-toolbar`: role `toolbar`, one Tab stop, arrow keys, Home and End, overflow of the centre items into
 * a menu, glass items that merge and morph. The scroll state reflects the bottom edge: `:state(scrolled-under)` is set while
 * content is hidden below the visible area of the scroller. The app positions the bar (no forced `position`).
 *
 * @example
 * // <glass-bottom-toolbar aria-label="Actions" platform="ios">
 * //   <glass-icon-button slot="leading" label="Share" variant="glass"></glass-icon-button>
 * //   <glass-icon-button slot="trailing" label="Compose" variant="glass-prominent"></glass-icon-button>
 * // </glass-bottom-toolbar>
 *
 * @tagname glass-bottom-toolbar
 *
 * @slot - The centre items. They overflow into the menu of the overflow button when they do not fit (`overflow="never"` on an item keeps it).
 * @slot leading - Items at the inline start. They never overflow.
 * @slot trailing - Items at the inline end. They never overflow.
 *
 * @csspart base - The box that lays the zones out.
 * @csspart leading - The wrapper of the `leading` slot.
 * @csspart items - The wrapper of the centre items and the overflow button.
 * @csspart trailing - The wrapper of the `trailing` slot.
 * @csspart overflow - The overflow button.
 * @csspart menu - The overflow menu.
 *
 * @cssstate overflowing - At least one centre item is hidden in the overflow menu.
 * @cssstate scrolled-under - Content is scrolled under the bar (hidden below the visible area of the scroller).
 * @cssstate platform-ios - The resolved platform is iOS.
 * @cssstate platform-macos - The resolved platform is macOS.
 *
 * @cssprop {<length>} [--glass-bottom-toolbar-inline-size=100%] - Width of the bar.
 * @cssprop {<number>} [--glass-toolbar-scroll-edge=0] - 0 to 1: how much content is scrolled under the bar.
 *
 * @attr {string} overflow-label - Accessible name of the overflow button. Default `More`.
 * @attr {string} scroll-target - The id of the scroller behind the bar (looked up in the root of the bar). Without it: the page.
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 */
export class GlassBottomToolbar extends GlassToolbarBase {
  static override tagName = 'glass-bottom-toolbar';

  static override styles = bottomToolbarStyles;

  /** Content hides behind the bottom edge of the scroller. */
  protected override get scrollEdge(): 'top' | 'bottom' {
    return 'bottom';
  }
}
