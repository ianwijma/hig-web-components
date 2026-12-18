import { GlassTabItemBase } from '../../bases/tab-item-base';
import { tabBarItemStyles } from './tab-bar-item.styles';

/**
 * One item of a tab bar (C5-08): an icon over a label, with an optional badge. Put items in a `glass-tab-bar`; the bar
 * keeps exactly one of them selected. An item can be selected by the user (click, tap, arrow keys, a drag across the bar)
 * and from code (`selected`, or `value` of the bar).
 *
 * In the default mode the item is the tab of an APG Tabs widget: `ElementInternals` gives the host the role `tab` with
 * `aria-selected`, and the app may point `aria-controls` at its panel. A custom element cannot wrap a native tab (D: Q18),
 * so the role comes from the internals. When an item has `href`, the bar becomes a `<nav>` of links and the item renders
 * a native `<a>`; the selected item has `aria-current="page"`. Layout, parts, states and the properties are documented on
 * {@link GlassTabItemBase}.
 *
 * @example
 * // <glass-tab-bar aria-label="Sections">
 * //   <glass-tab-bar-item value="inbox" badge="3">Inbox</glass-tab-bar-item>
 * //   <glass-tab-bar-item value="sent">Sent</glass-tab-bar-item>
 * // </glass-tab-bar>
 * // item.icon = tablerInbox;
 *
 * @tagname glass-tab-bar-item
 */
export class GlassTabBarItem extends GlassTabItemBase {
  static tagName = 'glass-tab-bar-item';

  static override styles = [tabBarItemStyles];
}
