import { html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { GlassLabelController } from '../../a11y/label';
import { GlassTabItemBase, registerTabOwner, type GlassTabOwner } from '../../bases/tab-item-base';
import { devWarn } from '../../config/dev';
import { DragTracker, type DragState } from '../../gestures/drag-tracker';
import { observeScrollMinimise } from '../../gestures/scroll-hooks';
import { GlassElement } from '../../glass-element';
import { isComposing, navigationAction } from '../../interaction/key-map';
import { RovingFocusController } from '../../interaction/roving-focus';
import { resolveDirection } from '../../locale/resolve';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { GlassSurface } from '../surface/surface';
import { tabBarStyles } from './tab-bar.styles';

/** When a key moves the selection: `automatic` (the selection follows focus, the default) or `manual` (Space or Enter selects). */
export type GlassTabBarActivation = 'automatic' | 'manual';

/** When the bar shrinks to a compact capsule while a scroller moves: never (the default), or when the content scrolls down or up. */
export type GlassTabBarMinimise = 'never' | 'scroll-down' | 'scroll-up';

/** The motion channel of the minimise progress: 0 is the full bar, 1 the compact capsule. */
const MINIMISE = '--glass-tab-bar-minimise';

/** The motion channel of the search tab (S35): 0 is the full bar, 1 the compact capsule of the previous tab beside the expanded search capsule. The search tab writes it. */
const EXPAND = '--glass-tab-bar-expand';

/** Opacity the bar starts from when it minimises or restores under Reduce Motion: the width jumps and this fade remains. */
const FADE_FROM = 0.4;

const ACTIVATIONS: readonly GlassTabBarActivation[] = ['automatic', 'manual'];
const MINIMISES: readonly GlassTabBarMinimise[] = ['never', 'scroll-down', 'scroll-up'];
/** The values of `minimise` that follow a scroller. */
const MINIMISE_SCROLL: readonly GlassTabBarMinimise[] = ['scroll-down', 'scroll-up'];

/** Roles of a control that can be used on its own: a click or key on it is not a click or key on the item that holds it. */
const CONTROL_ROLES: readonly string[] = [
  'button', 'checkbox', 'radio', 'switch', 'slider', 'spinbutton', 'textbox', 'searchbox', 'combobox', 'link', 'menuitem',
  'menuitemcheckbox', 'menuitemradio', 'option',
];

/** Native elements a user can operate. */
const NATIVE_CONTROLS = 'a[href], button, input, select, textarea, summary, label, [contenteditable]:not([contenteditable="false"])';

/** True for an interactive control: a native one, editable text, an element with a control role, or a glass control. */
function isControl(element: Element): boolean {
  if (element.matches(NATIVE_CONTROLS)) return true;
  const given = element.getAttribute('role');
  if (given !== null) return CONTROL_ROLES.includes(given.trim().split(/\s+/)[0] ?? '');
  if (!element.localName.startsWith('glass-')) return false;
  const role = (element as unknown as { internals?: ElementInternals }).internals?.role;
  return role != null && CONTROL_ROLES.includes(role);
}

/**
 * True when an event came from a control inside an item (a button or a switch slotted into it): that control owns the
 * event, the item is not selected by it. The item's own shadow tree (the native link or button of a bar of links) does not count.
 */
function fromNestedControl(event: Event, bar: Element): boolean {
  for (const node of event.composedPath()) {
    if (node === bar || node instanceof GlassTabItemBase) return false;
    if (!(node instanceof Element)) continue;
    const root = node.getRootNode();
    if (root instanceof ShadowRoot && root.host instanceof GlassTabItemBase) continue;
    if (isControl(node)) return true;
  }
  return false;
}

/** The page scroller as something `observeScrollMinimise` can watch: the viewport sends `scroll` to the document, not to the element. */
function viewportScroller(): Element {
  const root = (): Element => document.scrollingElement ?? document.documentElement;
  return {
    addEventListener: (...args: Parameters<Document['addEventListener']>) => document.addEventListener(...args),
    removeEventListener: (...args: Parameters<Document['removeEventListener']>) => document.removeEventListener(...args),
    get scrollTop() {
      return root().scrollTop;
    },
    get scrollLeft() {
      return root().scrollLeft;
    },
  } as unknown as Element;
}

/** The search tab (S35) as the bar sees it: an item that can expand. It lives in `slot="search"`. */
type SearchTabLike = GlassTabItemBase & { isSearchTab?: boolean; expanded?: boolean; keepTabs?: boolean };

/** True for a search tab: it never takes part in a drag and arrow keys do not select it. */
function isSearchTab(item: GlassTabItemBase): item is SearchTabLike {
  return (item as SearchTabLike).isSearchTab === true;
}

/** The accessory as the bar sees it: the bar tells it when it sits beside the compact bar. */
type AccessoryEl = HTMLElement & { _setInline?: (inline: boolean) => void };

/** Where a drag across the bar is: the items with their boxes, and the lens. */
interface LensDrag {
  readonly items: readonly { item: GlassTabItemBase; left: number; right: number }[];
  readonly lens: HTMLElement;
  /** Physical left of the lens at `x = 0`. */
  readonly origin: number;
  readonly width: number;
  /** Physical left of the pressed item, where the lens starts. */
  readonly start: number;
  readonly min: number;
  readonly max: number;
  target: GlassTabItemBase | null;
}

/**
 * The floating tab bar (C5-07): a glass capsule with the top-level places of an app, as `glass-tab-bar-item` children.
 * The app positions it (usually at the bottom of the screen); it forces no `position`. An optional `glass-tab-accessory`
 * with `slot="accessory"` sits above the bar.
 *
 * Two modes, chosen from the items. By default the bar is an APG Tabs widget: the box of the items in the shadow root has
 * the role `tablist` and `ElementInternals` gives the items the role `tab` with `aria-selected`; the app may set
 * `aria-controls` on an item. When an item has `href`, that box has the role `navigation` (the items render native `<a>`)
 * and the selected item has `aria-current="page"`. The role is on the box of the items and not on the host, so the
 * accessory (a sibling of that box) is not a child of the tablist. Give the bar an accessible name with `aria-label` or
 * `aria-labelledby` on the host; it is forwarded to that box.
 *
 * Selection is single and always one item. `value` is the `value` of the selected item (an item without a value is known
 * by its index as a string); setting it selects that item, and so does `selected` on an item. Without a choice the first
 * enabled item is selected. A change made by the user fires the native `input` (bubbles, composed) and then `change`
 * (bubbles) on the bar, once per change and only if the selection changed; setting `value` or `selected` from code fires
 * nothing. The bar fires no event of its own (D: P6) and is not form-associated.
 *
 * Keyboard (APG Tabs, one Tab stop on the selected tab): Left and Right move focus (swapped in right-to-left text), Home
 * and End go to the first and last item, and focus wraps. With `activation="automatic"` (the default, D: P19) the selection
 * follows focus; with `manual` the arrow keys only move focus and Space or Enter select. Disabled items are skipped. A bar
 * of links has no roving focus: every link is a Tab stop, like any `<nav>`.
 *
 * Drag between tabs (D: P11): press the bar and drag across the items. A glass lens follows the pointer and the item
 * under it shows as selected; releasing selects that item (`input` then `change`). It honours the `gestures` setting;
 * the keyboard alternative is the arrow keys. Reduce Motion keeps the lens under the finger and the settle is a fade (D: Q12).
 * A bar of links has no drag.
 *
 * Minimise on scroll: with `minimise="scroll-down"` or `"scroll-up"` the bar shrinks to a compact capsule that shows only
 * the selected item as an icon, while a scroller moves in that direction (`scroll-down`: the content scrolls down, the
 * bar restores when it scrolls back up or reaches the top; `scroll-up` is the other way round). The scroller is
 * `scrollTarget`, else the element with the id in `scroll-target` (looked up in the root of the bar), else the page. A tap
 * on the compact bar (or Enter or Space on its tab; the arrow keys do nothing while it is compact), or the scroller coming
 * back, restores it, and scrolling on minimises it again. `minimise` going back to `never` restores it. `minimised` can
 * also be set by the app. The accessory
 * moves beside the compact bar. The default is `never` (D: P19: Apple's default on iPhone does not minimise).
 *
 * macOS has no tab bar; the bar keeps its shape with macOS sizes (D: A4). The `platform` setting has no tvOS or visionOS
 * value yet, so there is no tab bar for them yet.
 *
 * @example
 * // <glass-tab-bar aria-label="Sections" value="inbox">
 * //   <glass-tab-bar-item value="inbox" badge="3">Inbox</glass-tab-bar-item>
 * //   <glass-tab-bar-item value="sent">Sent</glass-tab-bar-item>
 * //   <glass-tab-accessory slot="accessory" label="Now playing">Song title</glass-tab-accessory>
 * // </glass-tab-bar>
 *
 * @tagname glass-tab-bar
 *
 * @fires input - The user selected another item (click, tap, key, or the end of a drag). Native event, bubbles and is composed. Fired before `change`, once per change.
 * @fires change - The user selected another item. Native event, bubbles. Fired once per change, only if the selection changed.
 *
 * @slot - The `glass-tab-bar-item` elements.
 * @slot accessory - A `glass-tab-accessory`, shown above the bar (beside it while the bar is minimised).
 * @slot search - A `glass-search-tab` (S35, D: P19 `Tab(role: .search)`): a glass circle at the inline end, apart from the capsule of the other tabs, still a tab of the tablist. The bar shrinks to the compact capsule of the previous tab while it is expanded.
 *
 * @csspart base - The capsule of the bar (the glass, the lens and the items).
 * @csspart surface - The glass surface of the bar.
 * @csspart items - The box that lays the items out.
 * @csspart lens - The glass highlight that follows the pointer while the user drags across the bar.
 * @csspart accessory - The wrapper of the accessory slot.
 * @csspart tabs - The box that holds the capsule and the search circle (only with a search tab; it has the role `tablist`, and `group` while the search tab is expanded).
 * @csspart search - The glass circle of the search tab slot (only with a search tab).
 * @csspart search-surface - The glass surface of the search circle.
 *
 * @cssprop {<length>} [--glass-tab-bar-inline-size=100%] - Width of the bar when it is not minimised (a length or a percentage of the host).
 *
 * @cssstate minimised - The bar is the compact capsule.
 * @cssstate dragging - The user is dragging across the bar (the lens shows).
 * @cssstate links - The bar is a `<nav>` of links.
 * @cssstate has-accessory - The accessory slot has content.
 * @cssstate has-search - A search tab is in the `search` slot.
 * @cssstate search-expanded - The search tab is expanded.
 * @cssstate search-keep - The expanded search tab has `keep-tabs`.
 * @cssstate search-morphing - The bar is changing between the full bar and the expanded search tab.
 * @cssstate animating - The bar is changing between full and compact.
 * @cssstate platform-ios - The resolved platform is iOS.
 * @cssstate platform-macos - The resolved platform is macOS.
 *
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 */
export class GlassTabBar extends GlassElement implements GlassTabOwner {
  static tagName = 'glass-tab-bar';

  /** @internal The elements the template uses. `define(GlassTabBar)` registers them first (G26-e). */
  static dependencies = [GlassSurface];

  static override styles = [tabBarStyles];

  /**
   * `scroll` is the change between the full bar and the compact capsule: the width and the label follow the progress
   * (a movement, so it jumps under Reduce Motion, where the bar fades instead). `drag` is the lens settling on an item
   * after a drag. `state` is the lens fading out and the selection colour changing.
   */
  static motion: MotionMap = {
    scroll: { token: 'spring.smooth', movement: [MINIMISE] },
    drag: { token: 'spring.snappy' },
    state: { token: 'fade' },
  };

  readonly #motion = new MotionController(this);

  /** Roving focus over the items of a bar of tabs. The bar handles the keys itself, because a move also selects. */
  readonly #roving = new RovingFocusController(this, {
    // An expanded search tab is not a tab stop (S35): its field is, and the previous tab beside it is the active item.
    items: () => (this.tabsLinkMode ? [] : this.#items().filter((item) => item !== this.#open)),
    orientation: 'horizontal',
    wrap: true,
    handleKeys: false,
  });

  /** The drag across the bar. Not for a bar of links, a minimised bar or a bar with fewer than two enabled items. */
  readonly #drag = new DragTracker(this, {
    target: () => this.shadowRoot?.querySelector<HTMLElement>('.bar'),
    axis: 'x',
    shouldStart: (event) =>
      !this.tabsLinkMode &&
      !this.minimised &&
      this.#open === null &&
      !fromNestedControl(event, this) &&
      this.#items().filter((item) => !item.disabled && !isSearchTab(item)).length > 1,
    onStart: (state) => this.#onDragStart(state),
    onMove: (state) => this.#onDragMove(state),
    onEnd: (state) => this.#onDragEnd(state),
    onCancel: () => this.#endDrag(null),
  });

  #selected: GlassTabItemBase | null = null;
  #syncing = false;
  #scheduled = false;
  /** A `value` that matched no item yet: it is applied when the item arrives. */
  #pending: string | null = null;
  #wasLinks = false;
  #lens: LensDrag | null = null;
  #stopScroll: (() => void) | undefined;
  /** The value of `minimised` the scroll hook last set (or started from): a different value came from outside, so the hook starts again. */
  #hookMinimised = false;
  /** The accessories the bar last told about the compact state. */
  #accessories = new Set<AccessoryEl>();
  /** The rest value of the minimise progress, for the start of the next animation. */
  #progress = 0;
  #runs = 0;
  #rendered = false;
  /** The search tab that is expanded now, and the tab it returns to. Both stay `null` without a search tab. */
  #open: SearchTabLike | null = null;
  #previous: GlassTabItemBase | null = null;
  #hadSearch = false;

  constructor() {
    super();
    registerTabOwner(this);
    // The name of the bar (aria-label or aria-labelledby on the host) goes to the box that holds the role: `.tabs` when a search tab is there, else the box of the items.
    new GlassLabelController(this, () => this.renderRoot?.querySelector('.tabs, .items'));
    this.addEventListener('keydown', this.#onKeyDown);
    this.addEventListener('click', this.#onClick);
  }

  /** The `value` of the selected item (its index as a string when it has none). Setting it selects that item without an event; a value that matches no item waits for the item. Without a choice the first enabled item is selected. */
  @property()
  accessor value = '';

  /** `automatic` (default): the selection follows focus. `manual`: the arrow keys only move focus, and Space or Enter select. Applies to a bar of tabs. */
  @property({ reflect: true })
  accessor activation: GlassTabBarActivation = 'automatic';

  /** `never` (default), `scroll-down` or `scroll-up`: the bar shrinks to a compact capsule while the scroller moves that way. */
  @property({ reflect: true })
  accessor minimise: GlassTabBarMinimise = 'never';

  /** The element whose scrolling minimises the bar. Property only. Without it: the element named by `scroll-target`, else the page. */
  @property({ attribute: false })
  accessor scrollTarget: Element | null = null;

  /** The id of the scroller, looked up in the root of the bar. Used when `scrollTarget` is not set. Without a match the page scrolls the bar. */
  @property({ attribute: 'scroll-target' })
  accessor scrollTargetId = '';

  /** The bar is the compact capsule. The scroll hook sets it; an app may set it too, for example to minimise on its own signal. */
  @property({ type: Boolean, reflect: true })
  accessor minimised = false;

  /** True when an item has `href`: the bar is a `<nav>` of links. */
  get tabsLinkMode(): boolean {
    return this.#items().some((item) => !!item.href);
  }

  /** @internal Called by an item whose `selected` changed from code: the bar keeps exactly one item selected. */
  tabSelectedChanged(item: GlassTabItemBase): void {
    if (this.#syncing) return;
    if (item.selected) {
      if (item !== this.#selected) this.#apply(item);
    } else if (item === this.#selected) {
      this.#schedule();
    }
  }

  /** @internal Called by an item that connected (or was upgraded). */
  tabConnected(): void {
    this.#schedule();
  }

  /** @internal Called by an item whose `href`, `disabled` or `value` changed. */
  tabChanged(): void {
    this.#schedule();
  }

  /** @internal Called by the search tab (S35) when it expands, collapses, is closed by the user or has finished its morph. */
  tabSearch(item: GlassTabItemBase, action: 'expanded' | 'collapsed' | 'user-collapse' | 'settled' | 'restore' | 'options', hadFocus = false): void {
    const search = item as SearchTabLike;
    if (action === 'settled') {
      this.setCustomState('search-morphing', false);
    } else if (action === 'options') {
      // `keep-tabs` changed while the search tab is expanded: the layout, the roles and the compact tabs follow.
      if (this.#open === search) {
        this.#searchStates();
        this.#pushCompact();
      }
    } else if (action === 'restore') {
      // The expanded search tab (or the bar) was moved in the DOM: its roles and compact tabs are given back.
      if (this.#open && this.#open !== search) return;
      this.#open = search;
      this.#apply(search);
      this.#searchStates();
    } else if (action === 'expanded') {
      // Only one search tab is open; an expanded bar is never minimised, and expanding restores a minimised one first.
      if (this.#open && this.#open !== search) this.#open.expanded = false;
      this.#open = search;
      this.minimised = false;
      this.setCustomState('search-morphing', true);
      // The search tab is the selection while it is expanded. A silent change: the user's own select fired the events.
      this.#apply(search);
      this.#searchStates();
    } else if (action === 'collapsed') {
      if (this.#open === search) this.#open = null;
      this.setCustomState('search-morphing', true);
      // `expanded = false` from code (or the end of a collapse): the previous tab is selected again, without an event.
      // With no usable tab to go back to, the search tab stays the selected one (collapsed), so the bar never has no selection.
      const back = this.#back(search);
      if (this.#selected === search && back) this.#apply(back);
      else this.#pushCompact();
      this.#searchStates();
      if (hadFocus) (this.#selected ?? search).focus();
    } else {
      const back = this.#back(search);
      // A user collapse is a selection of the previous tab: `input` and `change` fire. Without a tab to go back to, it only collapses.
      if (back && back !== this.#selected) this.#commit(back);
      else search.expanded = false;
    }
  }

  /** The tab an expanded search tab returns to: the one that was selected before it, else the first enabled one. */
  #back(search: SearchTabLike): GlassTabItemBase | null {
    const usable = (candidate: GlassTabItemBase | null): candidate is GlassTabItemBase =>
      candidate !== null && candidate !== search && candidate.isConnected && !candidate.disabled && !candidate.hidden && !isSearchTab(candidate);
    if (usable(this.#previous) && this.#items().includes(this.#previous)) return this.#previous;
    return this.#items().find(usable) ?? null;
  }

  /** Shows the search state on the host (the styles of the compact bar and of the keep-tabs layout read it). */
  #searchStates(): void {
    this.setCustomState('search-expanded', this.#open !== null);
    this.setCustomState('search-keep', this.#open?.keepTabs === true);
    // The roles of the box follow (the tab list is dropped while a search tab is expanded) and the search tab is a tab stop again or not.
    this.requestUpdate();
    this.#roving.sync();
  }

  #hasSearchTab(): boolean {
    return this.#items().some(isSearchTab);
  }

  /** The items that belong to this bar, in order. */
  #items(): GlassTabItemBase[] {
    return Array.from(this.children).filter((child): child is GlassTabItemBase => child instanceof GlassTabItemBase);
  }

  /** The key of an item: its `value`, else its index as a string. */
  #key(item: GlassTabItemBase, items: readonly GlassTabItemBase[] = this.#items()): string {
    return item.value ? item.value : String(items.indexOf(item));
  }

  /** Looks at the items once per microtask, however many of them changed. */
  #schedule(): void {
    if (this.#scheduled) return;
    this.#scheduled = true;
    queueMicrotask(() => {
      this.#scheduled = false;
      if (this.isConnected) this.#reconcile();
    });
  }

  /** Keeps the mode, the pending `value` and exactly one selected item in step with the items. Fires no event. */
  #reconcile(): void {
    const items = this.#items();
    const links = items.some((item) => !!item.href);
    if (links !== this.#wasLinks) {
      this.#wasLinks = links;
      this.#syncMode(items);
    }
    // A search tab came or went: the shadow DOM changes between the plain bar and the one with a search circle.
    const hasSearch = items.some((item) => item.slot === 'search');
    if (hasSearch !== this.#hadSearch) {
      this.#hadSearch = hasSearch;
      this.requestUpdate();
    }
    // The expanded search tab left the bar: the bar is whole again.
    if (this.#open && !items.includes(this.#open)) {
      this.#open = null;
      this.style.removeProperty(EXPAND);
      this.setCustomState('search-morphing', false);
      this.#searchStates();
      this.#pushCompact(items);
    }
    let chosen: GlassTabItemBase | undefined;
    if (this.#pending !== null) {
      const hit = items.find((item) => this.#key(item, items) === this.#pending);
      if (hit) {
        chosen = hit;
        this.#pending = null;
      }
    }
    if (!chosen && this.#selected && items.includes(this.#selected) && this.#selected.selected) chosen = this.#selected;
    chosen ??= items.find((item) => item.selected);
    chosen ??= items.find((item) => !item.disabled);
    this.#apply(chosen ?? null, items);
  }

  /** The bar changed between tabs and links: the items render again and the roving tabindex is dropped or applied. */
  #syncMode(items: readonly GlassTabItemBase[]): void {
    for (const item of items) {
      if (this.#wasLinks) item.removeAttribute('tabindex');
      item._ownerChanged();
    }
    this.#roving.sync();
    this.requestUpdate();
  }

  /** Makes `chosen` the only selected item. Fires no event. */
  #apply(chosen: GlassTabItemBase | null, items: readonly GlassTabItemBase[] = this.#items()): void {
    this.#syncing = true;
    for (const item of items) {
      const want = item === chosen;
      if (item.selected !== want) item.selected = want;
    }
    this.#syncing = false;
    // The tab a search tab returns to is the last one selected before it.
    if (chosen && chosen !== this.#selected && this.#selected && !isSearchTab(this.#selected)) this.#previous = this.#selected;
    this.#selected = chosen;
    // Selecting anything but the open search tab closes it (the tab itself tells the bar it collapsed, with whether it had the focus).
    if (this.#open && chosen !== this.#open) {
      const open = this.#open;
      this.#open = null;
      this.setCustomState('search-morphing', true);
      this.#searchStates();
      open.expanded = false;
    }
    const key = chosen ? this.#key(chosen, items) : '';
    if (this.value !== key) this.value = key;
    // The expanded search tab is no tab stop: the roving focus rests on the previous tab beside it.
    const rest = chosen !== null && chosen === this.#open ? this.#back(chosen) : chosen;
    if (rest && !this.tabsLinkMode) this.#roving.setActive(rest);
    else this.#roving.sync();
    this.#pushCompact(items);
  }

  /** The user selects an item: the selection changes, then `input` and `change` fire, once. Nothing happens when it is already selected. */
  #commit(item: GlassTabItemBase): void {
    if (item.disabled) return;
    if (item === this.#selected) {
      // Nothing changed, but a search tab that is selected and collapsed expands when it is pressed.
      item._userSelected();
      return;
    }
    this.#pending = null;
    this.#apply(item);
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    this.dispatchEvent(new Event('change', { bubbles: true }));
    item._userSelected();
  }

  /** The item an event came from, found through the composed path. */
  #itemFromEvent(event: Event): GlassTabItemBase | null {
    const items = this.#items();
    for (const target of event.composedPath()) {
      if (target === this) break;
      if (target instanceof GlassTabItemBase && items.includes(target)) return target;
    }
    return null;
  }

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (this.tabsLinkMode) return;
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || isComposing(event)) return;
    // A key in a control inside an item (a button, a text field) is that control's.
    if (fromNestedControl(event, this)) return;
    const item = this.#roving.itemFromEvent(event) as GlassTabItemBase | null;
    if (!item) return;
    if (this.minimised) {
      // The compact bar shows only the selected tab, so there is nothing to move to: Enter and Space restore it, like a tap (S34-o).
      // The arrow keys and Home and End do nothing until then (they would wrap onto the same tab).
      // With a search tab its circle stays visible (S35-d): the keys reach it, and Enter and Space on it do what a tap does (S35-q).
      const circle = isSearchTab(item);
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        if (circle) this.#commit(item);
        else this.minimised = false;
      } else if (this.#hasSearchTab()) {
        const action = navigationAction(event, 'horizontal', resolveDirection(this));
        if (action === 'previous' || action === 'next' || action === 'first' || action === 'last') {
          event.preventDefault();
          this.#roving.move(action);
        }
      }
      return;
    }
    const action = navigationAction(event, 'horizontal', resolveDirection(this));
    if (action === 'previous' || action === 'next' || action === 'first' || action === 'last') {
      // An expanded search tab (not `keep-tabs`) leaves only the previous tab, a button: there is no tab list to move in.
      if (this.#open && this.#open.keepTabs !== true) return;
      event.preventDefault();
      const target = this.#roving.move(action) as GlassTabItemBase | null;
      // The arrow keys only move focus onto a search tab: it is selected and expanded by Enter, Space or a click (S35-e).
      if (target && this.activation !== 'manual' && !isSearchTab(target)) this.#commit(target);
    } else if (event.key === ' ' || event.key === 'Enter') {
      // The tab is a host, not a native button: Space and Enter select it, and a link is not followed (it is no link here).
      event.preventDefault();
      this.#commit(item);
    }
  };

  readonly #onClick = (event: MouseEvent): void => {
    if (event.defaultPrevented) return;
    // A click on a control inside an item (or in the accessory) is that control's, not a tap on the item or on the compact bar.
    if (fromNestedControl(event, this)) return;
    const bar = this.shadowRoot?.querySelector('.bar');
    if (this.minimised && bar && event.composedPath().includes(bar)) {
      // A tap on the compact bar only restores it: the item under the finger is not selected, and a link is not followed.
      event.preventDefault();
      this.minimised = false;
      return;
    }
    const item = this.#itemFromEvent(event);
    if (!item) return;
    if (item.disabled) {
      event.preventDefault();
      return;
    }
    // A click that opens a link elsewhere (a modifier or the middle button) does not select.
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    this.#commit(item);
  };

  // --- drag across the bar ---

  #onDragStart(state: DragState): void {
    const bar = this.shadowRoot?.querySelector<HTMLElement>('.bar');
    const lens = this.shadowRoot?.querySelector<HTMLElement>('.lens');
    if (!bar || !lens) return;
    const boxes = this.#items()
      .filter((item) => !item.disabled && !isSearchTab(item))
      .map((item) => {
        const rect = item.getBoundingClientRect();
        return { item, left: rect.left, right: rect.right };
      });
    const pointer = state.event.clientX - state.dx;
    const pressed = boxes.find((box) => pointer >= box.left && pointer <= box.right) ?? boxes[0];
    if (!pressed || boxes.length < 2) return;
    const width = pressed.right - pressed.left;
    // glass-allow-value: the width is measured from the item the pointer pressed; there is no token for a measured box
    lens.style.inlineSize = `${width}px`;
    this.#motion.track({ x: 0 }, { target: lens });
    this.#lens = {
      items: boxes,
      lens,
      origin: lens.getBoundingClientRect().left,
      width,
      start: pressed.left,
      min: Math.min(...boxes.map((box) => box.left)),
      max: Math.max(...boxes.map((box) => box.right)),
      target: pressed.item,
    };
    this.setCustomState('dragging', true);
  }

  #onDragMove(state: DragState): void {
    const drag = this.#lens;
    if (!drag) return;
    const left = Math.min(Math.max(drag.start + state.dx, drag.min), drag.max - drag.width);
    this.#motion.track({ x: left - drag.origin }, { target: drag.lens });
    const centre = left + drag.width / 2;
    // The item under the lens: the one whose box holds its centre, else the nearest one.
    let hit = drag.items.find((box) => centre >= box.left && centre <= box.right);
    if (!hit) {
      const distance = (box: { left: number; right: number }): number => Math.abs(centre - (box.left + box.right) / 2);
      hit = drag.items.reduce((best, box) => (distance(box) < distance(best) ? box : best));
    }
    const target = hit.item;
    if (target === drag.target) return;
    drag.target?._setTargeted(false);
    target?._setTargeted(true);
    drag.target = target;
  }

  #onDragEnd(state: DragState): void {
    this.#onDragMove(state);
    this.#endDrag(this.#lens?.target ?? null);
  }

  /** Ends a drag: selects the item under the lens (when there is one) and lets the lens settle on it and fade out. */
  #endDrag(target: GlassTabItemBase | null): void {
    const drag = this.#lens;
    this.#lens = null;
    if (!drag) return;
    for (const box of drag.items) box.item._setTargeted(false);
    if (target) this.#commit(target);
    const box = target ? drag.items.find((candidate) => candidate.item === target) : undefined;
    const done = (): void => this.setCustomState('dragging', false);
    if (!box) return done();
    // The lens settles on the item (a spring), then fades out while the item's own capsule fades in. Reduce Motion: it jumps and fades.
    const x = box.left + (box.right - box.left - drag.width) / 2 - drag.origin;
    if (this.#motion.modeFor('drag') === 'full') void this.#motion.release({ x }, undefined, { target: drag.lens }).then(done);
    else {
      this.#motion.track({ x }, { target: drag.lens });
      done();
    }
  }

  // --- minimise on scroll ---

  /**
   * Where the scroll comes from: `scrollTarget`, the element with the id in `scroll-target`, else the page. An id with no
   * match yet while the document is still being parsed (the target comes after the bar) is looked up again when the parsing
   * is done: the page is used until then and nothing is warned. After that a missing id is a mistake (S34-d).
   */
  #resolveScroller(cleanups: (() => void)[]): Element {
    if (this.scrollTarget) return this.scrollTarget;
    if (this.scrollTargetId) {
      const root = this.getRootNode() as Document | ShadowRoot;
      const found = root.getElementById?.(this.scrollTargetId);
      if (found) {
        // A framework may replace the scroller under the same id: the bar would listen to the detached element and stop
        // minimising. One MutationObserver on the root (child list only) does a single `isConnected` check per batch of
        // changes, and looks the id up again only when the element is gone. The cost is one boolean per DOM change.
        const watch = new MutationObserver(() => {
          if (!found.isConnected) this.#observeScroll();
        });
        watch.observe(root, { childList: true, subtree: true });
        cleanups.push(() => watch.disconnect());
        return found;
      }
      if (document.readyState === 'loading') {
        const again = (): void => this.#observeScroll();
        document.addEventListener('DOMContentLoaded', again, { once: true });
        cleanups.push(() => document.removeEventListener('DOMContentLoaded', again));
      } else {
        devWarn(`<glass-tab-bar> found no element with the id "${this.scrollTargetId}" for scroll-target. The page is used.`);
      }
    }
    return viewportScroller();
  }

  /** Starts (or stops) listening to the scroller. Called again when the mode or the source changes, when the app sets `minimised`, and on disconnect. */
  #observeScroll(): void {
    this.#stopScroll?.();
    this.#stopScroll = undefined;
    // A removed attribute sets `minimise` to `null` (or any unknown value): it works as `never`.
    if (!this.isConnected || (this.minimise !== 'scroll-down' && this.minimise !== 'scroll-up')) return;
    const cleanups: (() => void)[] = [];
    const scroller = this.#resolveScroller(cleanups);
    const down = this.minimise === 'scroll-down';
    this.#hookMinimised = this.minimised;
    // The hook reports "scrolled forward" (down) and only on a change. `scroll-up` minimises on the way back, and never at
    // the top. It starts in the state in which the next scroll the other way flips the bar: a restart while the bar is
    // minimised (a tap restored it, or the app set `minimised`) must not leave it unable to minimise or restore again.
    const stopHook = observeScrollMinimise(
      scroller,
      (forward) => {
        // An expanded search tab keeps the bar as it is: the scroll does not minimise it (S35-c).
        if (this.#open) return;
        this.#hookMinimised = down ? forward : !forward && scroller.scrollTop > 0;
        this.minimised = this.#hookMinimised;
      },
      { initial: down ? this.minimised : !this.minimised },
    );
    const atTop = (): void => {
      if (!down && scroller.scrollTop <= 0 && this.minimised) this.minimised = false;
    };
    scroller.addEventListener('scroll', atTop, { passive: true });
    cleanups.push(stopHook, () => scroller.removeEventListener('scroll', atTop));
    this.#stopScroll = () => {
      for (const stop of cleanups) stop();
    };
  }

  /** Tells the items and the accessory whether the bar is minimised. */
  #pushCompact(items: readonly GlassTabItemBase[] = this.#items()): void {
    // An expanded search tab (not `keep-tabs`) shrinks the bar to the compact capsule of the previous tab, like the minimised bar.
    const open = this.#open;
    const shrunk = open !== null && open.keepTabs !== true;
    const recalled = shrunk ? this.#back(open) : null;
    for (const item of items) {
      // The search tab is never compact: the minimised bar keeps its circle beside the compact capsule (it is not the "selected only" one).
      item._setCompact(!isSearchTab(item) && (this.minimised || shrunk));
      item._setRecall(item === recalled);
      // While a search tab is expanded the bar is no tab list (S35, accessibility): the compact previous tab is a button, the
      // expanded search tab only holds the field and is not a tab, so no control sits inside a tab. Back to tabs on collapse.
      item._setRole(item === open ? 'none' : shrunk ? 'button' : 'tab');
      // The expanded search tab is not a tab stop: Tab goes from the previous tab (or the tabs) to the field inside it.
      if (item === open) item.tabIndex = -1;
    }
    const current = new Set(this.querySelectorAll<AccessoryEl>(':scope > [slot="accessory"]'));
    // An accessory that left the slot (its `slot` removed or changed) is no longer beside the compact bar.
    for (const gone of this.#accessories) if (!current.has(gone)) gone._setInline?.(false);
    this.#accessories = current;
    for (const accessory of current) accessory._setInline?.(this.minimised);
    // The roving controller syncs in `hostUpdated`, which runs before `updated()` pushes this state. Without a sync here the
    // active tab (in manual mode it may not be the selected one) stays `tabindex=0` while it is hidden: focus is lost and
    // Tab skips the bar. The sync moves the active tab (and the focus it had) onto a tab that is still shown.
    this.#roving.sync();
  }

  /** Moves the progress to the new state with the `scroll` animation (or at once when it is not shown yet). */
  #animateMinimise(animate: boolean): void {
    const target = this.minimised ? 1 : 0;
    const bar = this.shadowRoot?.querySelector<HTMLElement>('.bar');
    if (!animate || !bar) {
      this.#progress = target;
      this.style.setProperty(MINIMISE, String(target));
      return;
    }
    const from = this.#motion.current(MINIMISE) ?? this.#progress;
    this.#progress = target;
    const run = ++this.#runs;
    this.setCustomState('animating', true);
    const moved = this.#motion.run('scroll', { [MINIMISE]: target }, { from: { [MINIMISE]: from } });
    // Reduce Motion: the width jumps (movement), so the bar fades in its new shape instead.
    const faded =
      this.#motion.modeFor('scroll') === 'reduced' ? this.#motion.run('scroll', { opacity: 1 }, { target: bar, from: { opacity: FADE_FROM } }) : Promise.resolve(true);
    void Promise.all([moved, faded]).then(() => {
      if (run === this.#runs) this.setCustomState('animating', false);
    });
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#schedule();
    this.#observeScroll();
    // A search tab defined before this bar was drawn as a standalone tab: it looks for its owner again.
    for (const item of this.#items()) if (isSearchTab(item)) item._ownerChanged();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#stopScroll?.();
    this.#stopScroll = undefined;
    // Removed in the middle of a drag or of an animation: nothing is left selected-looking or animating. The motion
    // controller and the drag tracker stop their own work on disconnect.
    for (const box of this.#lens?.items ?? []) box.item._setTargeted(false);
    this.#lens = null;
    this.setCustomState('dragging', false);
    this.setCustomState('animating', false);
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    // A removed attribute sets the property to `null`: that is the default, not a mistake.
    if (changed.has('activation') && this.activation != null && !ACTIVATIONS.includes(this.activation)) {
      devWarn(`Invalid activation "${this.activation}" on <glass-tab-bar>. It works as "automatic".`);
    }
    if (changed.has('minimise') && this.minimise != null && !MINIMISES.includes(this.minimise)) {
      devWarn(`Invalid minimise "${this.minimise}" on <glass-tab-bar>. It works as "never".`);
    }
    // The scroll mode went off (`never`, a removed attribute, an unknown value): the bar the scroll made compact is restored.
    // Only when it was on before: an app that sets `minimised` itself with `never` keeps it.
    if (changed.has('minimise') && MINIMISE_SCROLL.includes(changed.get('minimise') as GlassTabBarMinimise) && !MINIMISE_SCROLL.includes(this.minimise)) {
      this.minimised = false;
    }
    // A `value` set by the app (not the one the bar wrote): select that item, now or when it arrives.
    const valueSet = changed.has('value') && this.value !== (this.#selected ? this.#key(this.#selected) : '');
    if (valueSet) this.#pending = this.value ? this.value : null;
    // The first update also looks at the items. Done here and not in `firstUpdated`: a property set after an update
    // completed would schedule one more update (and Lit warns about it in development).
    if (valueSet || !this.hasUpdated) this.#reconcile();
    // An expanded search tab keeps the bar whole: a `minimised` set from code is not kept while it is expanded.
    if (this.#open && this.minimised) this.minimised = false;
    const links = this.tabsLinkMode;
    this.setCustomState('links', links);
    this.setCustomState('minimised', this.minimised);
    this.setCustomState('has-search', this.#items().some((item) => item.slot === 'search'));
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // The first render only tells the bar where it is: nothing animates.
    const first = !this.#rendered;
    this.#rendered = true;
    if (first || changed.has('minimised')) {
      this.#pushCompact();
      if (first ? this.minimised : true) this.#animateMinimise(!first);
    }
    if (changed.has('minimise') || changed.has('scrollTarget') || changed.has('scrollTargetId')) this.#observeScroll();
    // A tap, a key or the app changed `minimised`: the hook starts again from there, so the next scroll the other way flips it.
    else if (changed.has('minimised') && this.minimised !== this.#hookMinimised) this.#observeScroll();
    // The items and the accessory without their own `platform` follow the bar: they draw again when it changes.
    if (!first && changed.has('platform')) {
      for (const item of this.#items()) item._ownerChanged();
      for (const accessory of this.querySelectorAll(':scope > [slot="accessory"]')) (accessory as Partial<HTMLElement> & { requestUpdate?: () => void }).requestUpdate?.();
    }
  }

  protected override render(): TemplateResult {
    // No white space between the tags: the items are flex children and a text node would be one more thing to lay out.
    // The role sits on the box of the items, not on the host: the accessory is a sibling of that box, so it is not a child of the tablist.
    const links = this.tabsLinkMode;
    if (this.#items().some((item) => item.slot === 'search')) {
      // A search tab (S35): the tablist wraps the capsule of the tabs and the glass circle of the search tab, which sit apart.
      // While it is expanded the box is no tablist, so no field sits inside a tab list: a named group when the previous tab is the
      // only tab left (a button then), and with `keep-tabs` the tab list shrinks to the box of the items, the search is beside it.
      const open = this.#open !== null && !links;
      const keep = open && this.#open?.keepTabs === true;
      const tabsRole = links ? 'navigation' : open ? 'group' : 'tablist';
      const itemsRole = keep ? 'tablist' : undefined;
      return html`<div class="tabs" part="tabs" role=${tabsRole} aria-orientation=${ifDefined(tabsRole === 'tablist' ? 'horizontal' : undefined)}><div class="bar" part="base"><glass-surface class="surface" part="surface" radius="capsule"></glass-surface><div class="items" part="items" role=${ifDefined(itemsRole)} aria-orientation=${ifDefined(keep ? 'horizontal' : undefined)}><span class="lens" part="lens" aria-hidden="true"></span><slot @slotchange=${this.#onItemsSlot}></slot></div></div><div class="search" part="search"><glass-surface class="search-surface" part="search-surface" radius="capsule"></glass-surface><slot name="search" @slotchange=${this.#onItemsSlot}></slot></div></div><div class="accessory" part="accessory"><slot name="accessory" @slotchange=${this.#onAccessorySlot}></slot></div>`;
    }
    return html`<div class="bar" part="base"><glass-surface class="surface" part="surface" radius="capsule"></glass-surface><div class="items" part="items" role=${links ? 'navigation' : 'tablist'} aria-orientation=${ifDefined(links ? undefined : 'horizontal')}><span class="lens" part="lens" aria-hidden="true"></span><slot @slotchange=${this.#onItemsSlot}></slot></div></div><div class="accessory" part="accessory"><slot name="accessory" @slotchange=${this.#onAccessorySlot}></slot></div>`;
  }

  readonly #onItemsSlot = (): void => {
    this.#schedule();
  };

  readonly #onAccessorySlot = (event: Event): void => {
    const has = (event.target as HTMLSlotElement).assignedElements().length > 0;
    this.setCustomState('has-accessory', has);
    this.#pushCompact();
  };
}
