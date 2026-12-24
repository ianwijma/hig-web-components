/**
 * Base class of the toolbar family (B5, S32): `glass-toolbar`, `glass-bottom-toolbar` and `glass-window-toolbar`. The
 * navigation bar (S33) and the later bars build on it. It is abstract and never registered (conventions: bases).
 *
 * The bar is a `glass-effect-group` (S01) that draws no glass of its own: iOS 26 and macOS 26 bars are transparent, and
 * the items and groups on them are glass capsules over the content (D: P19). Glass buttons placed in the bar merge and
 * morph through the effect group; a `glass-toolbar-group` merges its own items into one capsule.
 *
 * Zones (HIG): `leading` (back, close, sidebar toggle), the default slot (the centre: common actions, the only items that
 * overflow), `trailing` (always visible: the primary action, search, More) and the `title` slot (short text).
 *
 * Role `toolbar` on the host through `ElementInternals`, `aria-orientation="horizontal"`. The accessible name is
 * `aria-label` or `aria-labelledby` on the host. A toolbar has no required children, so the role can sit on the host.
 *
 * Keyboard (APG Toolbar): one Tab stop for the whole bar (roving tabindex). Left and Right move focus (swapped in
 * right-to-left text), Home and End go to the first and last item, and focus wraps, as in the tab bar (S34). Disabled items
 * are skipped. The order is leading, centre, the overflow button, trailing. The items of a `glass-button-group`
 * (`glass-toolbar-group`) are in the same order, and an item that is overflowed is out of it. A key pressed in a text field
 * (or any editable element) of the bar is the field's: the caret keeps the arrow keys, Home and End.
 *
 * Overflow (HIG: the library emulates what iPadOS and macOS do): when the items of the default slot do not fit, the bar
 * hides them from the inline end, a group as a whole, and shows an overflow button after the last visible item. The button
 * opens a `glass-menu` with one `glass-menu-item` for every hidden item (a hidden group is one `glass-menu-section`).
 * Choosing an entry calls the native `click()` of the original item. Only button-like items (buttons, links, toggles, and groups
 * of them) overflow: a text field, slider, stepper or segmented control cannot be operated from a menu entry, so it stays in the
 * bar as if it had `overflow="never"` (S32-y). An item with `overflow="never"` is never hidden either. A toggle button's entry is a
 * checked menu item that follows its state. The leading and trailing zones never overflow. A native range or radio input keeps its
 * arrow keys (a range also Home and End).
 *
 * Scroll: the bar sets `:state(scrolled-under)` while content is scrolled under it (the top bar: content hidden above the
 * scroller's visible area, the bottom bar: content hidden below it) and a motion channel `--glass-toolbar-scroll-edge`
 * (0 to 1, animated with the `scroll` key) that a style can read. The edge effect itself is drawn by `glass-scroll-view` (S04).
 * The scroller is `scrollTarget`, else the element with the id in `scroll-target` (looked up in the root of the bar), else the page.
 *
 * Native events only (D: P6). The bar fires no event of its own and is not form-associated.
 *
 * @csspart base - The box that lays the zones out.
 * @csspart leading - The wrapper of the `leading` slot.
 * @csspart title - The wrapper of the `title` slot.
 * @csspart items - The wrapper of the default slot and the overflow button.
 * @csspart trailing - The wrapper of the `trailing` slot.
 * @csspart overflow - The overflow button.
 * @csspart menu - The overflow menu.
 *
 * @slot - The centre items. They overflow when they do not fit.
 * @slot leading - Items at the inline start. They never overflow.
 * @slot trailing - Items at the inline end. They never overflow.
 * @slot title - A short title.
 *
 * @cssstate overflowing - At least one item is hidden in the overflow menu.
 * @cssstate scrolled-under - Content is scrolled under the bar.
 * @cssstate has-title - The `title` slot has content.
 * @cssstate has-centre - The default slot has a visible item. On iOS the title is not shown then (P19: the principal items replace it).
 *
 * @cssprop {<number>} [--glass-toolbar-scroll-edge=0] - 0 to 1: how much content is scrolled under the bar. Animated with the `scroll` motion.
 */
import { css, html, nothing, unsafeCSS, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassButton } from '../components/button/button';
import { GlassButtonGroup } from '../components/button-group/button-group';
import { GlassEffectGroup } from '../components/effect-group/effect-group';
import { effectGroupStyles } from '../components/effect-group/effect-group.styles';
import { GlassMenu } from '../components/menu/menu';
import { GlassMenuItem } from '../components/menu-item/menu-item';
import { GlassMenuSection } from '../components/menu-section/menu-section';
import { GlassSurface } from '../components/surface/surface';
import { GlassTablerIcon } from '../components/tabler-icon/tabler-icon';
import { devWarn } from '../config/dev';
import type { GlassElementClass } from '../define';
import { observeScrollEdges, scrollEdges, type ScrollEdges } from '../gestures/scroll-hooks';
import { tablerChevronsRight, tablerDots } from '../icons/tabler';
import type { TablerIconData } from '../icons/types';
import { isComposing, navigationAction } from '../interaction/key-map';
import { RovingFocusController } from '../interaction/roving-focus';
import { resolveDirection } from '../locale/resolve';
import { MotionController } from '../motion/motion-controller';
import type { MotionMap } from '../motion/motion-map';

