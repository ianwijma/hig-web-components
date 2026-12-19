import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { GlassLabelController } from '../../a11y/label';
import { GlassDisclosureBase } from '../../bases/disclosure-base';
import { GlassListCore, type GlassListSelection } from '../../bases/list-base';
import type { GlassRowBase } from '../../bases/row-base';
import { devWarn } from '../../config/dev';
import type { GlassControlSize } from '../../glass-element';
import type { DragAndDrop, DropData } from '../../gestures/drag-drop';
import { ResizeHandleController } from '../../interaction/resize-handle';
import { resolveDirection } from '../../locale/resolve';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { GlassSidebarItem, type GlassSidebarItemOwner } from '../sidebar-item/sidebar-item';
import { GlassSurface } from '../surface/surface';
import { sidebarStyles } from './sidebar.styles';

/** The motion channel that holds how far the sidebar is open (0 collapsed, 1 open). It is movement: Reduce Motion makes it jump. */
const REVEAL = '--glass-sidebar-reveal';

/** Id of the native `<nav>` in the shadow root: the resize handle controls it (`aria-controls`). */
const NAV_ID = 'nav';

/** The tag of a group of items. The sidebar sets it to tree semantics. */
const GROUP_TAG = 'glass-disclosure-group';

/**
 * The floating sidebar (C5-11): a glass panel at the leading edge of an app with the places of the app as `glass-sidebar-item`
 * children, in groups when there are many (`glass-disclosure-group`, two levels at most, like the HIG). It extends the List base
 * (B5): the rows, the selection and the keyboard are the ones of a list. It is not form-associated: no `name`, no `value`, no reset.
 * The native element in the shadow root is a `<nav part="nav">` (a custom element cannot be a `<nav>`), named by `label` or by
 * `aria-label` and `aria-labelledby` on the host; the glass is a `glass-surface` (the `glass-level` setting, default `regular`) with the
 * sheet radius, floating and inset from the edge of the glass by the inset tokens.
 *
 * Two modes, chosen from the items (like the tab bar):
 * - **A tree** (no item has `href`): the list box has the role `tree`, the items are `treeitem`s with `aria-level` and
 *   `aria-selected` (`aria-multiselectable` for `selection="multiple"`), and a group header is a `treeitem` with `aria-expanded`
 *   whose content is a `group`. Keyboard (APG tree view): Up and Down move, Home and End go to the first and the last item, Right
 *   opens a closed group or moves to its first child, Left closes an open group or moves to the parent group, Enter and Space select,
 *   typing finds an item. Right and Left swap in right-to-left text. One Tab stop (roving tabindex); items in a closed group are skipped.
 *   `selection` is `single` by default and the selection follows focus, like a macOS sidebar (S13-e); `multiple` and `none` are
 *   allowed. A change by the user fires the native `input` and then `change` (it bubbles, it is not composed); setting `selected`
 *   or `value` from code fires nothing.
 * - **Links** (an item has `href`): the box is a plain container inside the `<nav>`, the items render native links and the current
 *   one has `aria-current="page"`. Every link is a Tab stop: no roving focus, no arrow keys. Like the tab bar, a click on a link makes
 *   that item the current one and fires `input` and `change`; the page navigates by itself. Groups keep their normal disclosure
 *   semantics.
 *
 * Size: `width` (px; written by a drag or a key press on the handle), `min-width`, `max-width` (px) and `fixed` (no handle). The
 * defaults are the `sidebar-width`, `sidebar-min` and `sidebar-max` tokens. The `control-size` setting (`small`, `medium`, `large`)
 * sets the height of the rows (macOS 24, 32, 36; iOS has one size in the kit, so the three are equal).
 *
 * The handle is an APG window splitter on the trailing edge: `role="separator"`, `aria-valuenow`, `aria-valuemin` and
 * `aria-valuemax` in px and `aria-controls`. Arrow Left and Right change the width by 10 px (Shift: 50 px) towards the direction the edge
 * moves (mirrored in right-to-left text), Home sets the minimum, End the maximum, Enter collapses or opens the sidebar. A pointer drag uses
 * the drag tracker, also under Reduce Motion. The width changes fire no event.
 *
 * Collapse: `collapsed` (reflects), `collapse()`, `expand()` and `toggleCollapsed()`. A collapsed sidebar has no width, its content is
 * `hidden` and `inert`, and the handle stays at the leading edge (`aria-valuenow` 0) so it can be dragged out. By pointer: letting
 * go below half of the minimum collapses, dragging a collapsed handle out past half of the minimum opens it. The width animates and
 * the content slides toward the leading edge (Reduce Motion: a fade, `motion="none"`: instant). When the user collapses or opens
 * the sidebar (the handle, by pointer or Enter) the native `ToggleEvent` `toggle` fires on the host (`open` and `closed`, it does not
 * bubble); `collapsed` set from code or by the methods fires nothing.
 *
 * Drop targets (G16b): an item with `drop-target` takes native drops. The keyboard alternative is `dragAndDrop`: set it to the app's
 * own `DragAndDrop` (with the app's messages) and the sidebar registers every `drop-target` item as a target and removes it when the item
 * goes away or loses the attribute. After a keyboard drop the sidebar dispatches a native `drop` event (a `DragEvent` with a
 * `DataTransfer` of the picked up data) on the item, so the app handles pointer and keyboard drops in one `drop` listener.
 *
 * `variant` of the list base has no effect on the sidebar.
 *
 * Server rendering: before the tags are defined the items are plain text on the page. A collapsed sidebar is hidden then by the page's
 * own CSS: `glass-sidebar:not(:defined)[collapsed] { display: none; }`. Nothing else is known before the upgrade (the width and the
 * mode need the styles and the items).
 *
 * @example
 * // <glass-sidebar label="Mail" style="block-size: 24rem">
 * //   <glass-sidebar-item value="inbox">Inbox</glass-sidebar-item>
 * //   <glass-disclosure-group label="Folders" open>
 * //     <glass-sidebar-item value="archive">Archive</glass-sidebar-item>
 * //   </glass-disclosure-group>
 * // </glass-sidebar>
 *
 * @tagname glass-sidebar
 *
 * @fires input - The user changed the selection, or chose a link. Native event, composed. Not fired when code sets the selection.
 * @fires change - The user committed a change of the selection, or chose a link. Native event. Not fired when code sets the selection.
 * @fires toggle - The user collapsed or opened the sidebar with the handle. `ToggleEvent` with `oldState` and `newState` (`open` or `closed`). Native event; it does not bubble.
 *
 * @slot - The `glass-sidebar-item` elements and the `glass-disclosure-group` elements that hold them.
 *
 * @csspart nav - The native `<nav>`.
 * @csspart content - The box that holds the glass and the list. `hidden` and `inert` while the sidebar is collapsed.
 * @csspart surface - The glass surface.
 * @csspart list - The box of the items (the `tree`, in a sidebar of items).
 * @csspart divider - The resize handle (the separator). Not rendered for a `fixed` sidebar.
 *
 * @cssstate collapsed - The sidebar is collapsed (from the start of the motion).
 * @cssstate links - The sidebar is a `<nav>` of links.
 * @cssstate resizing - The handle is being dragged.
 * @cssstate revealing - The collapse or open motion runs.
 *
 * @attr {number} width - The current width in px. Written by a drag or a key press on the handle.
 * @attr {number} min-width - The smallest width in px.
 * @attr {number} max-width - The largest width in px.
 * @attr {boolean} fixed - The width cannot be changed by the user: no handle.
 * @attr {boolean} collapsed - The sidebar is collapsed.
 * @attr {string} label - The accessible name of the sidebar and of its handle.
 * @attr {string} aria-label - Also names the sidebar. Wins over `label`.
 * @attr {string} aria-labelledby - Id of the element that names the sidebar.
 * @attr {'small' | 'medium' | 'large'} control-size - Row height (setting).
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 */
export class GlassSidebar extends GlassListCore implements GlassSidebarItemOwner {
  static tagName = 'glass-sidebar';

