import { GlassToolbarBase } from '../../bases/toolbar-base';
import { toolbarStyles } from './toolbar.styles';

/**
 * The top bar of a screen or a view (C5-01): items at the leading and trailing edge, centre items that overflow into a menu,
 * and a short title. It is the toolbar base (B5, S32) with the sizes of a top bar. iOS: 54 high (items 44, padding below 10),
 * 16 at the sides (10 in a regular width, the iPad bar), the title centred. macOS: 44 high (items 36, padding below 8),
 * 8 at the sides, the title at the inline start after the leading items.
 *
 * The bar is transparent, as the bars of iOS 26 and macOS 26 are: the items and groups on it are glass capsules over the
 * content, and glass buttons next to each other merge and morph through the effect group the bar is. The app positions the bar
 * (it forces no `position`) and sets its width with `--glass-toolbar-inline-size` (default `100%`). The status bar area
 * (`--glass-space-safe-area-top`) is kept clear above it.
 *
 * Role `toolbar`, one Tab stop, arrow keys, Home and End (see the toolbar base). Name it with `aria-label` or `aria-labelledby`.
 *
 * @example
 * // <glass-toolbar aria-label="Document" platform="ios">
 * //   <glass-icon-button slot="leading" label="Back" variant="glass"></glass-icon-button>
 * //   <span slot="title">Notes</span>
 * //   <glass-button-group><glass-button variant="glass">Bold</glass-button><glass-button variant="glass">Italic</glass-button></glass-button-group>
 * //   <glass-button slot="trailing" variant="glass-prominent">Done</glass-button>
 * // </glass-toolbar>
 *
 * @tagname glass-toolbar
 *
 * @slot - The centre items. They overflow into the menu of the overflow button when they do not fit (`overflow="never"` on an item keeps it).
 * @slot leading - Items at the inline start (back, close, the sidebar toggle). They never overflow.
 * @slot trailing - Items at the inline end (the primary action, search, More). They never overflow.
 * @slot title - A short title (about 15 characters or fewer).
 *
 * @csspart base - The box that lays the zones out.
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
 * @cssstate platform-ios - The resolved platform is iOS.
 * @cssstate platform-macos - The resolved platform is macOS.
 *
 * @cssprop {<length>} [--glass-toolbar-inline-size=100%] - Width of the bar.
 * @cssprop {<number>} [--glass-toolbar-scroll-edge=0] - 0 to 1: how much content is scrolled under the bar.
 *
 * @attr {string} overflow-label - Accessible name of the overflow button. Default `More`.
 * @attr {string} scroll-target - The id of the scroller behind the bar (looked up in the root of the bar). Without it: the page.
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 */
export class GlassToolbar extends GlassToolbarBase {
  static override tagName = 'glass-toolbar';

  static override styles = toolbarStyles;
}