/** The attribute the bar sets on an item it hid (the item is `display: none` through it). */
const OVERFLOWED = 'data-glass-overflowed';

/** The motion channel of the scroll edge: 0 nothing is under the bar, 1 content is scrolled under it. */
const SCROLL_EDGE = '--glass-toolbar-scroll-edge';

/** Tags of glass elements that are never an item of the bar: they do not take focus. */
const NOT_ITEMS: readonly string[] = [
  'glass-separator', 'glass-spinner', 'glass-text', 'glass-kbd', 'glass-badge', 'glass-tabler-icon', 'glass-svg-icon', 'glass-image',
  'glass-avatar', 'glass-effect-group', 'glass-box', 'glass-card', 'glass-inline-tip', 'glass-menu', 'glass-popover', 'glass-tooltip',
];

/** Native elements a user can operate. */
const NATIVE_ITEMS = 'a[href], button, input, select, textarea, summary, [contenteditable]:not([contenteditable="false"])';

/** Roles of an element that is an item of the bar. */
const ITEM_ROLES: readonly string[] = ['button', 'link', 'checkbox', 'switch', 'radio', 'menuitem', 'textbox', 'searchbox', 'combobox', 'slider', 'spinbutton'];

/** The kinds of `<input>` that are no text field: a key in them is not a caret key. */
const NON_TEXT_INPUTS: readonly string[] = ['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color', 'file', 'image'];

/** The `showPopover()` call with its `source` option. The TypeScript DOM lib does not have it yet. */
interface OpenCalls {
  showPopover(options?: { source?: HTMLElement }): void;
}

/** True when the element is an item of the bar: something a user can focus and operate. */
function isItem(element: Element): element is HTMLElement {
  if (!(element instanceof HTMLElement) || element.hidden) return false;
  if (element.matches(NATIVE_ITEMS)) return true;
  const role = element.getAttribute('role');
  if (role !== null) return ITEM_ROLES.includes(role.trim().split(/\s+/)[0] ?? '');
  return element.localName.startsWith('glass-') && !NOT_ITEMS.includes(element.localName);
}

/** True when a key pressed in the node belongs to a caret: a text field, a text area, a select or editable text. */
function isEditable(node: EventTarget | undefined): boolean {
  if (node instanceof HTMLInputElement) return !NON_TEXT_INPUTS.includes(node.type);
  if (node instanceof HTMLTextAreaElement || node instanceof HTMLSelectElement) return true;
  return node instanceof HTMLElement && node.isContentEditable;
}

/** True when a native range or radio input is the origin of an arrow key (a range also keeps Home and End): the input moves its value, the bar does not move focus. */
function keepsOwnKey(node: EventTarget | undefined, key: string): boolean {
  if (!(node instanceof HTMLInputElement)) return false;
  const arrow = key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown';
  if (node.type === 'radio') return arrow;
  return node.type === 'range' && (arrow || key === 'Home' || key === 'End');
}

/** Roles whose item a click on the menu entry can operate (a button-like item). */
const CLICKABLE_ROLES: readonly string[] = ['button', 'link', 'menuitem', 'checkbox', 'switch'];

/**
 * True when the item can move into the overflow menu (S32-y): a button-like item, whose entry calls `click()`. A text field, a slider,
 * a stepper or a segmented control cannot be operated from a menu entry, so they stay in the bar (as `overflow="never"`). A group
 * can overflow when every item in it can. An explicit `overflow="never"` always keeps the item.
 */
function canOverflow(item: HTMLElement): boolean {
  if (item.getAttribute('overflow') === 'never') return false;
  if (item instanceof GlassButtonGroup) return groupItems(item).every(canOverflow);
  if (item instanceof GlassButton || item.matches('glass-button, glass-icon-button, glass-toggle-button, button, a[href], summary')) return true;
  const role = item.getAttribute('role')?.trim().split(/\s+/)[0];
  return role !== undefined && CLICKABLE_ROLES.includes(role);
}

/** The on or off state of a toggle item (`pressed` of a toggle button, or `aria-pressed` / `aria-checked`), `undefined` when it is no toggle. */
function toggleState(item: HTMLElement): boolean | undefined {
  const own = (item as { pressed?: unknown }).pressed;
  if (typeof own === 'boolean') return own;
  const attribute = item.getAttribute('aria-pressed') ?? item.getAttribute('aria-checked');
  return attribute === 'true' ? true : attribute === 'false' ? false : undefined;
}

/** True when the item is disabled. */
function isDisabled(element: HTMLElement): boolean {
  return element.hasAttribute('disabled') || (element as { disabled?: boolean }).disabled === true || element.getAttribute('aria-disabled') === 'true';
}