  /** @internal The elements the template uses. `define(GlassSidebar)` registers them first (G26-e). */
  static dependencies = [GlassSurface];

  static override styles = sidebarStyles;

  /** `enter` and `exit` open and close the width (a movement, so it jumps under Reduce Motion, where the sidebar fades instead). */
  static motion: MotionMap = {
    enter: { token: 'spring.smooth', movement: [REVEAL] },
    exit: { token: 'spring.smooth', movement: [REVEAL] },
  };

  /** How many rows can be selected: `single` (default, the selection follows focus), `multiple` or `none`. */
  @property({
    reflect: true,
    // A removed or odd attribute is the default, not `null`: the list reads `selection` in many places.
    converter: { fromAttribute: (value: string | null): GlassListSelection => (value === 'multiple' || value === 'none' ? value : 'single') },
  })
  override accessor selection: GlassListSelection = 'single';

  /** The current width in px. Without it the sidebar uses the width token. Written by a drag or a key press on the handle. */
  @property({ type: Number, reflect: true })
  accessor width: number | null = null;

  /** The smallest width in px. Default: the minimum token. */
  @property({ type: Number, reflect: true, attribute: 'min-width' })
  accessor minWidth: number | null = null;

  /** The largest width in px. Default: the maximum token. */
  @property({ type: Number, reflect: true, attribute: 'max-width' })
  accessor maxWidth: number | null = null;

