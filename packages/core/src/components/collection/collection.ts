import { html, type PropertyDeclaration, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { announce } from '../../a11y/announce';
import { devWarn } from '../../config/dev';
import { resolveSetting } from '../../config/resolve';
import { DragAndDrop } from '../../gestures/drag-drop';
import { DragTracker, type DragState, type DragTrackerOptions } from '../../gestures/drag-tracker';
import { GlassElement, type GlassPlatform } from '../../glass-element';
import { FocusRingController } from '../../interaction/focus-ring';
import { GridFocusController, gridMoveForKey } from '../../interaction/grid-focus';
import { firstFocusableControl, isControl } from '../../interaction/inner-control';
import { edgeSpeed, fillTemplate, findScrollArea, nearestSlot, type ScrollArea } from '../../interaction/drag-reorder';
import { hasPrimaryModifier, isSelectAll } from '../../interaction/key-map';
import { attachLongPress } from '../../interaction/long-press';
import { resolveDirection } from '../../locale/resolve';
import {
  DEFAULT_MORE_LABEL,
  DEFAULT_MOVE_EARLIER_LABEL,
  DEFAULT_MOVE_LABEL,
  DEFAULT_MOVE_LATER_LABEL,
  DEFAULT_MOVE_TO_END_LABEL,
  DEFAULT_MOVE_TO_START_LABEL,
} from '../../locale/strings';
import { FormAssociatedMixin, type GlassFormValue } from '../../mixins/form-associated';
import { applySelectionValidity, parseSelectionState } from '../../mixins/selection-form';
import { type FlipRect, measure, play } from '../../motion/flip';
import { MotionController, type MotionMode } from '../../motion/motion-controller';
import type { MotionKey, MotionMap } from '../../motion/motion-map';
import { SelectionModel } from '../../navigation/selection';
import {
  GlassCollectionItem,
  registerCollectionOwner,
  type GlassCollectionMoreButton,
  type GlassCollectionMoveCommand,
  type GlassCollectionOwner,
  type GlassCollectionReorder,
} from '../collection-item/collection-item';
import { GlassScrollView } from '../scroll-view/scroll-view';
import { collectionStyles } from './collection.styles';

/** How the items are laid out: a grid that wraps, or one line that scrolls inline. */
export type GlassCollectionLayout = 'grid' | 'row';

/** How many items can be selected. */
export type GlassCollectionSelection = 'none' | 'single' | 'multiple';

const LAYOUTS: readonly GlassCollectionLayout[] = ['grid', 'row'];

/** The scale an item starts from when it enters and ends at when it exits (provisional: Apple gives no number). */
const ENTER_SCALE = 0.85;

/** Children that are never shown by a collection and need no warning. */
const QUIET_CHILDREN: readonly string[] = ['script', 'style', 'template'];

const MORE_BUTTONS: readonly GlassCollectionMoreButton[] = ['automatic', 'always', 'none'];

/** The data type a native drag of an item carries, so a drop of something else is not taken for a move. */
const NATIVE_TYPE = 'application/x-glass-collection-item';

/** The distance (px) a mouse or pen moves before it lifts an item (HIG). */
const LIFT_DISTANCE = 3;
/** How long (ms) an app has to re-render after it cancelled `glass-reorder` before the focus is no longer given back to the item. */
const REFOCUS_WINDOW = 300;

/** One pointer drag of an item, from the lift to the drop. */
interface DragSession {
  readonly item: GlassCollectionItem;
  /** The place of the item when it was lifted. */
  readonly from: number;
  /** The place it has now in the order (the slot that is open for it). */
  index: number;
  readonly touch: boolean;
  /** True once the pointer moved far enough to drag (a touch lift may wait for it). */
  moving: boolean;
  /** The offset of the item from its place that makes it follow the pointer, in px. */
  tx: number;
  ty: number;
  /** Where the pointer is held on the item: the pointer minus the centre of the item at the lift. */
  readonly grabX: number;
  readonly grabY: number;
  /** The last pointer position, in viewport px. */
  x: number;
  y: number;
  /** The slots (the boxes of the items in order at the lift), relative to the collection. */
  readonly slots: FlipRect[];
  area: ScrollArea | null;
  frame: number;
  last: number;
  readonly abort: AbortController;
}

/**
 * A collection of items (C3-05): an ordered grid, or one scrolling row, of `glass-collection-item` elements, with optional
 * selection. Put the items in it as children. The collection itself does not scroll in the `grid` layout: put it in a
 * `glass-scroll-view`.
 *
 * Native wrapping (D: Q18) is not possible: the items hold arbitrary content and are light DOM children, so the collection
 * cannot be a `<table>` or a `<ul>`. The roles come from `ElementInternals` and the shadow tree (S15, OC-1): the collection
 * is a `grid` (`aria-multiselectable` for `multiple`, `aria-rowcount`, `aria-colcount`), its shadow tree holds one
 * `<div role="row" part="row">` for every visual row (slots with manual assignment, made again when the layout changes), and
 * every item is a `gridcell` with `aria-rowindex` and `aria-colindex`. Items that are not `glass-collection-item` are not shown,
 * and a development build warns once.
 *
 * `layout="grid"` fills each line with as many columns as fit, each at least `--glass-collection-item-min-size` wide
 * (`--glass-collection-columns` fixes the count). `layout="row"` is one line that scrolls inline in a `glass-scroll-view`.
 *
 * Keyboard (APG grid): one Tab stop, the last focused item or the first selected one. The arrow keys move along rows and
 * columns (Left and Right are flipped in right-to-left text), Home and End go to the row ends, Ctrl with Home or End to the
 * first or last item, PageUp and PageDown by the visible rows. There is no wrap. Space selects (`single`), toggles
 * (`multiple`) or, without selection, activates the item; Shift with an arrow key, Home, End or a page key extends the
 * selection in `multiple`, and Ctrl or Command with A selects all (again to clear). Enter is a native `click` on the item.
 * Items with controls inside (a button, a link): Enter or F2 moves focus into the first control, Escape comes back to the
 * item (APG grid, cell with widgets; our own choice, provisional). A pointer press on such a control is the control's own
 * and does not select the item (S13-m).
 *
 * Selection (D: Q19): `selection="single"` or `"multiple"` makes the collection a value control in a form. A user change fires
 * native `input` and then `change`, once per action. Setting `values`, `value` or the `selected` of an item from code fires
 * nothing. With a `name` the form gets one entry per selected value (an empty selection submits nothing); a form reset goes
 * back to the selection the items had when they connected; `required` makes an empty selection invalid (`valueMissing`); the
 * selection is restored with the form state. With `selection="none"` and `reorderable` the form gets every value in the
 * current order (OC-5). `value` is the value of the first selected item (empty when none), `values` lists all of them.
 *
 * Long collections stay responsive: items skip layout and paint while off screen (`content-visibility: auto`, S13-g), the
 * children are read once per microtask, and every action costs one pass over the items.
 *
 * An item added after the collection showed its first items fades and scales in (`enter`), and `removeItem()` fades and
 * scales it out (`exit`). Reduce Motion makes both a fade, `motion="none"` makes them instant.
 *
 * Reorder (`reorderable`, S15 OC-2, OC-3, OC-4): four ways, all ending in the same cancelable `glass-reorder` event, then the
 * collection moves the light DOM node itself.
 * 1. The menu (the main way): every item shows a "more" button (`more-button`: `automatic` on hover or focus inside the item and
 *    always where nothing can hover, `always`, `none`) that opens a menu with Move earlier, Move later, Move to start and
 *    Move to end (disabled at the ends), each with its shortcut. F2 on an item moves focus to its button.
 * 2. The shortcut: Alt (Option) with an arrow key moves the focused item one cell (Left and Right are flipped in right-to-left
 *    text, Up and Down move by a row), Alt with Home or End moves it to the start or the end. Focus stays on the item and the
 *    move is announced (`move-label`). It works with `more-button="none"`.
 * 3. Pointer drag: a mouse or pen lifts the item after 3 px, a finger after a long press (`long-press-duration`,
 *    `long-press-movement`), so a swipe still scrolls. The item scales up with a shadow and follows the pointer, the others
 *    move aside live, the nearest scroll container scrolls near its edges, and the drop springs into its place. Escape or a
 *    cancelled pointer springs back. Off with the `gestures` setting off or `disabled`; the menu and the shortcut stay. A press
 *    on a control inside the item, or on the button, never starts a drag. With the `haptics` setting on, a lift vibrates.
 * 4. Native drag and drop: an item the app marks `draggable="true"` uses the browser's own drag and drop (`DragAndDrop`)
 *    instead of the pointer drag, so it can also leave the page; dropping it on another item of the collection moves it.
 *
 * Any change of the order of the items, by the collection or by the app (a framework that cancels the event and renders the new
 * order itself), moves the items into their new places (`morph`). Not on the first layout and not on a resize. Reduce Motion
 * crossfades, `motion="none"` is instant. `moveItem()` moves an item from code, with the morph and without the event.
 *
 * @example
 * // <glass-collection label="Photos" selection="multiple" name="photos">
 * //   <glass-collection-item value="sunset"><img src="sunset.jpg" alt="Sunset"></glass-collection-item>
 * //   <glass-collection-item value="harbour"><img src="harbour.jpg" alt="Harbour"></glass-collection-item>
 * // </glass-collection>
 *
 * @tagname glass-collection
 *
 * @slot - The items. Only `glass-collection-item` children are shown.
 *
 * @csspart grid - The box that lays the rows out. In the `row` layout it sits in the scroller.
 * @csspart row - One ARIA row: the box that holds the items of one visual row. It adds no box of its own (`display: contents`).
 * @csspart scroller - The scroll view of the `row` layout.
 * @csspart drop-indicator - The outline round the item a native drag is over.
 *
 * @cssprop {<length>} [--glass-collection-item-min-size=var(--glass-size-collection-item-min-size)] - The least width of a column in the `grid` layout and the width of an item in the `row` layout.
 * @cssprop {<length>} [--glass-collection-gap=var(--glass-space-collection-gap)] - The space between items.
 * @cssprop {<integer>} --glass-collection-columns - A fixed number of columns for the `grid` layout. Without it the line is filled.
 *
 * @cssstate selectable - The collection has a selection (`single` or `multiple`).
 * @cssstate layout-row - The layout is `row`.
 * @cssstate disabled - The collection is disabled (its own attribute or a disabled fieldset).
 * @cssstate focus-ring-apple - The Apple focus ring is on (the `focusRing` setting). The items follow it.
 * @cssstate reordering - An item is lifted by a pointer drag, until it has settled in its place.
 * @cssstate dragging - An item is lifted by a pointer drag, or dragged natively, and the pointer is still down.
 *
 * @fires glass-reorder - No native event reports a changed item order: `change` means the selection and has no from or to, and `drop` fires only for native drag and drop, not for the keyboard, the menu or the pointer drag. A user is about to move an item. Detail `{ item, from, to, keyboard }` (indices of the order before and after). Bubbles, composed, cancelable, fired before the move: when not cancelled the collection moves the node itself, when cancelled the app renders the new order and the items still morph.
 * @fires input - The user changed the selection. Native event, composed. Not fired when code sets the selection.
 * @fires change - The user committed a change of the selection. Native event. Not fired when code sets the selection.
 */
export class GlassCollection extends FormAssociatedMixin(GlassElement) implements GlassCollectionOwner {
  static tagName = 'glass-collection';

  /** @internal The elements the template uses. `define()` registers them first (G26-e). */
  static dependencies = [GlassScrollView, GlassCollectionItem];

  static override styles = [collectionStyles];

  /**
   * Manual slot assignment: the collection puts every item into the slot of its visual row. The items are the focus targets,
   * so nothing in the shadow tree takes focus when the host is focused.
   */
  static override shadowRootOptions: ShadowRootInit = { ...GlassElement.shadowRootOptions, delegatesFocus: false, slotAssignment: 'manual' };

  /** `enter` and `exit` fade the item and scale it (the scale is movement: Reduce Motion makes it jump and keeps the fade). `state` is the selection look. */
  static motion: MotionMap = {
    enter: { token: 'spring.snappy' },
    exit: { token: 'spring.snappy' },
    state: { token: 'fade' },
    // The lift, the drop and the spring back of a pointer drag. The finger is followed 1:1 whatever the level.
    drag: { token: 'spring.snappy' },
    // The other items moving into their new places (FLIP, `motion/flip.ts`).
    morph: { token: 'spring.smooth' },
  };

  /** How the items are laid out: `grid` (wraps, the default) or `row` (one line that scrolls inline). Appearance only (P16). */
  @property({ reflect: true })
  accessor layout: GlassCollectionLayout = 'grid';

  /** How many items can be selected: `none` (the default), `single` or `multiple`. */
  @property({ reflect: true })
  accessor selection: GlassCollectionSelection = 'none';

  /**
   * Items can be moved by the user: the menu, the Alt+Arrow shortcut, a pointer drag, a native drag. Without selection a
   * reorderable collection also submits every value in its current order (OC-5).
   */
  @property({ type: Boolean, reflect: true })
  accessor reorderable = false;

  /**
   * When the "more" button of a reorderable collection shows: `automatic` (the default: on hover or focus inside the item, always
   * where nothing can hover), `always` or `none` (the shortcut still works).
   */
  @property({ attribute: 'more-button', reflect: true })
  accessor moreButton: GlassCollectionMoreButton = 'automatic';

  /** The accessible name of the "more" button and its menu. Default "More". */
  @property({ attribute: 'more-label' })
  accessor moreLabel = '';

  /** The menu entry that moves an item one place earlier. Default "Move earlier". */
  @property({ attribute: 'move-earlier-label' })
  accessor moveEarlierLabel = '';

  /** The menu entry that moves an item one place later. Default "Move later". */
  @property({ attribute: 'move-later-label' })
  accessor moveLaterLabel = '';

  /** The menu entry that moves an item to the start. Default "Move to start". */
  @property({ attribute: 'move-to-start-label' })
  accessor moveToStartLabel = '';

  /** The menu entry that moves an item to the end. Default "Move to end". */
  @property({ attribute: 'move-to-end-label' })
  accessor moveToEndLabel = '';

  /**
   * The announcement after a move by the menu or the shortcut: a template where `{item}` is the label of the item, `{index}` its new
   * 1-based place and `{count}` the number of items. Default "{item}, moved to position {index} of {count}".
   */
  @property({ attribute: 'move-label' })
  accessor moveLabel = '';

  /** A selectable collection needs a selected item for the form to be valid (`valueMissing`). */
  @property({ type: Boolean, reflect: true })
  accessor required = false;

  /** The accessible name of the collection. A host `aria-label` or `aria-labelledby` wins. A development build warns when nothing names it. */
  @property()
  accessor label = '';

  readonly #motion = new MotionController(this);
  readonly #ring = new FocusRingController(this, { onChange: (style) => this.#ringChanged(style) });
  readonly #model = new SelectionModel<GlassCollectionItem>({ mode: 'none' });
  readonly #observer = new MutationObserver(() => this.#queueRefresh());
  readonly #known = new WeakSet<GlassCollectionItem>();
  /** The items the collection has taken in: their `selected` is part of the selection. */
  readonly #adopted = new WeakSet<GlassCollectionItem>();
  #itemList: GlassCollectionItem[] = [];
  #fresh: GlassCollectionItem[] = [];
  #dirty = true;
  #refreshQueued = false;
  #settled = false;
  /** True while the collection writes `value` itself (the mirror of the selection), so it is not read as a request to select. */
  #applying = false;
  /** Values (the `value` attribute, or `value` or `values` set from code) that wait for their items. */
  #pending: string[] | null = null;
  /** The value that was applied from a pending `value`: a form reset goes back to it, when no item says `selected`. */
  #initialValue: string | null = null;
  #customMessage = '';
  /** The item a range selection starts from. */
  #anchor: GlassCollectionItem | null = null;
  #pointerType = 'mouse';
  #activeBeforePointer: HTMLElement | null = null;
  /** True while Enter (or Space without selection) clicks the item: that click activates, it does not change a multiple selection. */
  #keyboardClick = false;
  #gridElement: HTMLElement | null = null;
  #rowElements: HTMLElement[] = [];
  #rowSlots: HTMLSlotElement[] = [];
  #reflowing = false;
  #platform: GlassPlatform | undefined;
  #nameChecked = false;
  #childWarned = false;
  /** False until the scroller of the `row` layout has rendered once with `tabindex="-1"` (see `render`). */
  #scrollerBootstrapped = false;
  /** The disabled state the items were told about last. */
  #wasDisabled: boolean | undefined;

  // Reorder (S15)
  /** Where the items were laid out last (relative to the collection), and in which order: the "before" of a change the app makes. */
  #saved = new Map<HTMLElement, FlipRect>();
  #savedOrder: GlassCollectionItem[] = [];
  /** How many moves of items are still playing: the layout is not measured while they do (the items are drawn off their places). */
  #sliding = 0;
  #drag: DragSession | null = null;
  /** The item a press started on, when it may start a drag (set in the capture phase, read by the tracker and the long press). */
  #pressItem: GlassCollectionItem | null = null;
  #pressTouch = false;
  #stopLongPress: (() => void) | undefined;
  #resizeObserver: ResizeObserver | undefined;
  readonly #attributeObserver = new MutationObserver(() => this.#syncNative());
  #dropIndicator: HTMLElement | null = null;
  #dnd: DragAndDrop | null = null;
  readonly #nativeCleanups = new Map<GlassCollectionItem, { source?: () => void; target?: () => void }>();
  /** The item that a native drag started on. */
  #nativeSource: GlassCollectionItem | null = null;

  readonly #tracker = new DragTracker(this, this.#trackerOptions());

  readonly #grid = new GridFocusController(this, {
    items: () => this.#items(),
    isDisabled: (item) => this.#isDisabled(item as GlassCollectionItem),
    onRowsChange: (rows) => {
      if (!this.#reflowing) this.#assignRows(rows);
    },
    onKeyDown: (event, item) => this.#onKey(event, item as GlassCollectionItem),
  });

  /** The item that held focus when the app was asked to move it (a cancelled `glass-reorder`): focus returns to it after the move. */
  #refocus: GlassCollectionItem | null = null;
  #refocusTimer: ReturnType<typeof setTimeout> | undefined;
  /** The item whose "more" button is in the Tab order now (F2 into its controls, APG cell with widgets). */
  #widgetItem: GlassCollectionItem | null = null;

  constructor() {
    super();
    registerCollectionOwner(this);
    // `values` set before `define()` is an own property that hides the accessor: keep it, and set it through the accessor.
    if (Object.hasOwn(this, 'values')) {
      const early = (this as { values?: readonly string[] }).values;
      delete (this as { values?: unknown }).values;
      if (early) this.values = early;
    }
  }

  // --- What the items ask for ---

  /** True when the items can be selected. */
  get itemsSelectable(): boolean {
    return this.#mode !== 'none';
  }

  /** The focus ring style the items follow. */
  get itemsFocusRing(): 'browser' | 'apple' {
    return this.#ring.style;
  }

  /** The motion level of a key for the collection: its `motion` and `motion-<key>` settings. */
  itemMotionMode(key: MotionKey): MotionMode {
    return this.#motion.modeFor(key);
  }

  /** An item connected (or was upgraded): the collection looks for its items again. */
  itemConnected(_item: GlassCollectionItem): void {
    this.#queueRefresh();
  }

  /** An item changed `selected` from code or markup: the collection keeps the selection in step. */
  itemSelectedChanged(item: GlassCollectionItem): void {
    // An item the collection has not taken in yet is read when it is (its `selected` is its first state, not a change).
    if (!this.itemsSelectable || !this.#adopted.has(item)) return;
    const model = this.#selection();
    const on = item.selected;
    if (on === model.isSelected(item)) return;
    if (on) model.select(item, { extend: true });
    else model.deselect(item);
    this.#mirror();
    this.#afterSelectionChange();
  }

  /** The menu of an item: its entries with their shortcuts (the arrows follow the text direction), disabled at the ends. */
  itemReorder(item: GlassCollectionItem): GlassCollectionReorder | null {
    // A disabled collection is like a disabled native control: no menu and no more button.
    if (!this.reorderable || this.formDisabled) return null;
    const items = this.#items();
    const index = items.indexOf(item);
    const last = items.length - 1;
    const rtl = resolveDirection(this) === 'rtl';
    const atStart = index <= 0;
    const atEnd = index < 0 || index >= last;
    return {
      moreButton: MORE_BUTTONS.includes(this.moreButton) ? this.moreButton : 'automatic',
      moreLabel: (this.moreLabel ?? '').trim() || DEFAULT_MORE_LABEL,
      entries: [
        { command: 'earlier', label: (this.moveEarlierLabel ?? '').trim() || DEFAULT_MOVE_EARLIER_LABEL, shortcut: rtl ? 'alt+right' : 'alt+left', disabled: atStart },
        { command: 'later', label: (this.moveLaterLabel ?? '').trim() || DEFAULT_MOVE_LATER_LABEL, shortcut: rtl ? 'alt+left' : 'alt+right', disabled: atEnd },
        { command: 'start', label: (this.moveToStartLabel ?? '').trim() || DEFAULT_MOVE_TO_START_LABEL, shortcut: 'alt+home', disabled: atStart },
        { command: 'end', label: (this.moveToEndLabel ?? '').trim() || DEFAULT_MOVE_TO_END_LABEL, shortcut: 'alt+end', disabled: atEnd },
      ],
    };
  }

  /** A menu entry of an item was activated. */
  itemMove(item: GlassCollectionItem, command: GlassCollectionMoveCommand, keyboard: boolean): void {
    if (!this.reorderable || this.#isDisabled(item)) return;
    const items = this.#items();
    const from = items.indexOf(item);
    if (from < 0) return;
    const to = command === 'earlier' ? from - 1 : command === 'later' ? from + 1 : command === 'start' ? 0 : items.length - 1;
    this.#moveByUser(item, to, keyboard);
    // Focus ends on the button of the moved item. A browser without `moveBefore` took the node out and put it back, which drops focus.
    if (item.parentElement === this && !item._focusMore()) item.focus({ preventScroll: true });
  }

  // --- Public API ---

  /**
   * The values of the selected items, in order. Setting it selects the items with these values; no event is fired. Without
   * selection it is empty.
   */
  get values(): string[] {
    // Values that still wait for their items read back as set, until the items are there and take them.
    if (!this.itemsSelectable) return [];
    if (this.#pending !== null) return [...this.#pending];
    const model = this.#selection();
    return this.#items().filter((item) => model.isSelected(item)).map((item) => item.itemValue);
  }

  set values(values: readonly string[]) {
    // No items to select yet (not connected, not found yet, no selection yet): the values wait for them, like `value`.
    if (values.length > 0 && this.#mustWait()) {
      this.#pending = [...values];
      // `value` is the first selected value, here too.
      this.#whileApplying(() => (this.value = values[0] ?? ''));
      this.#queueRefresh();
      return;
    }
    this.#pending = null;
    this.#selectValues(values);
  }

  /** Selects every item that is not disabled (`multiple` only). Fires no event. */
  selectAll(): void {
    if (this.#mode !== 'multiple') return;
    this.#selectProgrammatically(this.#items().filter((item) => !this.#isDisabled(item)));
  }

  /** Deselects everything. Fires no event. */
  clearSelection(): void {
    this.#pending = null;
    this.#selectProgrammatically([]);
  }

  /**
   * Removes an item with the `exit` animation: it fades and scales out, then leaves the DOM. A plain `item.remove()` has no exit,
   * the other items just move into the gap (our own choice, provisional). Reduce Motion: only a fade. `motion="none"`: at once.
   */
  async removeItem(item: GlassCollectionItem): Promise<void> {
    if (item.parentElement !== this) return;
    // An exiting item takes no focus and no pointer: focus goes on to the next usable item (else the previous one) at once, before
    // the item turns inert (an inert focused element drops focus to the body).
    if (item.matches(':focus-within')) {
      const items = this.#items();
      const at = items.indexOf(item);
      const usable = (other: GlassCollectionItem): boolean => other !== item && !other.inert && !this.#isDisabled(other);
      const next = items.slice(at + 1).find(usable) ?? items.slice(0, Math.max(at, 0)).reverse().find(usable);
      if (next) this.#grid.focusItem(next);
    }
    item.inert = true;
    const done = await this.#motion.run('exit', { opacity: 0, scale: ENTER_SCALE }, { target: item });
    if (done && item.parentElement === this) item.remove();
    else {
      // The exit was interrupted (a new run on the item, the item left): it stays, and shows again.
      item.inert = false;
      if (item.parentElement === this) this.#motion.track({ opacity: 1, scale: 1 }, { target: item });
    }
  }

  /**
   * Moves an item to the place `toIndex` in the order (the place it has afterwards), from code: the items morph into their places and
   * no `glass-reorder` event fires. An index outside the items is clamped. Does nothing for an element that is not an item of this collection.
   */
  moveItem(item: GlassCollectionItem, toIndex: number): void {
    if (item.parentElement !== this || !Number.isFinite(toIndex)) return;
    this.#applyMove(item, toIndex);
  }

  /** Focuses the active item (the Tab stop), or the first one that can take focus. */
  override focus(options?: FocusOptions): void {
    const item = this.#grid.active ?? this.#items().find((candidate) => !this.#isDisabled(candidate));
    if (item) item.focus(options);
    else super.focus(options);
  }

  // --- Items and rows ---

  /** The items, found again only when the children changed. This is the one list the grid, the keys and the form read. */
  #items(): GlassCollectionItem[] {
    // Changes the observer has not reported yet (an item appended a moment ago) count now.
    if (this.#observer.takeRecords().length > 0) {
      this.#dirty = true;
      this.#queueRefresh();
    }
    if (this.#dirty) this.#recompute();
    return this.#itemList;
  }

  #recompute(): void {
    const items: GlassCollectionItem[] = [];
    for (const child of this.children) {
      if (!(child instanceof GlassCollectionItem)) continue;
      items.push(child);
      if (!this.#known.has(child)) {
        this.#known.add(child);
        this.#fresh.push(child);
      }
    }
    this.#itemList = items;
    this.#dirty = false;
    if (this.#fresh.length > 0) this.#queueRefresh();
  }

  #queueRefresh(): void {
    this.#dirty = true;
    if (this.#refreshQueued) return;
    this.#refreshQueued = true;
    queueMicrotask(() => {
      this.#refreshQueued = false;
      this.#refresh();
    });
  }

  /** The children changed: new items learn their collection, the selection and the form value follow, the rows are made again. One pass, in one microtask. */
  #refresh(): void {
    if (!this.isConnected) return;
    const items = this.#items();
    const fresh = this.#fresh;
    this.#fresh = [];
    // Items that left (removed, or exiting and gone) are not selected any more.
    this.#forget(items);
    for (const item of fresh) {
      this.#adopted.add(item);
      item._ownerChanged();
    }
    if (this.itemsSelectable) {
      this.#adopt(items);
      this.#applyPending(items);
    }
    this.#grid.sync();
    this.#reflow();
    // The app moved the focused item after it cancelled `glass-reorder`: focus is on the body now, so it goes back to the item.
    const refocus = this.#refocus;
    this.#refocus = null;
    const root = this.getRootNode() as Document | ShadowRoot;
    if (refocus && refocus.parentElement === this && (!root.activeElement || root.activeElement === this.ownerDocument.body)) this.#grid.focusItem(refocus);
    // An item that is lifted and left the collection ends the drag: nothing may keep listening for it.
    if (this.#drag && this.#drag.item.parentElement !== this) this.#abortDrag();
    this.#morphChange(items);
    this.#syncNative();
    // An item added after the first items were shown enters; the first items (and server markup) do not animate.
    const entering = this.#settled ? fresh : [];
    if (items.length > 0) this.#settled = true;
    for (const item of entering) this.#enter(item);
    this.#afterSelectionChange();
    this.#warnChildren();
  }

  /** The items inside the model that are no longer children are dropped from the selection. */
  #forget(items: readonly GlassCollectionItem[]): void {
    const model = this.#selection();
    if (model.selected.size === 0) return;
    const present = new Set(items);
    const left = [...model.selected].filter((item) => !present.has(item));
    if (left.length > 0) model.set([...model.selected].filter((item) => present.has(item)));
  }

  /** Items that are not `glass-collection-item` are not shown. One warning. */
  #warnChildren(): void {
    if (this.#childWarned) return;
    for (const child of this.children) {
      if (child instanceof GlassCollectionItem || child.localName === GlassCollectionItem.tagName || QUIET_CHILDREN.includes(child.localName)) continue;
      this.#childWarned = true;
      devWarn(`<${this.localName}> shows only <${GlassCollectionItem.tagName}> children. <${child.localName}> is not shown.`);
      return;
    }
  }

  /** Every item in one row first (so each has a box to measure), then the rows the layout really has. */
  #reflow(): void {
    const grid = this.#gridElement;
    if (!grid || !this.isConnected) return;
    this.#reflowing = true;
    try {
      this.#setRowCount(1);
      // The rows are `display: contents`, so one row holding every item is laid out like many.
      this.#rowSlots[0]!.assign(...this.#items());
      this.#grid.refresh();
      this.#assignRows(this.#grid.rows());
    } finally {
      this.#reflowing = false;
    }
  }

  /** Makes the ARIA row elements: `count` of them, each with its own slot. */
  #setRowCount(count: number): void {
    const grid = this.#gridElement;
    if (!grid) return;
    while (this.#rowElements.length < count) {
      const row = this.ownerDocument.createElement('div');
      row.className = 'row';
      row.setAttribute('role', 'row');
      row.setAttribute('part', 'row');
      const slot = this.ownerDocument.createElement('slot');
      row.append(slot);
      grid.append(row);
      this.#rowElements.push(row);
      this.#rowSlots.push(slot);
    }
    while (this.#rowElements.length > count) {
      this.#rowElements.pop()!.remove();
      this.#rowSlots.pop();
    }
  }

  /**
   * Puts the items into the row elements: the rows the layout measured, and the ARIA row and column numbers. An item that has
   * no box (`hidden`) goes with the row before it, so it still has a slot when it is shown again.
   */
  #assignRows(rows: HTMLElement[][]): void {
    if (!this.#gridElement) return;
    const items = this.#items();
    const rowOf = new Map<HTMLElement, number>();
    rows.forEach((row, index) => row.forEach((item) => rowOf.set(item, index)));
    const groups: GlassCollectionItem[][] = rows.length > 0 ? rows.map(() => []) : [[]];
    let current = 0;
    for (const item of items) {
      current = rowOf.get(item) ?? current;
      groups[current]!.push(item);
    }
    this.#setRowCount(groups.length);
    groups.forEach((group, index) => this.#rowSlots[index]!.assign(...group));
    for (const item of items) {
      const row = rowOf.get(item);
      if (row === undefined) item._setPosition(null, null);
      else item._setPosition(row + 1, rows[row]!.indexOf(item) + 1);
    }
    this.internals.ariaRowCount = String(rows.length);
    this.internals.ariaColCount = String(rows[0]?.length ?? 0);
  }

  // --- Selection ---

  get #mode(): GlassCollectionSelection {
    return this.selection === 'single' || this.selection === 'multiple' ? this.selection : 'none';
  }

  /** The selection model, with the mode of the `selection` attribute. */
  #selection(): SelectionModel<GlassCollectionItem> {
    this.#model.mode = this.#mode;
    return this.#model;
  }

  #isDisabled(item: GlassCollectionItem): boolean {
    return item.disabled || this.formDisabled;
  }

  /** True while a requested selection cannot be applied: the collection is not connected, has no selection, or has no items yet. */
  #mustWait(): boolean {
    return !this.isConnected || !this.itemsSelectable || this.#items().length === 0;
  }

  /** The items that say `selected` are the selection (markup, or an item added with it). A single selection keeps the last. */
  #adopt(items: readonly GlassCollectionItem[]): void {
    const model = this.#selection();
    const marked = items.filter((item) => item.selected);
    const same = marked.length === model.selected.size && marked.every((item) => model.isSelected(item));
    if (same) return;
    model.set(marked);
    this.#mirror();
    this.#focusSelected();
  }

  /** The `selected` of every item says what the model says. Only in a selectable collection: otherwise the attributes stay as they are. */
  #mirror(): void {
    if (!this.itemsSelectable) return;
    const model = this.#selection();
    for (const item of this.#items()) {
      const on = model.isSelected(item);
      if (item.selected !== on) item.selected = on;
    }
  }

  /** The first Tab lands on the first selected item, unless focus is in the collection. */
  #focusSelected(): void {
    if (this.matches(':focus-within')) return;
    const model = this.#selection();
    const first = this.#items().find((item) => model.isSelected(item) && !this.#isDisabled(item));
    if (first) this.#grid.setActive(first);
  }

  /** Selects exactly these items, from code. Fires no event. */
  #selectProgrammatically(items: readonly GlassCollectionItem[]): void {
    if (!this.itemsSelectable) return;
    this.#selection().set(items);
    this.#mirror();
    this.#focusSelected();
    this.#afterSelectionChange();
  }

  #selectValues(values: readonly string[]): void {
    const wanted = new Set(values);
    this.#selectProgrammatically(this.#items().filter((item) => wanted.has(item.itemValue)));
  }

  /** Selects exactly these items, from the user: `input` and then `change`, once, and only when the selection really changed. */
  #commit(next: readonly GlassCollectionItem[]): void {
    if (!this.#selection().set(next)) return;
    this.#pending = null;
    this.#mirror();
    this.#afterSelectionChange();
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    this.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /** The selection is what it is now: mirror it into `value`, send the form value and validity. */
  #afterSelectionChange(): void {
    if (this.itemsSelectable && this.#pending === null) {
      const model = this.#selection();
      const value = this.#items().find((item) => model.isSelected(item))?.itemValue ?? '';
      if (value !== this.value) this.#whileApplying(() => (this.value = value));
    }
    this.syncFormState();
  }

  /** Applies the values that waited for their items. Values that match no item are dropped, like a value that matches no option. */
  #applyPending(items: readonly GlassCollectionItem[]): void {
    const pending = this.#pending;
    if (pending === null || items.length === 0) return;
    this.#pending = null;
    const match = items.filter((item) => pending.includes(item.itemValue));
    if (match.length === 0) return;
    this.#initialValue = pending[0] ?? null;
    // An item that says `selected` wins over a `value` attribute, like in a form reset.
    const fromAttribute = pending.length === 1 && pending[0] === this.defaultValue;
    if (fromAttribute && items.some((item) => item.selected)) return;
    this.#selection().set(match);
    this.#mirror();
    this.#focusSelected();
  }

  /** Runs `action` while the collection writes `value` itself, so the write is not read as a request to select. */
  #whileApplying(action: () => void): void {
    this.#applying = true;
    try {
      action();
    } finally {
      this.#applying = false;
    }
  }

  /** Back to the selection the items had when they connected (a form reset). */
  #resetSelection(): void {
    if (!this.itemsSelectable) return;
    const items = this.#items();
    let defaults = items.filter((item) => item.defaultSelected);
    // The `value` attribute is the default when no item says so.
    if (defaults.length === 0 && this.defaultValue !== '') defaults = items.filter((item) => item.itemValue === this.defaultValue);
    // A value set from code before the items were known is the initial selection too.
    if (defaults.length === 0 && this.#initialValue !== null) defaults = items.filter((item) => item.itemValue === this.#initialValue);
    this.#pending = null;
    this.#selectProgrammatically(defaults);
  }

  /**
   * Reads `value` set from code as a request to select that item. Lit calls this for every property change.
   * Keeps the validity in step with `required` and `disabled`.
   */
  override requestUpdate(name?: PropertyKey, oldValue?: unknown, options?: PropertyDeclaration): void {
    super.requestUpdate(name, oldValue, options);
    // Not while the base classes construct: the private fields do not exist yet (a brand check does not throw).
    if (!(#model in this)) return;
    if (name === 'value' && !this.#applying) this.#valueSetFromCode();
    if ((name === 'disabled' || name === 'required') && this.hasUpdated) this.#applyValidity();
  }

  /** `value` was set from code: a request to select that item, or to wait for it when there are no items yet. */
  #valueSetFromCode(): void {
    const value = this.value;
    const wanted = value === '' ? [] : [value];
    if (wanted.length > 0 && this.#mustWait()) {
      this.#pending = wanted;
      this.#queueRefresh();
      return;
    }
    this.#pending = null;
    // The value of a multiple collection is its first selected value: setting it back keeps the whole selection.
    if (this.#mode === 'multiple' && wanted.length === 1 && this.values[0] === wanted[0]) return;
    this.#selectValues(wanted);
  }

  // --- Form (Q19) ---

  /** One entry per selected value, under the `name`. With `selection="none"` and `reorderable`: every value in the current order (OC-5). */
  protected override formValue(): GlassFormValue {
    const values = this.#formValues();
    if (!this.name || !values) return null;
    const data = new FormData();
    for (const value of values) data.append(this.name, value);
    return data;
  }

  protected override formState(): GlassFormValue {
    const values = this.#formValues();
    return values ? JSON.stringify(values) : null;
  }

  /** The values the form gets, or null when the collection is not a value control. */
  #formValues(): string[] | null {
    if (this.itemsSelectable) return this.values;
    if (this.reorderable) return this.#items().map((item) => item.itemValue);
    return null;
  }

  override setCustomValidity(message: string): void {
    this.#customMessage = message;
    super.setCustomValidity(message);
    this.#applyValidity();
  }

  /** Called by the browser on `form.reset()`: back to the selection the items had when they connected. */
  override formResetCallback(): void {
    this.#whileApplying(() => super.formResetCallback());
    this.#resetSelection();
  }

  /** Called by the browser when it restores the form state (history navigation, autofill): the selected values. */
  override formStateRestoreCallback(state: string | File | FormData | null, _mode: 'restore' | 'autocomplete'): void {
    // Not `super`: it would write the state into `value`.
    const values = parseSelectionState(state);
    if (!values) return;
    // Selection off, reorder on (S15-g): the saved values are the order, not a selection.
    if (!this.itemsSelectable && this.reorderable) {
      this.#restoreOrder(values);
      return;
    }
    // Through the setter: values whose items are not there yet wait for them.
    this.values = values;
  }

  /** Puts the items in the order of `values` (a restored form state). Items not named keep their relative order after the named ones. No event. */
  #restoreOrder(values: readonly string[]): void {
    const items = this.#items();
    const named = values.map((value) => items.find((item) => item.itemValue === value)).filter((item): item is GlassCollectionItem => item !== undefined);
    const order = [...new Set(named), ...items.filter((item) => !named.includes(item))];
    order.forEach((item, index) => {
      if (this.#items()[index] !== item) this.#placeItem(item, index);
    });
  }

  protected override syncFormState(): void {
    super.syncFormState();
    this.#applyValidity();
  }

  #applyValidity(): void {
    if (!this.hasUpdated) return;
    const model = this.#selection();
    const items = this.#items();
    applySelectionValidity(this.internals, {
      customMessage: this.#customMessage,
      valueMissing: this.required && this.itemsSelectable && !this.formDisabled && this.#pending === null && !items.some((item) => model.isSelected(item)),
      anchor: items[0],
    });
  }

  // --- Keyboard and pointer ---

  /** The keys the collection takes before the grid moves focus. Returns true when the key is handled. */
  #onKey(event: KeyboardEvent, item: GlassCollectionItem): boolean | void {
    // A key from a control inside the item belongs to that control. Escape comes back to the item (APG grid, cell with widgets).
    if (event.composedPath()[0] !== item) {
      // An open popover (the move menu) closes first: the browser closes it on Escape, so the key is not cancelled then.
      const popoverOpen = event.composedPath().some((node) => node instanceof Element && node.matches(':popover-open'));
      if (event.key === 'Escape' && !event.defaultPrevented && !popoverOpen) {
        event.preventDefault();
        this.#leaveWidgets();
        this.#grid.focusItem(item);
      }
      return true;
    }
    // Reorder takes its keys here, before the grid: Alt (Option) with an arrow key, Home or End. The key is the collection's even at the ends.
    if (event.altKey) {
      if (!this.reorderable || this.formDisabled || this.#isDisabled(item) || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const to = this.#keyTarget(event, item);
      if (to === undefined) return;
      event.preventDefault();
      this.#moveByUser(item, to, true);
      return true;
    }
    const multiple = this.#mode === 'multiple';
    const selectable = this.itemsSelectable;
    if (multiple && isSelectAll(event)) {
      event.preventDefault();
      this.#toggleAll();
      return true;
    }
    if (event.ctrlKey || event.metaKey) return;
    switch (event.key) {
      case ' ':
        // Space never scrolls the page from an item.
        event.preventDefault();
        if (this.#isDisabled(item) || event.repeat) return true;
        if (!selectable) this.#click(item);
        else if (multiple && event.shiftKey) this.#commit(this.#union(this.#selected(), this.#range(this.#anchor ?? item, item)));
        else {
          this.#commit(multiple ? this.#toggle(item) : [item]);
          this.#anchor = item;
        }
        return true;
      case 'Enter': {
        // An item with a control inside: Enter goes into it. Without one, Enter is the click of the item.
        const control = firstFocusableControl(item);
        event.preventDefault();
        if (control) this.#enterWidgets(item, control);
        else if (!this.#isDisabled(item) && !event.repeat) this.#click(item);
        return true;
      }
      case 'F2': {
        // The first control inside the item, else its "more" button (a reorderable collection).
        const control = firstFocusableControl(item);
        if (!control && !item._focusMore()) return;
        event.preventDefault();
        if (control) this.#enterWidgets(item, control);
        return true;
      }
    }
    if (multiple && event.shiftKey) {
      const move = gridMoveForKey(event, resolveDirection(this));
      if (!move) return;
      // Shift extends: the selection is the range from the anchor to where focus lands.
      event.preventDefault();
      const target = this.#grid.move(move, item);
      if (!target) return true;
      this.#anchor ??= item;
      this.#commit(this.#range(this.#anchor, target as GlassCollectionItem));
      return true;
    }
  }

  /**
   * Focus goes into the item's controls (APG grid, cell with several widgets). The "more" button joins the Tab order of the item
   * for as long as focus stays inside it, so Tab reaches it after the last control. Escape or focus leaving the item ends it.
   */
  #enterWidgets(item: GlassCollectionItem, control: HTMLElement): void {
    this.#leaveWidgets();
    this.#widgetItem = item;
    item._setMoreTabbable(true);
    control.focus();
  }

  #leaveWidgets(): void {
    this.#widgetItem?._setMoreTabbable(false);
    this.#widgetItem = null;
  }

  readonly #onFocusOut = (): void => {
    const item = this.#widgetItem;
    if (!item) return;
    // Focus is on its way to the next element: look again when it has arrived.
    setTimeout(() => {
      if (this.#widgetItem === item && !item.matches(':focus-within')) this.#leaveWidgets();
    }, 0);
  };

  /** A touch press that may lift an item must not open the browser's own menu at the long press (it would cancel the pointer). */
  readonly #onContextMenu = (event: Event): void => {
    if (this.#pressTouch && (this.#pressItem !== null || this.#drag !== null)) event.preventDefault();
  };

  /** Clicks the item with the keyboard: a native `click` the app can listen to. It does not change a multiple selection. */
  #click(item: GlassCollectionItem): void {
    this.#keyboardClick = true;
    try {
      item.click();
    } finally {
      this.#keyboardClick = false;
    }
  }

  /** Ctrl or Command with A: selects every enabled item, or deselects them when they all are selected already. */
  #toggleAll(): void {
    const enabled = this.#items().filter((item) => !this.#isDisabled(item));
    const selected = this.#selected();
    const all = enabled.length > 0 && enabled.every((item) => selected.includes(item));
    this.#commit(all ? selected.filter((item) => !enabled.includes(item)) : this.#union(selected, enabled));
  }

  #selected(): GlassCollectionItem[] {
    const model = this.#selection();
    return this.#items().filter((item) => model.isSelected(item));
  }

  #toggle(item: GlassCollectionItem): GlassCollectionItem[] {
    const current = this.#selected();
    return current.includes(item) ? current.filter((other) => other !== item) : [...current, item];
  }

  #union(a: readonly GlassCollectionItem[], b: readonly GlassCollectionItem[]): GlassCollectionItem[] {
    const wanted = new Set([...a, ...b]);
    return this.#items().filter((item) => wanted.has(item));
  }

  /** The items that are not disabled between two items, both included. */
  #range(a: GlassCollectionItem, b: GlassCollectionItem): GlassCollectionItem[] {
    const items = this.#items();
    const from = items.indexOf(a);
    const to = items.indexOf(b);
    if (from < 0 || to < 0) return [b];
    const [low, high] = from <= to ? [from, to] : [to, from];
    return items.slice(low, high + 1).filter((item) => !this.#isDisabled(item));
  }

  readonly #onPointerDown = (event: PointerEvent): void => {
    this.#pointerType = event.pointerType;
    // Pointer focus makes the clicked item active before the click event, so remember where focus was.
    this.#activeBeforePointer = this.#grid.active;
  };

  readonly #onClick = (event: MouseEvent): void => {
    const keyboard = this.#keyboardClick;
    const item = this.#grid.itemFromEvent(event) as GlassCollectionItem | null;
    // A click on a control inside the item is the control's own (S13-m).
    if (!item || this.#fromInnerControl(event, item) || this.#isDisabled(item)) return;
    const before = this.#activeBeforePointer ?? this.#grid.active;
    this.#activeBeforePointer = null;
    this.#grid.focusItem(item);
    if (!this.itemsSelectable) return;
    if (this.#mode === 'single') this.#commit([item]);
    else if (keyboard) return;
    else if (event.shiftKey) {
      this.#commit(this.#range((this.#anchor ?? before ?? item) as GlassCollectionItem, item));
      return;
    } else if (hasPrimaryModifier(event) || this.#pointerType === 'touch') this.#commit(this.#toggle(item));
    else this.#commit([item]);
    this.#anchor = item;
  };

  /** True when the event came from a control between its target and the item. */
  #fromInnerControl(event: Event, item: GlassCollectionItem): boolean {
    for (const node of event.composedPath()) {
      if (node === item) return false;
      if (node instanceof Element && isControl(node)) return true;
    }
    return false;
  }

  // --- Reorder: the moves (S15, OC-3, OC-4) ---

  /** The place the Alt+key asks for, or `undefined` for a key that is not a move. The place may be the item's own (nothing to do). */
  #keyTarget(event: KeyboardEvent, item: GlassCollectionItem): number | undefined {
    const items = this.#items();
    const from = items.indexOf(item);
    switch (event.key) {
      case 'Home':
        return 0;
      case 'End':
        return items.length - 1;
      case 'ArrowLeft':
      case 'ArrowRight':
        // One place along the row: Right is later in left-to-right text, earlier in right-to-left.
        return gridMoveForKey(event, resolveDirection(this)) === 'next' ? from + 1 : from - 1;
      case 'ArrowUp':
      case 'ArrowDown': {
        // One row: the cell above or below. A last row that is shorter than the one above ends at its last item.
        const rows = this.#grid.rows();
        const row = rows.findIndex((cells) => cells.includes(item));
        const columns = rows[0]?.length ?? 1;
        if (row < 0) return from;
        if (event.key === 'ArrowUp') return row === 0 ? from : from - columns;
        return row === rows.length - 1 ? from : Math.min(from + columns, items.length - 1);
      }
    }
    return undefined;
  }

  /** The name an item has in an announcement: its `aria-label`, else its value (or text). */
  #labelOf(item: GlassCollectionItem): string {
    return item.getAttribute('aria-label')?.trim() || item.itemValue;
  }

  /**
   * A move the user asked for with the menu, the shortcut or a native drop: the cancelable event first, then the move, then the
   * announcement. The place is clamped to the items; the item's own place does nothing.
   */
  #moveByUser(item: GlassCollectionItem, to: number, keyboard: boolean): void {
    const items = this.#items();
    const from = items.indexOf(item);
    const target = Math.min(Math.max(to, 0), items.length - 1);
    if (from < 0 || target === from) return;
    // An app that cancels the event and moves the node itself drops the focus (the node leaves the DOM for a moment): remember where it was.
    const focused = items.find((candidate) => candidate.matches(':focus-within')) ?? null;
    clearTimeout(this.#refocusTimer);
    if (this.#fire(item, from, target, keyboard)) {
      this.#refocus = null;
      this.#applyMove(item, target);
    } else {
      // Only the re-render that follows the cancelled move may take the focus back: an app that never re-renders must not get it later.
      this.#refocus = focused;
      if (focused) this.#refocusTimer = setTimeout(() => (this.#refocus = null), REFOCUS_WINDOW);
    }
    // Said also when the app cancelled the event to render the new order itself: the user has moved the item either way.
    announce(fillTemplate((this.moveLabel ?? '').trim() || DEFAULT_MOVE_LABEL, { item: this.#labelOf(item), index: target + 1, count: items.length }));
    item.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  /** Fires `glass-reorder` before a user move. Returns false when the app cancelled it. */
  #fire(item: GlassCollectionItem, from: number, to: number, keyboard: boolean): boolean {
    return this.dispatchEvent(new CustomEvent('glass-reorder', { bubbles: true, composed: true, cancelable: true, detail: { item, from, to, keyboard } }));
  }

  /** Moves the node to the place `to` and lets the items morph into their new places. No event. */
  #applyMove(item: GlassCollectionItem, to: number): void {
    const items = this.#items();
    if (!items.includes(item)) return;
    const before = measure(items);
    this.#placeItem(item, Math.min(Math.max(to, 0), items.length - 1));
    this.#playMorph(items, before);
  }

  /**
   * Puts the node of an item at the place `to` of the order, and makes the rows again so the layout is final. The rest of the
   * collection reads the change as an order the collection knows already: the app's own changes are told apart by that.
   */
  #placeItem(item: GlassCollectionItem, to: number): void {
    const others = this.#items().filter((other) => other !== item);
    this.#insert(item, others[Math.min(Math.max(to, 0), others.length)] ?? null);
    this.#dirty = true;
    this.#reflow();
    this.#savedOrder = [...this.#items()];
  }

  /** `moveBefore` keeps focus, open menus and running animations of the item. Without it the node is inserted and focus is given back. */
  #insert(item: GlassCollectionItem, before: Element | null): void {
    const move = (this as unknown as { moveBefore?: (node: Node, child: Node | null) => void }).moveBefore;
    if (move) {
      try {
        move.call(this, item, before);
        return;
      } catch {
        // Not allowed here (the node is not a child, or a child of the other document): the plain insert below.
      }
    }
    const inside = item.matches(':focus-within');
    const inner = item.shadowRoot?.activeElement as HTMLElement | null | undefined;
    this.insertBefore(item, before);
    if (inside) (inner ?? item).focus({ preventScroll: true });
  }

  /** Plays the items from where they were (`before`) to where they are, with the `morph` key. A lifted item follows the pointer and is left out. */
  #playMorph(items: readonly HTMLElement[], before: ReadonlyMap<HTMLElement, FlipRect>): void {
    const lifted = this.#drag?.item;
    const moving = lifted ? items.filter((item) => item !== lifted) : items;
    const animations = play(moving, before, { motion: this.#motion, key: 'morph', ghostRoot: this.#gridElement ?? undefined });
    if (animations.length === 0) return;
    this.#sliding += 1;
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      this.#sliding -= 1;
      if (this.#sliding === 0) this.#remember();
    });
  }

  /** The box the places are measured from: the grid, which scrolls with the items in the `row` layout. */
  #origin(): DOMRect {
    return (this.#gridElement ?? this).getBoundingClientRect();
  }

  /** Notes where every item is laid out (relative to the grid), for the next change the app makes. Not while items are drawn off their places. */
  #remember(): void {
    if (!this.isConnected || !this.#gridElement || this.#drag || this.#sliding > 0) return;
    const origin = this.#origin();
    const saved = new Map<HTMLElement, FlipRect>();
    for (const item of this.#items()) {
      const { left, top, width, height } = item.getBoundingClientRect();
      saved.set(item, { left: left - origin.left, top: top - origin.top, width, height });
    }
    this.#saved = saved;
  }

  /**
   * The items changed (added, removed or in another order, by the app or by the collection). Items that were laid out before move into
   * their new places. Not on the first layout (nothing is known yet) and not on a resize (that only notes the places again, S01-b).
   */
  #morphChange(items: readonly GlassCollectionItem[]): void {
    const same = items.length === this.#savedOrder.length && items.every((item, index) => item === this.#savedOrder[index]);
    if (same) {
      if (this.#saved.size === 0 && items.length > 0) this.#remember();
      return;
    }
    if (this.#saved.size > 0 && !this.#drag && this.#gridElement) {
      const origin = this.#origin();
      const before = new Map<HTMLElement, FlipRect>();
      for (const [item, rect] of this.#saved) before.set(item, { left: origin.left + rect.left, top: origin.top + rect.top, width: rect.width, height: rect.height });
      this.#playMorph(items, before);
    }
    this.#savedOrder = [...items];
    this.#remember();
  }

  // --- Reorder: the pointer drag (S15, OC-2) ---

  /** The options of the drag tracker. A method, so the slop can follow the kind of pointer. */
  #trackerOptions(): DragTrackerOptions {
    const options: DragTrackerOptions = {
      // The collection keeps `touch-action` alone: a swipe on touch scrolls, and only a long press lifts.
      touchAction: false,
      shouldStart: () => this.#pressItem !== null,
      // A finger that moved before the long press passed leaves the press to the browser (a scroll).
      shouldBegin: () => !this.#pressTouch || this.#drag !== null,
      onStart: (state) => this.#onDragStart(state),
      onMove: (state) => this.#onDragMove(state),
      onEnd: (state) => this.#endDrag(true, state),
      onCancel: () => this.#endDrag(false),
    };
    // Mouse and pen lift after 3 px. A finger waits for the long press: a little more than that tolerates, so the wait is not cut
    // short; once lifted it follows at once.
    Object.defineProperty(options, 'slop', {
      get: (): number => (this.#pressTouch ? (this.#drag ? 1 : resolveSetting(this, 'longPressMovement') + 1) : LIFT_DISTANCE),
    });
    return options;
  }

  /** True when a pointer may lift an item: the collection is reorderable, enabled, and the `gestures` setting is on. */
  #canDrag(): boolean {
    return this.reorderable && !this.formDisabled && resolveSetting(this, 'gestures');
  }

  /**
   * The item a press may lift, or null: not a disabled one, not one the app made `draggable` (it drags natively), and not a press on
   * a control inside the item or on its "more" button (S13-m).
   */
  #pressableItem(event: Event): GlassCollectionItem | null {
    if (!this.#canDrag()) return null;
    const item = this.#grid.itemFromEvent(event) as GlassCollectionItem | null;
    if (!item || this.#isDisabled(item) || item.getAttribute('draggable') === 'true' || this.#fromInnerControl(event, item)) return null;
    return item;
  }

  readonly #onPressCapture = (event: PointerEvent): void => {
    this.#pressItem = this.#pressableItem(event);
    this.#pressTouch = event.pointerType === 'touch';
  };

  /** The press is over: a later keyboard context-menu key on the item is not a touch press any more. */
  readonly #onPressEnd = (): void => {
    this.#pressItem = null;
    this.#pressTouch = false;
  };

  /** Lifts an item: the lifted look, the scale, the slots to open. A touch lift comes from the long press, before any movement. */
  #lift(item: GlassCollectionItem, x: number, y: number, touch: boolean): void {
    if (this.#drag) return;
    const items = this.#items();
    const origin = this.#origin();
    const rect = item.getBoundingClientRect();
    const abort = new AbortController();
    const session: DragSession = {
      item,
      from: items.indexOf(item),
      index: items.indexOf(item),
      touch,
      moving: false,
      tx: 0,
      ty: 0,
      grabX: x - (rect.left + rect.width / 2),
      grabY: y - (rect.top + rect.height / 2),
      x,
      y,
      slots: items.map((other) => {
        const box = other.getBoundingClientRect();
        return { left: box.left - origin.left, top: box.top - origin.top, width: box.width, height: box.height };
      }),
      area: null,
      frame: 0,
      last: 0,
      abort,
    };
    this.#drag = session;
    this.setCustomState('reordering', true);
    this.setCustomState('dragging', true);
    item._setLifted(true);
    const doc = this.ownerDocument;
    const { signal } = abort;
    doc.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        this.#escape(session);
      },
      { capture: true, signal },
    );
    // A finger that is lifted must not scroll the page under the item (the long press came before any movement, so this is allowed).
    if (touch) doc.addEventListener('touchmove', (event) => event.preventDefault(), { passive: false, signal });
    // A lift that never started to move (the finger came up) puts the item down again.
    const released = (): void => {
      if (this.#drag === session && !session.moving) this.#endDrag(false);
    };
    doc.addEventListener('pointerup', released, { signal });
    doc.addEventListener('pointercancel', released, { signal });
    // The lift scales the item up. Reduce Motion lifts without the scale (Q12); the finger is followed whatever the level.
    if (this.#motion.modeFor('drag') !== 'reduced') {
      const scale = Number.parseFloat(getComputedStyle(item).getPropertyValue('--glass-collection-lift-scale'));
      if (Number.isFinite(scale)) void this.#motion.run('drag', { scale }, { target: item });
    }
    if (resolveSetting(this, 'haptics')) navigator.vibrate?.(10);
  }

  #onDragStart(state: DragState): void {
    const item = this.#pressItem;
    if (!this.#drag && item) this.#lift(item, state.event.clientX, state.event.clientY, state.pointerType === 'touch');
    const session = this.#drag;
    if (!session) return;
    session.moving = true;
    // From the item, so the `row` layout scrolls its inner scroller (the collection itself does not scroll there).
    session.area = findScrollArea(session.item);
    session.last = performance.now();
    session.frame = requestAnimationFrame(this.#tick);
  }

  #onDragMove(state: DragState): void {
    const session = this.#drag;
    if (!session?.moving) return;
    session.x = state.event.clientX;
    session.y = state.event.clientY;
    this.#update(session);
  }

  /** Autoscroll: near an edge of the nearest scroll container it scrolls, faster closer to the edge. */
  readonly #tick = (now: number): void => {
    const session = this.#drag;
    if (!session) return;
    session.frame = requestAnimationFrame(this.#tick);
    const seconds = Math.min(0.05, Math.max(0, (now - session.last) / 1000));
    session.last = now;
    if (!session.area || !session.moving) return;
    const bounds = session.area.rect();
    const dx = edgeSpeed(session.x, bounds.left, bounds.right) * seconds;
    const dy = edgeSpeed(session.y, bounds.top, bounds.bottom) * seconds;
    if (dx === 0 && dy === 0) return;
    session.area.scrollBy(dx, dy);
    this.#update(session);
  };

  /** The item follows the pointer, and the slot under the pointer opens. */
  #update(session: DragSession): void {
    this.#follow(session);
    const origin = this.#origin();
    const target = nearestSlot(session.slots, session.x - origin.left, session.y - origin.top);
    if (target < 0 || target === session.index) return;
    // The others morph into the slot that opens: the lifted item moves in the order, and its place under the pointer is kept below.
    const others = this.#items().filter((other) => other !== session.item);
    const before = measure(others);
    this.#placeItem(session.item, target);
    session.index = target;
    this.#playMorph(others, before);
    this.#follow(session);
  }

  /**
   * Keeps the centre of the lifted item where the pointer holds it, 1:1. It reads where the item is drawn and corrects the offset by
   * the difference, so a move in the order, a scroll or a resize cannot make it jump.
   */
  #follow(session: DragSession): void {
    const rect = session.item.getBoundingClientRect();
    session.tx += session.x - session.grabX - (rect.left + rect.width / 2);
    session.ty += session.y - session.grabY - (rect.top + rect.height / 2);
    this.#motion.track({ x: session.tx, y: session.ty }, { target: session.item });
  }

  /** Escape: the item springs back. The release of the pointer that follows does not click. */
  #escape(session: DragSession): void {
    this.#tracker.cancel();
    if (this.#drag === session) this.#endDrag(false);
    const swallow = (event: Event): void => {
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    this.addEventListener('click', swallow, { capture: true, once: true });
    // The click comes after `pointerup`. A cancelled pointer sends none, so the listener goes at once then.
    const remove = (): void => this.removeEventListener('click', swallow, true);
    const end = new AbortController();
    const options = { capture: true, signal: end.signal };
    this.ownerDocument.addEventListener(
      'pointerup',
      () => {
        end.abort();
        setTimeout(remove, 0);
      },
      options,
    );
    this.ownerDocument.addEventListener(
      'pointercancel',
      () => {
        end.abort();
        remove();
      },
      options,
    );
  }

  /**
   * The drag ends: the item drops into the open slot (`commit`) or springs back to where it was. The order goes back to what it was
   * first and the event fires before the move, like for every other way to move.
   */
  #endDrag(commit: boolean, state?: DragState): void {
    const session = this.#drag;
    if (!session) return;
    this.#drag = null;
    session.abort.abort();
    cancelAnimationFrame(session.frame);
    this.setCustomState('dragging', false);
    const item = session.item;
    if (item.parentElement !== this) {
      item._setLifted(false);
      this.setCustomState('reordering', false);
      return;
    }
    const others = this.#items().filter((other) => other !== item);
    const before = measure(others);
    if (session.index !== session.from) {
      this.#placeItem(item, session.from);
      if (commit && this.#fire(item, session.from, session.index, false)) this.#placeItem(item, session.index);
    }
    this.#playMorph(others, before);
    // Where the pointer held the item, whatever the order did, then the spring into the place (no bounce under Reduce Motion, at once with none).
    this.#follow(session);
    const velocity = state ? { x: state.vx, y: state.vy } : undefined;
    void this.#motion.release({ x: 0, y: 0, scale: 1 }, velocity, { target: item }).then(() => {
      if (this.#drag?.item !== item) item._setLifted(false);
      if (!this.#drag) this.setCustomState('reordering', false);
      this.#remember();
    });
  }

  /** The drag ends with no drop and no spring: the item left the collection, or the collection left the page. */
  #abortDrag(): void {
    const session = this.#drag;
    if (!session) return;
    this.#drag = null;
    session.abort.abort();
    cancelAnimationFrame(session.frame);
    this.#tracker.cancel();
    const item = session.item;
    // The item goes back to the place it was lifted from and loses the offset and scale of the drag, with no spring.
    if (item.parentElement === this && this.#items().indexOf(item) !== session.from) this.#placeItem(item, session.from);
    this.#motion.track({ x: 0, y: 0, scale: 1 }, { target: item });
    item._setLifted(false);
    this.setCustomState('dragging', false);
    this.setCustomState('reordering', false);
  }

  // --- Reorder: native drag and drop (S15, OC-2 C) ---

  /**
   * An item the app made `draggable="true"` drags natively through the `DragAndDrop` helper, and every item of the collection takes the
   * drop. The helper's keyboard pick up is off (Enter and Space belong to the selection): the menu and the shortcut are the keyboard way.
   */
  #syncNative(): void {
    const items = this.isConnected && this.reorderable && !this.formDisabled ? this.#items() : [];
    const sources = new Set(items.filter((item) => item.getAttribute('draggable') === 'true'));
    if (sources.size === 0 && this.#nativeCleanups.size === 0) return;
    const dnd = (this.#dnd ??= new DragAndDrop({
      // The keyboard path is off, so these are not spoken today; they are the labels of the collection all the same (G16b-a).
      messages: {
        pickedUp: (source) => source,
        dropped: (source, target) => {
          const items = this.#items();
          const index = items.findIndex((item) => this.#labelOf(item) === target) + 1;
          return fillTemplate((this.moveLabel ?? '').trim() || DEFAULT_MOVE_LABEL, { item: source, index, count: items.length });
        },
        cancelled: (source) => source,
      },
      keys: { pickUp: [] },
    }));
    for (const [item, entry] of [...this.#nativeCleanups]) {
      if (entry.source && !sources.has(item)) {
        // The helper puts `draggable` back as it was when it began; the app has changed it since.
        const now = item.getAttribute('draggable');
        entry.source();
        if (now === null) item.removeAttribute('draggable');
        else item.setAttribute('draggable', now);
        entry.source = undefined;
      }
      if (entry.target && (sources.size === 0 || !items.includes(item))) {
        entry.target();
        entry.target = undefined;
      }
      if (!entry.source && !entry.target) this.#nativeCleanups.delete(item);
    }
    for (const item of items) {
      const entry = this.#nativeCleanups.get(item) ?? {};
      if (sources.has(item) && !entry.source) {
        entry.source = dnd.source(item, {
          label: () => this.#labelOf(item),
          data: () => ({ [NATIVE_TYPE]: item.itemValue, 'text/plain': item.itemValue }),
          effectAllowed: 'move',
          onStart: () => {
            this.#nativeSource = item;
            this.setCustomState('dragging', true);
          },
          onEnd: () => {
            this.#nativeSource = null;
            this.setCustomState('dragging', false);
            this.#hideDropIndicator();
          },
        });
      }
      if (sources.size > 0 && !entry.target) {
        entry.target = dnd.target(item, {
          label: () => this.#labelOf(item),
          accept: (types) => this.#nativeSource !== null && types.includes(NATIVE_TYPE),
          dropEffect: 'move',
          onEnter: () => this.#showDropIndicator(item),
          onLeave: () => this.#hideDropIndicator(),
          onDrop: (data) => {
            const source = this.#nativeSource;
            this.#hideDropIndicator();
            if (source && source !== item && source.parentElement === this) this.#moveByUser(source, this.#items().indexOf(item), data.keyboard);
          },
        });
      }
      if (entry.source || entry.target) this.#nativeCleanups.set(item, entry);
    }
    if (this.#nativeCleanups.size === 0) {
      dnd.disconnect();
      this.#dnd = null;
    }
  }

  #showDropIndicator(item: GlassCollectionItem): void {
    const indicator = this.#dropIndicator;
    const grid = this.#gridElement;
    if (!indicator || !grid) return;
    const origin = grid.getBoundingClientRect();
    const box = item.getBoundingClientRect();
    // Plain numbers (px) the style turns into lengths with logical offsets: from the inline start of the grid, which is the right in RTL.
    const inline = resolveDirection(this) === 'rtl' ? origin.right - box.right : box.left - origin.left;
    indicator.style.setProperty('--_x', String(inline));
    indicator.style.setProperty('--_y', String(box.top - origin.top));
    indicator.style.setProperty('--_w', String(box.width));
    indicator.style.setProperty('--_h', String(box.height));
    indicator.hidden = false;
  }

  #hideDropIndicator(): void {
    if (this.#dropIndicator) this.#dropIndicator.hidden = true;
  }

  /** Ends everything the reorder has set up: a drag, the native sources and targets. */
  #stopReorder(): void {
    this.#abortDrag();
    for (const entry of this.#nativeCleanups.values()) {
      entry.source?.();
      entry.target?.();
    }
    this.#nativeCleanups.clear();
    this.#dnd?.disconnect();
    this.#dnd = null;
    this.#nativeSource = null;
    this.#hideDropIndicator();
  }

  // --- Motion ---

  /** A new item fades and scales in. Reduce Motion: a fade. `motion="none"`: at once. */
  #enter(item: GlassCollectionItem): void {
    void this.#motion.run('enter', { opacity: 1, scale: 1 }, { target: item, from: { opacity: 0, scale: ENTER_SCALE } });
  }

  // --- Lifecycle ---

  #ringChanged(style: 'browser' | 'apple'): void {
    this.setCustomState('focus-ring-apple', style === 'apple');
    for (const item of this.#items()) item._ownerChanged();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#observer.observe(this, { childList: true });
    this.#attributeObserver.observe(this, { attributes: true, attributeFilter: ['draggable'], subtree: true });
    this.addEventListener('pointerdown', this.#onPointerDown);
    this.addEventListener('pointerdown', this.#onPressCapture, true);
    this.addEventListener('pointerup', this.#onPressEnd);
    this.addEventListener('pointercancel', this.#onPressEnd);
    this.addEventListener('click', this.#onClick);
    this.addEventListener('contextmenu', this.#onContextMenu);
    this.addEventListener('focusout', this.#onFocusOut);
    // A finger lifts an item after a long press (a swipe still scrolls); the tracker takes it from there.
    this.#stopLongPress = attachLongPress(this, {
      onLongPress: (event) => {
        const item = this.#pressItem;
        if (item && this.#pressTouch) this.#lift(item, event.clientX, event.clientY, true);
      },
      disabled: () => this.#pressItem === null || !this.#pressTouch,
      delay: () => resolveSetting(this, 'longPressDuration'),
      tolerance: () => resolveSetting(this, 'longPressMovement'),
    });
    // The places are noted again when the size changes: a resize moves items without a morph (S01-b).
    this.#resizeObserver = new ResizeObserver(() => this.#remember());
    this.#resizeObserver.observe(this);
    // Back in a page the grid element is the same one: `updated()` does not see it change, so it is observed here.
    if (this.#gridElement) this.#resizeObserver.observe(this.#gridElement);
    this.#dirty = true;
    // A `value` attribute (or a property set before the upgrade) waits for its item.
    if (this.#pending === null && !this.#settled && this.value !== '') this.#pending = [this.value];
    this.#queueRefresh();
  }

  override disconnectedCallback(): void {
    this.#observer.disconnect();
    this.#attributeObserver.disconnect();
    this.#stopReorder();
    this.#stopLongPress?.();
    this.#stopLongPress = undefined;
    this.#resizeObserver?.disconnect();
    this.#resizeObserver = undefined;
    // Back on a page, the first layout is a first layout again: no morph from where the items were before.
    this.#saved = new Map();
    this.#savedOrder = [];
    this.removeEventListener('pointerdown', this.#onPointerDown);
    this.removeEventListener('pointerdown', this.#onPressCapture, true);
    this.removeEventListener('pointerup', this.#onPressEnd);
    this.removeEventListener('pointercancel', this.#onPressEnd);
    this.removeEventListener('click', this.#onClick);
    this.removeEventListener('contextmenu', this.#onContextMenu);
    this.removeEventListener('focusout', this.#onFocusOut);
    this.#leaveWidgets();
    super.disconnectedCallback();
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (changed.has('layout') && this.layout != null && !LAYOUTS.includes(this.layout)) {
      devWarn(`Invalid layout "${this.layout}" on <${this.localName}>. It is drawn as "grid".`);
    }
    const mode = this.#mode;
    this.setCustomState('selectable', mode !== 'none');
    this.setCustomState('layout-row', this.layout === 'row');
    this.setCustomState('reorderable', this.reorderable && !this.formDisabled);
    this.internals.role = 'grid';
    this.internals.ariaMultiSelectable = mode === 'multiple' ? 'true' : null;
    this.internals.ariaLabel = (this.label ?? '').trim() || null;
    // A disabled collection (or a disabled fieldset around it) is announced as disabled.
    this.internals.ariaDisabled = this.formDisabled ? 'true' : null;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.#applyValidity();
    // The scroller of the `row` layout is new each time the layout becomes `row`: it takes its `tabindex="-1"` away after one render.
    if (this.layout !== 'row') this.#scrollerBootstrapped = false;
    else if (!this.#scrollerBootstrapped) {
      this.#scrollerBootstrapped = true;
      this.requestUpdate();
    }
    // The grid element is new on the first render and when the layout changes: the rows are made again.
    const grid = this.renderRoot.querySelector<HTMLElement>('.grid');
    if (grid !== this.#gridElement) {
      this.#gridElement = grid;
      this.#rowElements = [];
      this.#rowSlots = [];
      this.#dropIndicator = null;
      if (grid) {
        const indicator = this.ownerDocument.createElement('div');
        indicator.className = 'drop-indicator';
        indicator.setAttribute('part', 'drop-indicator');
        indicator.setAttribute('aria-hidden', 'true');
        indicator.hidden = true;
        grid.append(indicator);
        this.#dropIndicator = indicator;
        this.#resizeObserver?.observe(grid);
      }
      this.#reflow();
      this.#savedOrder = [...this.#items()];
      this.#remember();
    }
    // The items show or hide their "more" button and menu with these.
    // A disabled collection has no button and no menu: its items draw again when that changes (a fieldset can disable it too).
    const disabled = this.formDisabled;
    const disabledChanged = this.#wasDisabled !== undefined && this.#wasDisabled !== disabled;
    this.#wasDisabled = disabled;
    // Every item is disabled now (or none is any more): the roving Tab stop follows, so a disabled collection is no Tab stop.
    if (disabledChanged) this.#grid.sync();
    if (disabledChanged || ['reorderable', 'moreButton', 'moreLabel', 'moveEarlierLabel', 'moveLaterLabel', 'moveToStartLabel', 'moveToEndLabel'].some((name) => changed.has(name))) {
      for (const item of this.#items()) item._ownerChanged();
    }
    if (this.#drag && (!this.reorderable || this.formDisabled)) this.#abortDrag();
    this.#syncNative();
    if (changed.has('selection') && changed.get('selection') !== undefined) this.#modeChanged();
    // Items without their own `platform` follow the collection: tell them when it changed, and measure the rows again.
    const platform = this.resolvedPlatform;
    if (this.#platform !== undefined && this.#platform !== platform) {
      for (const item of this.#items()) item._ownerChanged();
      this.#grid.refresh();
    }
    this.#platform = platform;
    if (!this.#nameChecked) {
      this.#nameChecked = true;
      queueMicrotask(() => this.#checkName());
    }
  }

  /** The selection mode changed: the items take the new state, and `selected` items are read again. */
  #modeChanged(): void {
    const items = this.#items();
    if (this.itemsSelectable) {
      this.#adopt(items);
      this.#applyPending(items);
    }
    for (const item of items) item._ownerChanged();
    this.#grid.sync();
    this.#afterSelectionChange();
  }

  /** A grid needs a name (APG). One warning in a development build. */
  #checkName(): void {
    const named =
      (this.label ?? '').trim() !== '' || this.hasAttribute('aria-label') || this.hasAttribute('aria-labelledby') || this.labels.length > 0;
    if (!named) devWarn(`<${this.localName}> has no accessible name. Set label, aria-label or aria-labelledby.`);
  }

  protected override render(): TemplateResult {
    // The rows are made by `#reflow` inside `.grid`: Lit renders only the box.
    const grid = html`<div class="grid" part="grid"></div>`;
    if (this.layout === 'row') {
      // The scroller is not a Tab stop: the items are, and focus scrolls them into view. A `tabindex="-1"` on it would take the
      // slotted items out of the Tab order too (a shadow host with a negative tabindex does), so the attribute is only there for the
      // first render: the scroll view then leaves the attribute to the app and stops adding its own tab stop. The next render removes it.
      return html`<glass-scroll-view class="scroller" part="scroller" edge-effect="none" tabindex=${ifDefined(this.#scrollerBootstrapped ? undefined : '-1')}>${grid}</glass-scroll-view>`;
    }
    return grid;
  }
}