/** The accessible name of an item, as the overflow menu shows it. Empty when it has none. */
function nameOf(element: HTMLElement): string {
  const attribute = element.getAttribute('aria-label')?.trim();
  if (attribute) return attribute;
  const label = (element as { label?: unknown }).label;
  if (typeof label === 'string' && label.trim()) return label.trim();
  const text = element.textContent?.trim();
  if (text) return text.replace(/\s+/g, ' ');
  // A slotted icon with its own name names the item (`<glass-tabler-icon label="Add">`), as for the icon button.
  for (const child of element.children) {
    const own = child.getAttribute('label')?.trim() || child.getAttribute('aria-label')?.trim();
    if (own) return own;
  }
  return element.getAttribute('title')?.trim() ?? '';
}

/** The Tabler icon data of an item (the `icon` property of an icon button, or a slotted `glass-tabler-icon`), if it has one. */
function iconOf(element: HTMLElement): TablerIconData | undefined {
  const own = (element as { icon?: unknown }).icon;
  if (own && typeof own === 'object') return own as TablerIconData;
  const child = element.querySelector<HTMLElement & { icon?: TablerIconData }>('glass-tabler-icon');
  return child?.icon ?? undefined;
}

/** The page scroller: the viewport sends `scroll` to the document, not to the element. */
function pageScroller(): Element {
  return document.scrollingElement ?? document.documentElement;
}

/**
 * Styles of the toolbar base: the styles of the effect group, then the zones. The bar is a grid whose centre cell holds
 * both the centred title (iOS) and the items; on macOS the title has its own column after the leading zone. Only logical
 * properties are used, so the bar mirrors in right-to-left text. A subclass adds the sizes of its bar.
 */
export const toolbarBaseStyles = css`
  ${effectGroupStyles}
  :host {
    box-sizing: border-box;
    inline-size: var(--_glass-toolbar-inline-size, 100%);
    max-inline-size: 100%;
    /* Separate items stay separate shapes: the merge distance is below the gap between items (a toolbar group merges its own). */
    --glass-space-effect-group: var(--glass-space-toolbar-effect-group);
    /* The safe-area insets are physical (left, right): in right-to-left text they swap. */
    --_glass-toolbar-safe-start: var(--glass-space-safe-area-left);
    --_glass-toolbar-safe-end: var(--glass-space-safe-area-right);
  }
  :host(:dir(rtl)) {
    --_glass-toolbar-safe-start: var(--glass-space-safe-area-right);
    --_glass-toolbar-safe-end: var(--glass-space-safe-area-left);
  }
  .base {
    position: relative;
    display: grid;
    box-sizing: border-box;
    align-items: center;
    column-gap: var(--glass-space-bar-gap);
    grid-template-columns: auto minmax(0, 1fr) auto;
    grid-template-areas: 'leading centre trailing';
    padding-block-start: var(--_glass-toolbar-padding-block-start, 0);
    padding-block-end: var(--_glass-toolbar-padding-block-end, var(--glass-space-toolbar-block-end));
    padding-inline-start: max(var(--_glass-toolbar-padding-inline, var(--glass-space-bar-inline)), var(--_glass-toolbar-safe-start));
    padding-inline-end: max(var(--_glass-toolbar-padding-inline, var(--glass-space-bar-inline)), var(--_glass-toolbar-safe-end));
    min-block-size: var(--_glass-toolbar-min-block-size);
  }
  :host(:state(size-class-horizontal-regular)) .base {
    --_glass-toolbar-padding-inline: var(--glass-space-toolbar-inline-regular);
  }
  /* macOS: the title is left, after the leading zone. (:where keeps the specificity low, so a bar can lay itself out differently.) */
  :host(:where(:state(platform-macos):state(has-title))) .base {
    grid-template-columns: auto auto minmax(0, 1fr) auto;
    grid-template-areas: 'leading title centre trailing';
  }
  .leading,
  .trailing,
  .items {
    display: flex;
    align-items: center;
    gap: var(--glass-space-bar-gap);
    min-inline-size: 0;
  }
  .leading {
    grid-area: leading;
    justify-content: flex-start;
  }
  .trailing {
    grid-area: trailing;
    justify-content: flex-end;
  }
  .items {
    grid-area: centre;
    justify-content: center;
  }
  /* iOS: the title is centred in the cell it shares with the items (a bar with both is rare on iPhone); it never takes a tap. */
  .title {
    grid-area: centre;
    min-inline-size: 0;
    overflow: hidden;
    text-align: center;
    text-overflow: ellipsis;
    white-space: nowrap;
    pointer-events: none;
    color: var(--glass-color-label);
    font-size: var(--glass-font-headline-size);
    line-height: var(--glass-font-headline-line-height);
    font-weight: var(--glass-font-headline-weight);
    letter-spacing: var(--glass-font-headline-tracking);
  }
  :host(:where(:state(platform-macos))) .title {
    grid-area: title;
    text-align: start;
  }
  :host(:not(:state(has-title))) .title {
    display: none;
  }
  slot {
    display: contents;
  }
  ::slotted(*) {
    flex: none;
  }
  /* An overflowed item is hidden with !important: the important rule of the inner tree beats the page's own display. */
  ::slotted([${unsafeCSS(OVERFLOWED)}]) {
    display: none !important;
  }
  .overflow {
    flex: none;
  }
  .overflow[hidden] {
    display: none;
  }
`;

/** The items a button group (or a `glass-toolbar-group`) holds. */
function groupItems(group: HTMLElement): HTMLElement[] {
  return Array.from(group.children).filter(isItem);
}