  /** The width cannot be changed by the user: no handle. */
  @property({ type: Boolean, reflect: true })
  accessor fixed = false;

  /** The sidebar is collapsed: no width, the content is hidden and inert. Use {@link collapse}, {@link expand} or {@link toggleCollapsed} from code. */
  @property({ type: Boolean, reflect: true })
  accessor collapsed = false;

  /** The accessible name of the sidebar and of its handle. */
  @property({ reflect: true })
  accessor label = '';

  /**
   * The keyboard alternative of the drop targets: the app's own `DragAndDrop` (G16b-a, with the app's messages). Property only. The
   * sidebar registers every `drop-target` item with it.
   */
  @property({ attribute: false })
  accessor dragAndDrop: DragAndDrop | null = null;

  readonly #motion = new MotionController(this);
  /** True when an item has `href`. Looked at again when the items change. */
  #links = false;
  #modeQueued = false;
  #started = false;
  /** True from the end of the collapse motion until the next open: the content is hidden and inert. */
  #rest = false;
  /** Counts the open and close runs: a run that ended after a newer one began does nothing more. */
  #run = 0;
  /** The next change of `collapsed` is the user's: `toggle` fires. */
  #user = false;
  /** The next open has no motion (a drag out of the collapsed handle). */
  #instant = false;
  #warnedRange = false;
  /** The targets registered with the `DragAndDrop`, and the instance they are registered with. */
  readonly #drops = new Map<GlassSidebarItem, () => void>();
  /** The groups that were given tree semantics: one that leaves the sidebar gets its plain disclosure back. */
  readonly #treeGroups = new Set<GlassDisclosureBase>();
  #dropOwner: DragAndDrop | null = null;
  #syncQueued = false;
  /** True while the sidebar waits for the group tag to be defined. */
  #waitingGroups = false;
  /** The width when the drag began: a drag that ends in a collapse gives it back, so opening again returns to it. */
  #widthBeforeDrag: number | null = null;
  #controlSize: GlassControlSize | undefined;
  #dimmed = false;
  /** The element that had the focus when a fixed sidebar collapsed (the `<nav>` holds the focus meanwhile), and whether the `<nav>` got a `tabindex` for it. */
  #focusHolder: HTMLElement | null = null;
  #navTabindex = false;