/**
 * The toolbar base class. See the file comment for the behaviour shared by every bar. A subclass sets `static tagName` and
 * `static styles` (starting from {@link toolbarBaseStyles}), and may override {@link GlassToolbarBase.scrollEdge}.
 */
export abstract class GlassToolbarBase extends GlassEffectGroup {
  /** @internal The elements the template uses. `define()` registers them first (G26-e). */
  static override dependencies: readonly GlassElementClass[] = [GlassSurface, GlassButton, GlassTablerIcon, GlassMenu, GlassMenuItem, GlassMenuSection];

  static override styles = toolbarBaseStyles;

  /**
   * `morph` is the effect group's (items that appear, leave or merge). `scroll` is the fade of the scroll edge channel
   * (`--glass-toolbar-scroll-edge`). Items that appear or leave a bar fade and grow through the effect group's `morph`
   * (S01-d), so the bar needs no `enter` or `exit` of its own.
   */
  static override motion: MotionMap = {
    ...GlassEffectGroup.motion,
    scroll: { token: 'fade' },
  };

  /** Private (`#`): a public `motion` field would shadow the `motion` setting for frameworks that set properties. */
  readonly #motion = new MotionController(this);

  /** Roving focus over the items of the bar. The bar handles the keys itself, so that a key in a text field is left alone. */
  readonly #roving = new RovingFocusController(this, {
    items: () => this.#rovingItems(),
    orientation: 'horizontal',
    wrap: true,
    handleKeys: false,
    isDisabled,
    onSync: () => this.#releaseOldItems(),
  });

  #known = new Set<HTMLElement>();
  /** The natural inline size of each centre item, measured while it was shown. */
  readonly #widths = new Map<HTMLElement, number>();
  #overflowWidth = 0;
  #widthsStale = true;
  #layoutQueued = false;
  #hidden: HTMLElement[] = [];
  /** Ends the `change` listeners of the toggle items of the current menu. */
  #menuAbort: AbortController | undefined;
  #resizes: ResizeObserver | undefined;
  #itemResizes: ResizeObserver | undefined;
  readonly #watched = new Set<HTMLElement>();
  #mutations: MutationObserver | undefined;
  #stopScroll: (() => void) | undefined;
  #scrolled = false;
  #scrollKnown = false;

  constructor() {
    super();
    this.addEventListener('keydown', this.#onKeyDown);
  }

  /**
   * The accessible name of the overflow button. English default "More" (a recommended default: the app translates it, S32-d).
   */
  @property({ attribute: 'overflow-label' })
  accessor overflowLabel = 'More';

  /** The element whose scrolling is behind the bar. Property only. Without it: the element named by `scroll-target`, else the page. */
  @property({ attribute: false })
  accessor scrollTarget: Element | null = null;

  /** The id of the scroller, looked up in the root of the bar. Used when `scrollTarget` is not set. Without a match the page scrolls under the bar. */
  @property({ attribute: 'scroll-target' })
  accessor scrollTargetId = '';

  /** The items are centred, which puts them on half pixels: the shapes of the bar sit on whole device pixels. */
  protected override get snapShapes(): boolean {
    return true;
  }

  /** A filled item (`glass-prominent`, a Send) stays its own shape beside plain ones: the look is part of the merge key (S32-w). */
  protected override get mergeByLook(): boolean {
    return true;
  }

  /** The edge of the scroller that content hides behind: `top` for a top bar, `bottom` for a bottom bar. */
  protected get scrollEdge(): 'top' | 'bottom' {
    return 'top';
  }

  /** Items the bar draws itself at the inline start, before the `leading` slot (the back button of the navigation bar). They are part of the roving focus. */
  protected get ownLeadingItems(): readonly HTMLElement[] {
    return [];
  }

  /** Call it when {@link ownLeadingItems} changed: the first item is the Tab stop again, unless the focus is in the bar. */
  protected ownItemsChanged(): void {
    void this.#settleFirstStop();
  }

  /** The scroller when neither `scrollTarget` nor `scroll-target` names one. `null` is the page. */
  protected defaultScroller(): Element | null {
    return null;
  }

  /** Called when the bar starts listening to a scroller (`null`: the page). */
  protected scrollerChanged(_scroller: Element | null): void {}

  // --- items and focus ---

  /** The children of the host in a zone: `leading`, `trailing`, or the centre (no `slot` attribute). */
  #zone(name: 'leading' | 'trailing' | 'centre'): HTMLElement[] {
    const slot = name === 'centre' ? '' : name;
    return Array.from(this.children).filter((child): child is HTMLElement => child instanceof HTMLElement && (child.getAttribute('slot') ?? '') === slot);
  }

  /** The overflow button, or `null` before the first render. */
  #overflowButton(): HTMLElement | null {
    return this.renderRoot?.querySelector<HTMLElement>('.overflow') ?? null;
  }

  /** The items that take part in the roving focus, in order: leading, centre, the overflow button, trailing. A group stands for its items. */
  #rovingItems(): HTMLElement[] {
    const out: HTMLElement[] = [];
    const add = (element: HTMLElement): void => {
      if (element instanceof GlassButtonGroup) out.push(...groupItems(element));
      else if (isItem(element)) out.push(element);
    };
    out.push(...this.ownLeadingItems);
    for (const element of this.#zone('leading')) add(element);
    for (const element of this.#zone('centre')) add(element);
    const button = this.#overflowButton();
    if (button && !button.hidden) out.push(button);
    for (const element of this.#zone('trailing')) add(element);
    return out;
  }

  /** An item that left the roving set (moved out of the bar, or out of a group of the bar) is a Tab stop of its own again. */
  #releaseOldItems(): void {
    const current = new Set(this.#rovingItems());
    for (const item of this.#known) if (!current.has(item) && item.hasAttribute('tabindex')) item.removeAttribute('tabindex');
    this.#known = current;
  }

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || isComposing(event)) return;
    // A key in a text field is the field's: the caret keeps the arrow keys, Home and End (APG Toolbar).
    const origin = event.composedPath()[0];
    if (isEditable(origin) || keepsOwnKey(origin, event.key)) return;
    const item = this.#roving.itemFromEvent(event);
    if (!item) return;
    const action = navigationAction(event, 'horizontal', resolveDirection(this));
    if (action === 'previous' || action === 'next' || action === 'first' || action === 'last') {
      event.preventDefault();
      this.#roving.move(action);
    } else if (event.key === 'ArrowDown' && item === this.#overflowButton()) {
      // The overflow button opens its menu with ArrowDown too (APG Menu button). Enter and Space are its own click.
      event.preventDefault();
      this.#openMenu(item);
    }
  };

  #openMenu(source: HTMLElement): void {
    const menu = this.renderRoot.querySelector<HTMLElement>('.menu');
    if (!menu || menu.matches(':popover-open')) return;
    this.#rebuildMenu();
    (menu as unknown as OpenCalls).showPopover({ source });
  }

  // --- overflow ---

  /** Asks for a layout of the centre items in the next microtask, however many things changed. */
  #scheduleLayout(): void {
    if (this.#layoutQueued) return;
    this.#layoutQueued = true;
    queueMicrotask(() => {
      this.#layoutQueued = false;
      if (this.isConnected) this.#layoutOverflow();
    });
  }

  /**
   * Lays out in the next frame, for a resize observer callback: a layout that changes the size of an observed box during the observer
   * delivery makes WebKit report "ResizeObserver loop completed with undelivered notifications".
   */
  #scheduleLayoutInFrame(): void {
    if (this.#layoutQueued) return;
    this.#layoutQueued = true;
    requestAnimationFrame(() => {
      this.#layoutQueued = false;
      if (this.isConnected) this.#layoutOverflow();
    });
  }

  /** The centre children that can overflow (a `hidden` one has no box and is not counted). */
  #centreItems(): HTMLElement[] {
    return this.#zone('centre').filter((element) => !element.hidden);
  }

  /**
   * Hides centre items from the inline end until the rest fits, and shows or hides the overflow button. Natural widths are
   * measured once (every item shown, in one task, so nothing is painted) and cached; a resize of the bar reads the cache only.
   * The size of the centre cell does not depend on its content, so hiding items cannot start another layout.
   */
  #layoutOverflow(): void {
    this.setCustomState('has-centre', this.#centreItems().length > 0);
    const box = this.renderRoot?.querySelector<HTMLElement>('.items');
    const button = this.#overflowButton();
    if (!box || !button || !this.checkVisibility()) return;
    const items = this.#centreItems();
    if (this.#widthsStale || items.some((item) => !this.#widths.has(item))) this.#measure(items, button);
    this.#watchItems(items, button);
    const gap = Number.parseFloat(getComputedStyle(box).columnGap) || 0;
    const available = box.getBoundingClientRect().width;
    const widthOf = (item: HTMLElement): number => this.#widths.get(item) ?? 0;
    const used = (list: readonly HTMLElement[], withButton: boolean): number => {
      const parts = list.map(widthOf);
      if (withButton) parts.push(this.#overflowWidth);
      return parts.reduce((sum, width) => sum + width, 0) + gap * Math.max(0, parts.length - 1);
    };
    const hidden: HTMLElement[] = [];
    let shown = items.slice();
    if (used(shown, false) > available) {
      // From the inline end: the last item that may overflow goes first, then the one before it.
      for (let index = items.length - 1; index >= 0 && used(shown, true) > available; index--) {
        const item = items[index]!;
        if (!canOverflow(item)) continue;
        hidden.unshift(item);
        shown = shown.filter((other) => other !== item);
      }
    }
    const same = hidden.length === this.#hidden.length && hidden.every((item, index) => item === this.#hidden[index]);
    for (const item of items) item.toggleAttribute(OVERFLOWED, hidden.includes(item));
    for (const item of this.#hidden) if (!items.includes(item)) item.removeAttribute(OVERFLOWED);
    button.hidden = hidden.length === 0;
    this.#hidden = hidden;
    this.setCustomState('overflowing', hidden.length > 0);
    // Nothing is hidden any more (the bar grew): an open menu would stay open and empty.
    if (hidden.length === 0) {
      const menu = this.renderRoot.querySelector<HTMLElement>('.menu');
      if (menu?.matches(':popover-open')) menu.hidePopover();
    }
    if (same) return;
    this.#rebuildMenu();
    this.#roving.sync();
  }

  /** Measures the natural inline size of every centre item and of the overflow button, with all of them shown. */
  #measure(items: readonly HTMLElement[], button: HTMLElement): void {
    const wasHidden = button.hidden;
    for (const item of items) item.removeAttribute(OVERFLOWED);
    button.hidden = false;
    this.#widths.clear();
    for (const item of items) this.#widths.set(item, item.getBoundingClientRect().width);
    this.#overflowWidth = button.getBoundingClientRect().width;
    button.hidden = wasHidden;
    this.#widthsStale = false;
  }

  /**
   * Watches the size of the shown centre items and of the overflow button. An item that grows or shrinks after it was measured (it
   * upgraded, its font loaded, a group rendered its members) makes the cached widths stale. A size equal to the cache, and an item
   * that is hidden by the bar itself, change nothing, so measuring cannot start a loop.
   */
  #watchItems(items: readonly HTMLElement[], button: HTMLElement): void {
    if (!this.#itemResizes) {
      this.#itemResizes = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const target = entry.target as HTMLElement;
          const width = entry.borderBoxSize?.[0]?.inlineSize ?? entry.contentRect.width;
          const known = target === this.#overflowButton() ? (target.hidden ? undefined : this.#overflowWidth) : this.#widths.get(target);
          if (target.hasAttribute(OVERFLOWED) || target.hidden || known === undefined) continue;
          if (Math.abs(known - width) > 0.5) {
            this.#widthsStale = true;
            this.#scheduleLayoutInFrame();
          }
        }
      });
    }
    const wanted = new Set<HTMLElement>([...items, button]);
    for (const element of this.#watched) {
      if (!wanted.has(element)) {
        this.#itemResizes.unobserve(element);
        this.#watched.delete(element);
      }
    }
    for (const element of wanted) {
      if (this.#watched.has(element)) continue;
      this.#itemResizes.observe(element);
      this.#watched.add(element);
    }
  }

  /**
   * Waits until the centre items, what they hold (the members of a group) and the overflow button have upgraded and rendered, then
   * measures again: a width taken before that is wrong, and nothing else tells the bar.
   */
  async #measureWhenReady(): Promise<void> {
    const elements = [...this.#zone('centre'), ...this.querySelectorAll(':scope > :not([slot]) *'), ...(this.#overflowButton() ? [this.#overflowButton()!] : [])];
    await Promise.all(
      elements.map(async (element) => {
        if (element.localName.includes('-')) await customElements.whenDefined(element.localName);
        await (element as { updateComplete?: Promise<unknown> }).updateComplete;
      }),
    );
    await document.fonts?.ready;
    if (!this.isConnected) return;
    this.#widthsStale = true;
    this.#scheduleLayout();
  }

  /** Rebuilds the menu from the hidden items: one entry per item, and one section per hidden group. */
  #rebuildMenu(): void {
    const menu = this.renderRoot?.querySelector<HTMLElement>('.menu');
    if (!menu) return;
    this.#menuAbort?.abort();
    this.#menuAbort = new AbortController();
    const entries: HTMLElement[] = [];
    for (const item of this.#hidden) {
      if (item instanceof GlassButtonGroup) {
        const section = document.createElement('glass-menu-section');
        const label = nameOf(item);
        if (label) section.setAttribute('label', label);
        for (const member of groupItems(item)) {
          const entry = this.#menuItem(member);
          if (entry) section.append(entry);
        }
        if (section.childElementCount > 0) entries.push(section);
      } else {
        const entry = this.#menuItem(item);
        if (entry) entries.push(entry);
      }
    }
    menu.replaceChildren(...entries);
  }

  /** The menu item of one hidden item. A click on it is a native `click()` of the original. An item without a name has none (it is warned about). */
  #menuItem(original: HTMLElement): HTMLElement | null {
    const name = nameOf(original);
    if (!name) {
      if (original.localName !== 'glass-separator') devWarn(`An item of <${this.localName}> has no accessible name, so it is left out of the overflow menu. Give it a label.`);
      return null;
    }
    const entry = document.createElement('glass-menu-item');
    entry.textContent = name;
    if (isDisabled(original)) entry.setAttribute('disabled', '');
    const icon = iconOf(original);
    if (icon) {
      const glyph = document.createElement('glass-tabler-icon') as HTMLElement & { icon?: TablerIconData };
      glyph.slot = 'icon';
      glyph.icon = icon;
      glyph.setAttribute('aria-hidden', 'true');
      entry.append(glyph);
    }
    const state = toggleState(original);
    if (state !== undefined) {
      // A toggle shows its state as a checked entry (menuitemcheckbox). The entry follows the original, whoever changes it.
      entry.setAttribute('type', 'checkbox');
      (entry as HTMLElement & { checked: boolean }).checked = state;
      const follow = (): void => {
        (entry as HTMLElement & { checked: boolean }).checked = toggleState(original) === true;
      };
      const signal = this.#menuAbort?.signal;
      original.addEventListener('change', follow, { signal });
      entry.addEventListener('click', () => {
        original.click();
        follow();
      });
      return entry;
    }
    entry.addEventListener('click', () => original.click());
    return entry;
  }

  // --- scroll ---

  /**
   * Where the scroll comes from: `scrollTarget`, the element with the id in `scroll-target`, else `null` (the page). An id with
   * no match yet while the document is still being parsed is looked up again when the parsing is done; after that a missing id
   * is a mistake (S34-d, the same as the tab bar).
   */
  #resolveScroller(cleanups: (() => void)[]): Element | null {
    if (this.scrollTarget) return this.scrollTarget;
    if (!this.scrollTargetId) return this.defaultScroller();
    const root = this.getRootNode() as Document | ShadowRoot;
    const found = root.getElementById?.(this.scrollTargetId);
    if (found) {
      // A framework may replace the scroller under the same id: look it up again when the element is gone.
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
      devWarn(`<${this.localName}> found no element with the id "${this.scrollTargetId}" for scroll-target. The page is used.`);
    }
    return null;
  }

  /** Looks the scroller up again. For a bar whose {@link defaultScroller} can change. */
  protected restartScroll(): void {
    this.#observeScroll();
  }

  /** Starts (or restarts) listening to the scroller. Called when the bar connects and when the source changes. */
  #observeScroll(): void {
    this.#stopScroll?.();
    this.#stopScroll = undefined;
    if (!this.isConnected) return;
    const cleanups: (() => void)[] = [];
    const side = this.scrollEdge;
    const apply = (edges: ScrollEdges): void => this.#setScrolled(side === 'top' ? edges.top : edges.bottom);
    const scroller = this.#resolveScroller(cleanups);
    if (scroller) {
      cleanups.push(observeScrollEdges(scroller, apply));
    } else {
      // The page: its `scroll` goes to the document, so the helper (which listens on the element) is not used.
      const check = (): void => apply(scrollEdges(pageScroller()));
      check();
      document.addEventListener('scroll', check, { passive: true });
      document.addEventListener('scrollend', check, { passive: true });
      window.addEventListener('resize', check, { passive: true });
      // The page content may grow or shrink without a scroll or a window resize: the size of the document element tells.
      const sizes = new ResizeObserver(check);
      sizes.observe(document.documentElement);
      cleanups.push(() => {
        sizes.disconnect();
        document.removeEventListener('scroll', check);
        document.removeEventListener('scrollend', check);
        window.removeEventListener('resize', check);
      });
    }
    this.#stopScroll = () => {
      for (const stop of cleanups) stop();
    };
    this.scrollerChanged(scroller);
  }

  /** Sets the scrolled-under state and moves the edge channel (with a fade, or at once for the first reading). */
  #setScrolled(scrolled: boolean): void {
    if (this.#scrollKnown && scrolled === this.#scrolled) return;
    const animate = this.#scrollKnown && this.hasUpdated;
    this.#scrollKnown = true;
    this.#scrolled = scrolled;
    this.setCustomState('scrolled-under', scrolled);
    const target = scrolled ? 1 : 0;
    if (!animate) {
      this.style.setProperty(SCROLL_EDGE, String(target));
      return;
    }
    const from = this.#motion.current(SCROLL_EDGE) ?? (scrolled ? 0 : 1);
    void this.#motion.run('scroll', { [SCROLL_EDGE]: target }, { from: { [SCROLL_EDGE]: from } });
  }

  // --- lifecycle ---

  override connectedCallback(): void {
    super.connectedCallback();
    this.#widthsStale = true;
    this.#mutations = new MutationObserver((records) => {
      // A change of the content or of `overflow` on an item: the natural sizes are measured again.
      if (records.some((record) => record.type !== 'attributes' || record.target.parentNode === this)) {
        this.#widthsStale = true;
        this.#scheduleLayout();
      }
    });
    this.#mutations.observe(this, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['overflow', 'hidden', 'label', 'aria-label'] });
    document.fonts?.addEventListener('loadingdone', this.#onFontsLoaded);
    this.#observeScroll();
    if (this.hasUpdated) this.#watchSize();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#mutations?.disconnect();
    this.#mutations = undefined;
    this.#resizes?.disconnect();
    this.#resizes = undefined;
    this.#itemResizes?.disconnect();
    this.#itemResizes = undefined;
    this.#watched.clear();
    document.fonts?.removeEventListener('loadingdone', this.#onFontsLoaded);
    this.#stopScroll?.();
    this.#stopScroll = undefined;
    this.#menuAbort?.abort();
    this.#menuAbort = undefined;
    this.#scrollKnown = false;
    this.#layoutQueued = false;
  }

  readonly #onFontsLoaded = (): void => {
    this.#widthsStale = true;
    this.#scheduleLayout();
  };

  /** Watches the centre cell: the bar fits again when it changes size (the window, a side zone that grew). */
  #watchSize(): void {
    const box = this.renderRoot?.querySelector<HTMLElement>('.items');
    if (!box || this.#resizes) return;
    this.#resizes = new ResizeObserver(() => this.#scheduleLayoutInFrame());
    this.#resizes.observe(box);
  }

  protected override configChanged(): void {
    super.configChanged();
    // The platform and the text scale change the sizes of the items and of the overflow button.
    this.#widthsStale = true;
    this.#scheduleLayout();
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.internals.role = 'toolbar';
    this.internals.ariaOrientation = 'horizontal';
  }

  protected override firstUpdated(changed: PropertyValues): void {
    super.firstUpdated(changed);
    this.#watchSize();
    this.#roving.sync();
    this.#scheduleLayout();
    void this.#measureWhenReady();
    void this.#settleFirstStop();
  }

  /**
   * The first sync cannot tell whether the items of a group are shown: the group has not rendered yet, so they look hidden and the Tab
   * stop would land on the first item after it. When the items have rendered (and the user has not moved focus into the bar), the Tab stop
   * is the first usable item.
   */
  async #settleFirstStop(): Promise<void> {
    const rendering = Array.from(this.querySelectorAll('*')).map((element) => (element as { updateComplete?: Promise<unknown> }).updateComplete);
    await Promise.all(rendering);
    if (!this.isConnected) return;
    this.#roving.sync();
    if (this.matches(':focus-within')) return;
    const first = this.#roving.enabledItems[0];
    if (first) this.#roving.setActive(first);
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (changed.has('scrollTarget') || changed.has('scrollTargetId')) this.#observeScroll();
    if (changed.has('overflowLabel')) this.#rebuildMenu();
  }

  /** The items the bar draws itself before the `leading` slot. Nothing by default. */
  protected renderLeadingItems(): TemplateResult | typeof nothing {
    return nothing;
  }

  /** The title cell: the `title` slot. */
  protected renderTitle(): TemplateResult {
    return html`<div class="title" part="title"><slot name="title" @slotchange=${this.#onTitleSlot}></slot></div>`;
  }

  protected override render(): TemplateResult {
    return html`${this.renderRow()}${this.renderMenu()}`;
  }

  /** The merged glass shapes and the row with the zones. The shapes are measured from {@link shapeOrigin}, so both sit in the same box. */
  protected renderRow(): TemplateResult {
    const macos = this.resolvedPlatform === 'macos';
    return html`<div class="shapes" aria-hidden="true"></div>
      <div class="ghosts" aria-hidden="true"></div>
      <div class="base" part="base">
        <div class="leading" part="leading">${this.renderLeadingItems()}<slot name="leading" @slotchange=${this.#onZoneSlot}></slot></div>
        ${this.renderTitle()}
        <div class="items" part="items">
          <slot @slotchange=${this.#onZoneSlot}></slot>
          <glass-button
            class="overflow"
            part="overflow"
            type="button"
            variant="glass"
            hidden
            aria-label=${this.overflowLabel}
            commandfor="overflow-menu"
            command="toggle-popover"
            @mousedown=${this.#stopMouseDown}
            ><glass-tabler-icon aria-hidden="true" .icon=${macos ? tablerChevronsRight : tablerDots}></glass-tabler-icon
          ></glass-button>
        </div>
        <div class="trailing" part="trailing"><slot name="trailing" @slotchange=${this.#onZoneSlot}></slot></div>
      </div>`;
  }

  /** The overflow menu. */
  protected renderMenu(): TemplateResult {
    return html`<glass-menu id="overflow-menu" class="menu" part="menu" popover label=${this.overflowLabel} @mousedown=${this.#stopMouseDown} @beforetoggle=${this.#onBeforeToggle} @toggle=${this.#onMenuToggle}></glass-menu>`;
  }

  /**
   * A press on the overflow button or its menu is not a press on the bar: it stops here, so a drag region on the host (the window
   * toolbar's `data-tauri-drag-region`) does not start a window drag from them.
   */
  readonly #stopMouseDown = (event: Event): void => event.stopPropagation();

  readonly #onZoneSlot = (): void => {
    this.#widthsStale = true;
    this.#roving.sync();
    this.#scheduleLayout();
    void this.#measureWhenReady();
  };

  readonly #onTitleSlot = (event: Event): void => {
    const slot = event.target as HTMLSlotElement;
    this.setCustomState('has-title', slot.assignedNodes().some((node) => node.nodeType === Node.ELEMENT_NODE || !!node.textContent?.trim()));
  };

  /** The menu lists what is hidden at the moment it opens: a label or a disabled state may have changed since. */
  readonly #onBeforeToggle = (event: Event): void => {
    if ((event as Event & { newState?: string }).newState === 'open') this.#rebuildMenu();
  };

  /**
   * The menu sits in the shadow root of the bar, so `document.activeElement` is the bar and the menu cannot tell that its own
   * item still holds the focus. When it closes with the focus lost (Esc, a chosen entry) or still on one of its entries,
   * the overflow button gets the focus back. A focus that moved on (Tab, a click on another control) stays.
   */
  readonly #onMenuToggle = (event: Event): void => {
    if ((event as Event & { newState?: string }).newState !== 'closed') return;
    const menu = event.target as HTMLElement;
    const inside = this.shadowRoot?.activeElement ?? null;
    const lost = document.activeElement === null || document.activeElement === document.body;
    if (lost || (inside !== null && menu.contains(inside))) this.#overflowButton()?.focus({ preventScroll: true });
  };
}