  /** The window splitter: the pointer drag and the arrow keys of the handle (the shared resize helper). */
  readonly #splitter = new ResizeHandleController(this, {
    handle: () => this.renderRoot?.querySelector<HTMLElement>('[part="divider"]'),
    edge: () => 'trailing',
    width: () => (this.collapsed ? 0 : this.resolvedWidth),
    min: () => this.resolvedMinWidth,
    max: () => this.resolvedMaxWidth,
    setWidth: (width) => this.#setWidth(width),
    onStart: () => {
      this.#widthBeforeDrag = this.width;
      this.setCustomState('resizing', true);
    },
    onMove: (wanted) => this.#dragTo(wanted),
    onEnd: (wanted) => this.#dragEnd(wanted),
    onCancel: () => this.setCustomState('resizing', false),
  });

  constructor() {
    super();
    // `aria-label`, `aria-labelledby` and `aria-describedby` of the host name the `<nav>`; the `label` names it otherwise.
    new GlassLabelController(this, () => this.renderRoot?.querySelector('nav'), { fallbackName: () => this.label || null });
    // The tree (not the plain box of a sidebar of links) and the resize handle are named the same way: `aria-label`, `aria-labelledby` or `label`.
    new GlassLabelController(this, () => (this.#links ? null : this.renderRoot?.querySelector('[part="list"]')), { fallbackName: () => this.label || null });
    new GlassLabelController(this, () => this.renderRoot?.querySelector('[part="divider"]'), { fallbackName: () => this.label || null });
    // Registered before the listbox listener of the base: a key the tree uses is not read as a selection key.
    this.addEventListener('keydown', this.#onTreeKeyDown);
    this.addEventListener('click', this.#onClick);
  }

  protected override get rowTagName(): string {
    return GlassSidebarItem.tagName;
  }

  protected override get sectionTagName(): string {
    // A sidebar has no sections: this tag never matches.
    return 'glass-sidebar-section';
  }

  /** True when an item has `href`: the sidebar is a `<nav>` of links. */
  get sidebarLinkMode(): boolean {
    return this.#links;
  }

  protected override get listSelectable(): boolean {
    return this.selection !== 'none' && !this.#links;
  }

  /** The smallest width in use, in px: `min-width`, else the minimum token. */
  get resolvedMinWidth(): number {
    return this.#number(this.minWidth) ?? this.#token('--glass-size-sidebar-min', 0);
  }

  /** The largest width in use, in px: `max-width`, else the maximum token. A maximum below the minimum counts as the minimum. */
  get resolvedMaxWidth(): number {
    const max = this.#number(this.maxWidth) ?? this.#token('--glass-size-sidebar-max', Number.POSITIVE_INFINITY);
    return Math.max(max, this.resolvedMinWidth);
  }

  /** The width in use when the sidebar is open, in px: `width` (or the token) clamped to the minimum and the maximum. */
  get resolvedWidth(): number {
    const wanted = this.#number(this.width) ?? this.#token('--glass-size-sidebar-width', 0);
    return Math.min(Math.max(wanted, this.resolvedMinWidth), this.resolvedMaxWidth);
  }

  /** Collapses the sidebar. Fires no event: only the handle does. */
  collapse(): void {
    this.collapsed = true;
  }

  /** Opens the sidebar. Fires no event: only the handle does. */
  expand(): void {
    this.collapsed = false;
  }

  /** Collapses an open sidebar and opens a collapsed one. Fires no event: only the handle does. */
  toggleCollapsed(): void {
    this.collapsed = !this.collapsed;
  }

  #number(value: number | null | undefined): number | undefined {
    return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
  }

  /** A metric token in px, read from the computed style of the host. */
  #token(name: string, fallback: number): number {
    if (!this.isConnected) return fallback;
    const value = parseFloat(getComputedStyle(this).getPropertyValue(name));
    return Number.isFinite(value) ? value : fallback;
  }

  // --- the list base: items, selection, roles ---

  protected override applyContainerSemantics(): void {
    // The roles are on the native elements of the shadow tree (the `<nav>` and the box of the items), not on the host.
    this.internals.role = null;
    this.internals.ariaMultiSelectable = null;
    this.internals.ariaRequired = null;
    this.internals.ariaDisabled = null;
  }

  /** The tree items in document order: the items and the summaries of the groups. None in a sidebar of links. */
  protected override listboxItems(rows: readonly GlassRowBase[]): HTMLElement[] {
    // A tree without selection still moves focus; only a sidebar of links has no roving.
    if (this.#links) return [];
    const own = new Set<Element>(rows);
    const items: HTMLElement[] = [];
    for (const element of this.querySelectorAll(`${GlassSidebarItem.tagName}, ${GROUP_TAG}`)) {
      if (element.closest(this.localName) !== this) continue;
      if (element instanceof GlassDisclosureBase) {
        const summary = element.summaryElement;
        if (summary) items.push(summary);
      } else if (own.has(element)) items.push(element as HTMLElement);
    }
    return items;
  }

  protected override listItemSelectable(item: HTMLElement): boolean {
    // Without a selection the items take focus but nothing is selected: no click, key or `aria-selected`.
    return item instanceof GlassSidebarItem && this.selection !== 'none';
  }

  /** Focus selects in a single sidebar, but not while a keyboard drag carries an item: moving to a drop target is not a choice. */
  protected override get listSelectionFollowsFocus(): boolean {
    return this.selection === 'single' && !this.dragAndDrop?.active;
  }

  protected override listRefreshed(): void {
    this.#checkMode();
    this.#syncTree();
    this.#syncDropTargets();
  }

  /** Looks at the items: a mode change (an item got or lost `href`) makes every item draw again. */
  #checkMode(): void {
    const links = this.rows.some((row) => row instanceof GlassSidebarItem && !!row.href);
    if (links === this.#links) return;
    this.#links = links;
    this.setCustomState('links', links);
    for (const row of this.cachedRows) row._ownerChanged();
    this.listModeChanged();
    if (links) {
      // The groups were tab stops of the roving focus: they are plain disclosures again.
      for (const group of this.#groups()) group.summaryElement?.removeAttribute('tabindex');
    }
    this.requestUpdate();
  }

  /** @internal Called by an item whose `href`, `disabled` or `drop-target` changed. */
  sidebarItemChanged(): void {
    if (this.#modeQueued) return;
    this.#modeQueued = true;
    queueMicrotask(() => {
      this.#modeQueued = false;
      if (!this.isConnected) return;
      this.#checkMode();
      this.#syncTree();
      this.#syncDropTargets();
    });
  }

  #groups(): GlassDisclosureBase[] {
    return [...this.querySelectorAll(GROUP_TAG)].filter(
      (group): group is GlassDisclosureBase => group instanceof GlassDisclosureBase && group.closest(this.localName) === this,
    );
  }

  /** The level of an element in the tree: 1 for a top item, plus one for every group around it. */
  #level(element: Element): number {
    let level = 1;
    for (let node = element.parentElement; node && node !== this; node = node.parentElement) {
      if (node.localName === GROUP_TAG) level++;
    }
    return level;
  }

  /** Puts the groups and the items to tree semantics (levels, `aria-expanded`), or back to plain disclosures for a sidebar of links. */
  #syncTree(): void {
    const tree = !this.#links;
    const groups = this.#groups();
    // A group tag that is not defined yet (its module loads later) is not a group yet: look again when it is defined.
    if (!this.#waitingGroups && !customElements.get(GROUP_TAG) && this.querySelector(GROUP_TAG)) {
      this.#waitingGroups = true;
      void customElements.whenDefined(GROUP_TAG).then(() => {
        this.#waitingGroups = false;
        if (this.isConnected) this.sidebarItemChanged();
      });
    }
    // A group that left the sidebar is a plain disclosure again: no tree role, and no tabindex of the roving focus on its header.
    for (const group of this.#treeGroups) {
      if (groups.includes(group)) continue;
      group._setTreeItem(null);
      group.summaryElement?.removeAttribute('tabindex');
    }
    this.#treeGroups.clear();
    for (const group of groups) {
      group._setTreeItem(tree ? this.#level(group) : null);
      this.#treeGroups.add(group);
    }
    const dimmed = this.hasCustomState('glass-dimmed');
    for (const row of this.cachedRows) {
      if (!(row instanceof GlassSidebarItem)) continue;
      row._setTreeLevel(tree ? this.#level(row) : null);
      row._setDimmed(dimmed);
    }
    if (!tree || groups.length === 0 || this.#syncQueued) return;
    // The summaries exist after the groups rendered: the keyboard finds them then.
    this.#syncQueued = true;
    void Promise.all(groups.map((group) => group.updateComplete)).then(() => {
      this.#syncQueued = false;
      if (this.isConnected) this.syncListbox();
    });
  }

  /** A group opened or closed: its items are in or out of the keyboard order. `toggle` does not bubble, so it is caught on the way down. */
  readonly #onGroupToggle = (event: Event): void => {
    const group = event.target;
    if (!(group instanceof GlassDisclosureBase) || group.closest(this.localName) !== this) return;
    // A group that closes while its own item has the focus: the focus goes to the header of the group, not to whatever comes next.
    const active = this.roving.active;
    const summary = group.summaryElement;
    if (!group.open && summary && active && active !== summary && group.contains(active)) {
      const holder = this.#deepActive();
      this.roving.setActive(summary, { focus: !holder || holder === document.body || group.contains(holder) });
    }
    this.syncListbox();
  };

  // --- the keyboard of the tree ---

  /** The group whose summary is `item`, or `null`. */
  #groupOfSummary(item: HTMLElement): GlassDisclosureBase | null {
    const root = item.getRootNode();
    return root instanceof ShadowRoot && root.host instanceof GlassDisclosureBase && this.contains(root.host) ? root.host : null;
  }

  /** The group around an item or around a group (the nearest one inside this sidebar), or `null`. */
  #parentGroup(element: Element): GlassDisclosureBase | null {
    const group = element.parentElement?.closest(GROUP_TAG);
    return group instanceof GlassDisclosureBase && this.contains(group) ? group : null;
  }

  /** Right and Left of the APG tree view: open and close a group, go to the first child or to the parent. */
  readonly #onTreeKeyDown = (event: KeyboardEvent): void => {
    if (this.#links || event.defaultPrevented || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    const current = this.roving.itemFromEvent(event);
    if (!current || event.composedPath()[0] !== current) return;
    const rtl = resolveDirection(this) === 'rtl';
    const opens = event.key === (rtl ? 'ArrowLeft' : 'ArrowRight');
    const group = this.#groupOfSummary(current);
    if (opens) {
      // A leaf has nothing to open.
      if (!group) return;
      event.preventDefault();
      if (!group.open) {
        group.open = true;
        return;
      }
      const items = this.roving.enabledItems;
      const next = items[items.indexOf(current) + 1];
      if (next && this.#insideGroup(next, group)) this.roving.setActive(next, { focus: true });
      return;
    }
    if (group?.open) {
      event.preventDefault();
      group.open = false;
      return;
    }
    const parent = this.#parentGroup(group ?? current);
    const summary = parent?.summaryElement;
    if (!summary) return;
    event.preventDefault();
    this.roving.setActive(summary, { focus: true });
  };

  /** True when the tree item (an item, or the summary of a group) is inside the content of `group`. */
  #insideGroup(item: HTMLElement, group: GlassDisclosureBase): boolean {
    // The summary of a group sits in its shadow root: the group itself stands for it.
    const element = this.#groupOfSummary(item) ?? item;
    return element !== group && group.contains(element);
  }

  // --- links ---

  /** A click on a link of a sidebar of links makes that item the current one, like the tab bar (`input` and `change`, once). */
  readonly #onClick = (event: MouseEvent): void => {
    if (!this.#links || event.defaultPrevented) return;
    const item = event.composedPath().find((node): node is GlassSidebarItem => node instanceof GlassSidebarItem && this.cachedRows.includes(node));
    if (!item || item.disabled || !item.href) return;
    // A click that opens a link elsewhere (a modifier or the middle button) does not select.
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (item.selected) return;
    for (const row of this.cachedRows) if (row.selected !== (row === item)) row.selected = row === item;
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    this.dispatchEvent(new Event('change', { bubbles: true }));
  };

  // --- drop targets ---

  /** Registers the `drop-target` items with the app's `DragAndDrop` and removes the ones that went away or lost the attribute. */
  #syncDropTargets(): void {
    const dnd = this.dragAndDrop;
    const wanted = new Set<GlassSidebarItem>();
    if (dnd && this.isConnected) {
      for (const row of this.cachedRows) if (row instanceof GlassSidebarItem && row.dropTarget && !row.disabled) wanted.add(row);
    }
    for (const [item, cleanup] of this.#drops) {
      if (wanted.has(item) && this.#dropOwner === dnd) continue;
      cleanup();
      this.#drops.delete(item);
    }
    this.#dropOwner = dnd;
    if (!dnd) return;
    for (const item of wanted) {
      if (this.#drops.has(item)) continue;
      // The item handles the native drag events itself, so the `drop` reaches the app as the browser made it: the helper adds only the keyboard path.
      this.#drops.set(
        item,
        dnd.target(item, { keyboardOnly: true, label: () => this.#itemLabel(item), onDrop: (data) => this.#keyboardDrop(item, data) }),
      );
    }
  }

  /** The visible label of an item (the text of its default slot), else its `value`. This is what the drop announcement says. */
  #itemLabel(item: GlassSidebarItem): string {
    let text = '';
    for (const node of item.childNodes) {
      if (node.nodeType === Node.TEXT_NODE || (node instanceof Element && !node.hasAttribute('slot'))) text += node.textContent ?? '';
    }
    return text.replace(/\s+/g, ' ').trim() || item.itemValue;
  }

  /**
   * A keyboard drop: the pointer drop is a native `drop` event that bubbles on its own, so the same event is made for the keyboard.
   * The app has one `drop` listener for both.
   */
  #keyboardDrop(item: GlassSidebarItem, data: DropData): void {
    if (!data.keyboard) return;
    const transfer = new DataTransfer();
    for (const type of data.types) transfer.setData(type, data.getData(type));
    item.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, composed: true, dataTransfer: transfer }));
  }

  // --- width, handle, collapse ---

  /** Sets the width, rounded to a whole px and clamped to the minimum and the maximum. */
  #setWidth(width: number): void {
    const clamped = Math.min(Math.max(Math.round(width), this.resolvedMinWidth), this.resolvedMaxWidth);
    if (clamped !== this.width) this.width = clamped;
  }

  /** A change of `collapsed` that the user made with the handle: `toggle` fires. */
  #userCollapse(collapsed: boolean, animate = true): void {
    if (collapsed === this.collapsed) return;
    this.#user = true;
    this.#instant = !animate;
    this.collapsed = collapsed;
  }

  /** The pointer moved the handle: the sidebar follows; a collapsed one opens once the pointer is out past half of the minimum. */
  #dragTo(wanted: number): void {
    if (this.collapsed) {
      if (wanted < this.resolvedMinWidth / 2) return;
      this.#userCollapse(false, false);
    }
    this.#setWidth(wanted);
  }

  /** The pointer was released: below half of the minimum the sidebar collapses. */
  #dragEnd(wanted: number): void {
    this.setCustomState('resizing', false);
    if (!this.collapsed && wanted < this.resolvedMinWidth / 2) {
      // The drag wrote the minimum on the way down: the width the user had comes back, so opening again returns to it.
      this.width = this.#widthBeforeDrag;
      this.#userCollapse(true);
    }
    this.#widthBeforeDrag = null;
  }

  readonly #onHandleKey = (event: KeyboardEvent): void => {
    if (event.key === 'Enter' && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey) {
      // APG window splitter: Enter collapses the pane or brings it back.
      event.preventDefault();
      this.#userCollapse(!this.collapsed);
      return;
    }
    // A collapsed sidebar has no width to change: only Enter acts.
    if (!this.collapsed) this.#splitter.keydown(event);
  };

  /** The element that holds the focus, found through the shadow roots (a group header or a link sits in the shadow root of its own element). */
  #deepActive(): Element | null {
    let active: Element | null = (this.getRootNode() as Document | ShadowRoot).activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    return active;
  }

  /** Moves the focus to the handle when it is inside the content that is about to be hidden. */
  #moveFocusOut(): void {
    const active = this.#deepActive();
    if (!active) return;
    // `contains` stops at a shadow root: walk up through the hosts to see if the focus is inside the sidebar.
    let inside = false;
    for (let node: Node | null = active; node && !inside; node = node.parentNode ?? (node as ShadowRoot).host ?? null) inside = node === this;
    if (!inside) return;
    const handle = this.renderRoot?.querySelector<HTMLElement>('[part="divider"]');
    if (active === handle) return;
    if (handle) {
      handle.focus();
      return;
    }
    // A fixed sidebar has no handle: the `<nav>` takes the focus (like a pane of the split view takes it on its base), so it does not fall
    // to the page. The element that had it is remembered and gets it back when the sidebar opens again.
    const nav = this.renderRoot?.querySelector<HTMLElement>('nav');
    if (!nav) {
      (active as HTMLElement).blur();
      return;
    }
    this.#focusHolder = active as HTMLElement;
    this.#navTabindex = !nav.hasAttribute('tabindex');
    if (this.#navTabindex) nav.tabIndex = -1;
    nav.focus({ preventScroll: true });
  }

  /** The sidebar opened again: the focus goes back to the element it left, if the `<nav>` still holds it (the user did not go elsewhere). */
  #restoreFocus(): void {
    const holder = this.#focusHolder;
    this.#focusHolder = null;
    const nav = this.renderRoot?.querySelector<HTMLElement>('nav');
    const navHasFocus = !!nav && this.#deepActive() === nav;
    const temporary = this.#navTabindex;
    this.#navTabindex = false;
    const done = (): void => {
      if (temporary) nav?.removeAttribute('tabindex');
    };
    if (!holder || !navHasFocus) {
      done();
      return;
    }
    void this.updateComplete.then(() => {
      if (!this.collapsed && holder.isConnected) holder.focus();
      done();
    });
  }

  async #enter(): Promise<void> {
    const run = ++this.#run;
    if (this.#instant) {
      this.#instant = false;
      this.#motion.track({ opacity: 1, [REVEAL]: 1 });
      return;
    }
    this.setCustomState('revealing', true);
    await this.#motion.run('enter', { opacity: 1, [REVEAL]: 1 }, { from: { opacity: 0, [REVEAL]: 0 } });
    if (run === this.#run) this.setCustomState('revealing', false);
  }

  async #exit(): Promise<void> {
    const run = ++this.#run;
    this.#instant = false;
    this.setCustomState('revealing', true);
    await this.#motion.run('exit', { opacity: 0, [REVEAL]: 0 }, { from: { opacity: 1, [REVEAL]: 1 } });
    // A newer run (opened again) owns the state now.
    if (run !== this.#run || !this.collapsed) return;
    this.#rest = true;
    this.setCustomState('revealing', false);
    // At rest the content is hidden and the host has no width: the channels are back to what the styles say.
    this.#motion.track({ opacity: 1, [REVEAL]: 0 });
    this.#moveFocusOut();
    this.requestUpdate();
  }

  // --- lifecycle ---

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener('toggle', this.#onGroupToggle, true);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener('toggle', this.#onGroupToggle, true);
    for (const cleanup of this.#drops.values()) cleanup();
    this.#drops.clear();
    this.#dropOwner = null;
    this.setCustomState('resizing', false);
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.syncGlassLevelStates();
    if (!this.#started) this.#rest = this.collapsed;
    else if (!this.collapsed) this.#rest = false;
    this.setCustomState('collapsed', this.collapsed);
    this.setCustomState('links', this.#links);
    if (!this.isConnected) return;
    const min = this.#number(this.minWidth) ?? this.#token('--glass-size-sidebar-min', 0);
    const max = this.#number(this.maxWidth) ?? this.#token('--glass-size-sidebar-max', Number.POSITIVE_INFINITY);
    if (min > max) {
      if (!this.#warnedRange) {
        this.#warnedRange = true;
        devWarn(`<glass-sidebar> has min-width ${min} above max-width ${max}. The minimum is used as the width.`);
      }
    } else {
      this.#warnedRange = false;
    }
    // The layout reads the width from the host, not from a template.
    // glass-allow-value: the width is the one the user dragged to (or the token read back), a measured number of px
    this.style.setProperty('--_glass-sidebar-width', `${this.resolvedWidth}px`);
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (changed.has('dragAndDrop')) this.#syncDropTargets();
    // The items take the size step and the light labels of the clear level from the sidebar: they draw again when these change.
    const controlSize = this.resolvedControlSize;
    const dimmed = this.hasCustomState('glass-dimmed');
    if (this.#started && (controlSize !== this.#controlSize || dimmed !== this.#dimmed)) {
      for (const row of this.cachedRows) {
        if (row instanceof GlassSidebarItem) row._setDimmed(dimmed);
        row.requestUpdate();
      }
    }
    this.#controlSize = controlSize;
    this.#dimmed = dimmed;
    const first = !this.#started;
    this.#started = true;
    if (first || !changed.has('collapsed')) return;
    const was = changed.get('collapsed') as boolean | undefined;
    if (was === undefined || was === this.collapsed) {
      this.#user = false;
      return;
    }
    if (this.#user) {
      this.dispatchEvent(new ToggleEvent('toggle', { oldState: was ? 'closed' : 'open', newState: this.collapsed ? 'closed' : 'open' }));
    }
    this.#user = false;
    if (!this.collapsed) this.#restoreFocus();
    void (this.collapsed ? this.#exit() : this.#enter());
  }

  protected override render(): TemplateResult {
    const tree = !this.#links;
    let handle: TemplateResult | typeof nothing = nothing;
    if (!this.fixed) {
      const min = this.collapsed ? 0 : this.resolvedMinWidth;
      const max = this.resolvedMaxWidth;
      const now = this.collapsed ? 0 : this.resolvedWidth;
      handle = html`<div
        part="divider"
        role="separator"
        aria-orientation="vertical"
        aria-controls=${NAV_ID}
        aria-valuenow=${now}
        aria-valuemin=${min}
        aria-valuemax=${max}
        tabindex="0"
        @keydown=${this.#onHandleKey}
      ></div>`;
    }
    // No white space between the tags: a stray text node would be one more thing to lay out.
    return html`<nav class="nav" part="nav" id=${NAV_ID}><div class="content" part="content" ?hidden=${this.#rest} ?inert=${this.#rest}><div class="body"><glass-surface class="surface" part="surface" radius="sheet"></glass-surface><div class="list" part="list" role=${ifDefined(tree ? 'tree' : undefined)} aria-multiselectable=${ifDefined(tree && this.selection === 'multiple' ? 'true' : undefined)}><slot></slot></div></div></div>${handle}</nav>`;
  }
}
