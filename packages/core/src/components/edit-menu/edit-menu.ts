import type { PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { popoverBaseStyles, type GlassPopoverPlacement } from '../../bases/popover-base';
import { resolveSetting } from '../../config/resolve';
import { tablerChevronRight } from '../../icons/tabler';
import { MenuTrigger, type MenuTriggerOpen, type MenuTriggerReason } from '../../interaction/menu-trigger';
import { GlassMenu } from '../menu/menu';
import { menuStyles } from '../menu/menu.styles';
import type { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { editMenuStyles } from './edit-menu.styles';

/** How long a touch selection must rest before the bar opens (after the last `selectionchange`). PROVISIONAL (S19-8, no kit source). */
const SELECTION_SETTLE_MS = 300;

/** After a close the bar ignores `selectionchange` for this long: the action itself (select all, a restored range) changes the selection. */
const QUIET_AFTER_CLOSE_MS = 600;

type BuiltinKind = 'cut' | 'copy' | 'paste' | 'select-all';
type TextControl = HTMLInputElement | HTMLTextAreaElement;

/** What the menu knows about the selection of its target at the moment it opens. */
interface Snapshot {
  /** The text control that holds the selection (the target, or the control inside a `glass-text-field`), or `null` for a document selection. */
  readonly control: TextControl | null;
  readonly start: number;
  readonly end: number;
  readonly direction: 'forward' | 'backward' | 'none';
  /** A copy of the document selection inside the target, or `null`. */
  readonly range: Range | null;
  /** Text can be changed: a writable control, or a `contenteditable` target. */
  readonly editable: boolean;
  readonly collapsed: boolean;
  /** Everything is selected, or there is nothing to select. */
  readonly everything: boolean;
  /** Where the bar sits: the selection (a document selection) or the box of the target (a control gives no rectangle of its text). */
  readonly rect: DOMRect;
}

/** The `showPopover` options newer than the TypeScript DOM lib. */
type ShowPopover = (options?: { source?: Element }) => void;

function isTextControl(node: unknown): node is TextControl {
  if (node instanceof HTMLTextAreaElement) return true;
  // `selectionStart` is `null` for the input types that have no text selection (number, email, checkbox ...).
  return node instanceof HTMLInputElement && node.selectionStart !== null;
}

/** The text control behind a target: the target itself, or the control a `glass-text-field` or `glass-text-view` holds in its shadow root. */
function controlOf(target: HTMLElement): TextControl | null {
  if (isTextControl(target)) return target;
  const inner = (target as { nativeControl?: unknown }).nativeControl ?? target.shadowRoot?.querySelector('input, textarea') ?? null;
  return isTextControl(inner) ? inner : null;
}

/** `document.execCommand` without the throw. The command still works for the cut, copy and insert of a user gesture. */
function exec(command: string, value?: string): boolean {
  try {
    return document.execCommand(command, false, value);
  } catch {
    return false;
  }
}

/**
 * An edit menu (C4-08): Cut, Copy, Paste and Select All for the text of an element, as the menu of an iOS or macOS text selection. It
 * extends `GlassMenu` (S10, S46-l), so it is a `popover` with `role="menu"` content, the items are `glass-menu-item` and the keys, motion
 * and glass (`regular`) are the menu's. It fires no event of its own: the native `beforetoggle` and `toggle` report the open, and the
 * items report a native `click`.
 *
 * Setting `editMenu` (global only, `configure({ editMenu })`): `browser` (default) makes the element inert. It adds no listener, it
 * never opens and the browser's own selection menu shows. `apple` turns it on. A change applies live: the listeners are attached or
 * removed. An `edit-menu` attribute on the element (or on an area) is ignored, with a warning in development builds (the global-only rule).
 *
 * Target: `for` is the id of the element the menu belongs to, found in the same root as this element (a later or replaced element is
 * found again). It is a `textarea`, an `input` with a text selection, a `contenteditable` element, a piece of static text, or a
 * `glass-text-field` or `glass-text-view` (the menu reaches the `input` or `textarea` in their shadow root, through `nativeControl` or the
 * first control it finds there). Any other custom element that keeps its text control in a closed shadow root is not supported:
 * the selection of a closed root cannot be read (S19-7).
 *
 * Items (S19-8): the four built-in items are `glass-menu-item` children that this element creates (marked `data-glass-builtin`) and keeps
 * in front of the items of the app. They were not put in the shadow root: the menu core finds its items (roving focus, type-ahead, the
 * dismiss of the chain) in its light DOM only. They are shown only when they apply, every time the menu opens:
 * - Cut: the target is editable and the selection is not collapsed.
 * - Copy: the selection is not collapsed.
 * - Paste: the target is editable and `navigator.clipboard.readText` exists (also with only a caret).
 * - Select All: not everything is selected yet.
 *
 * Default actions: they run once the menu has closed after the item's `click`, unless a `click` listener called `preventDefault()` on that
 * click (the native default action rule). Copy writes with `navigator.clipboard.writeText` (fallback `document.execCommand('copy')`).
 * Cut uses `execCommand('cut')` in an editable target, so the undo stack keeps it (fallback: the clipboard and a deletion). Paste reads with
 * `navigator.clipboard.readText` and inserts with `execCommand('insertText')`. Select All selects the content of the target. The browser may
 * ask the user to confirm a paste (a permission prompt in Chromium, a paste bubble in Safari, a paste menu in Firefox). Items of the app
 * in the default slot follow the built-in ones.
 *
 * iOS (the resolved `platform`): a horizontal glass capsule above the selection (232 x 44 at least, the kit). It opens when a touch
 * selection settles: on `pointerup` of a touch or pen pointer with a selection, or when `selectionchange` has been quiet for 300 ms
 * (provisional) after a touch. It does not take focus then, so the keyboard and the selection stay. The Left and Right arrows move
 * through the items (`aria-orientation="horizontal"`). A trailing chevron item ("More") turns the bar into the vertical menu with every item
 * as a list. The ContextMenu key, Shift+F10 and the `contextmenu` event open the bar too. The anchor is the rectangle of a document selection,
 * or the box of the control for an `input` or `textarea` (the rectangle of text in a control is not available).
 *
 * macOS: the vertical menu opens at the pointer on a right click inside the target when there is a selection or the target is editable.
 * It does not open for a click on static text without a selection (the browser menu stays).
 *
 * Keyboard: Shift+F10 or the ContextMenu key on the target opens the menu with the first item focused. Esc closes it and returns focus
 * to the target with the selection kept (a text control gets its range back when focus had moved). Tab closes it.
 *
 * Not built: the native callout of iOS Safari is not hidden (S19-9). The hook is `suppressNativeCallout()`, which does nothing today. While it
 * is not built the system callout and this bar can show together on iOS Safari.
 *
 * Server rendering: before the tag is defined the items are plain text on the page. Hide them until then with
 * `glass-edit-menu:not(:defined) { display: none; }` in the page's CSS.
 *
 * @example
 * // <textarea id="note"></textarea>
 * // <glass-edit-menu for="note"><glass-menu-item>Translate</glass-menu-item></glass-edit-menu>
 * // configure({ editMenu: 'apple' });
 *
 * @summary The Cut, Copy, Paste and Select All menu of a text: a bar above the selection on iOS, a menu at the pointer on macOS.
 *
 * @tagname glass-edit-menu
 *
 * @slot - The items of the app. They follow the built-in items.
 * @csspart surface - The glass surface behind the items.
 * @csspart body - The padded content box.
 * @csspart menu - The `role="menu"` box that holds the items.
 * @csspart panel - The box round the surface and the body.
 * @cssstate bar - The menu is the horizontal iOS bar (not expanded).
 * @cssstate submenu - The menu is the submenu of an item.
 * @cssstate covered - A submenu of this menu is open (iOS dims this menu behind it).
 * @cssstate has-toggle - A checkbox or radio item is in the menu.
 * @fires beforetoggle - Before it opens or closes. Native `ToggleEvent`; `source` is the target.
 * @fires toggle - After it opened or closed. Native `ToggleEvent`; `source` is the target.
 *
 * @attr {string} for - Id of the target element, looked up in the same root.
 * @attr {'browser' | 'apple'} edit-menu - Global only (`configure({ editMenu })`). On the element it is ignored with a warning. `browser` (default): inert. `apple`: this menu.
 * @attr {string} [cut-label=Cut] - Label of the built-in Cut item.
 * @attr {string} [copy-label=Copy] - Label of the built-in Copy item.
 * @attr {string} [paste-label=Paste] - Label of the built-in Paste item.
 * @attr {string} [select-all-label=Select All] - Label of the built-in Select All item.
 * @attr {string} [more-label=More] - Accessible name of the chevron item that expands the iOS bar.
 * @attr {string} label - The accessible name of the menu. Without it the target names the menu.
 * @attr {string} glass-level - Glass level (setting). Default `regular`.
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Glass method (setting).
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 */
export class GlassEditMenu extends GlassMenu {
  static override tagName = 'glass-edit-menu';

  /** An edit menu shows only what applies: disabled items of the app are hidden, and no shortcuts are shown (HIG, P19). */
  protected static override hideDisabledItems = true;
  protected static override hideShortcuts = true;

  static override styles = [...popoverBaseStyles, menuStyles, editMenuStyles];

  /** Id of the target element, looked up in the same root as this element. */
  @property({ attribute: 'for' })
  accessor htmlFor = '';

  /** Label of the Cut item. */
  @property({ attribute: 'cut-label' })
  accessor cutLabel = 'Cut';

  /** Label of the Copy item. */
  @property({ attribute: 'copy-label' })
  accessor copyLabel = 'Copy';

  /** Label of the Paste item. */
  @property({ attribute: 'paste-label' })
  accessor pasteLabel = 'Paste';

  /** Label of the Select All item. */
  @property({ attribute: 'select-all-label' })
  accessor selectAllLabel = 'Select All';

  /** Accessible name of the chevron item of the iOS bar. */
  @property({ attribute: 'more-label' })
  accessor moreLabel = 'More';

  /** Finds the target and opens on `contextmenu` and the context keys. No long press and no protection: the text must stay selectable. */
  readonly #triggerBinding = new MenuTrigger(this, {
    htmlFor: () => this.htmlFor,
    longPress: false,
    protect: false,
    canOpen: (_trigger, reason) => this.#canOpen(reason),
    onOpen: (open) => this.#open(open),
  });

  /** The built-in items, created when the menu connects. */
  #items: Record<BuiltinKind | 'more', HTMLElement> | null = null;
  /** What the target looked like when the menu opened, for the relevance of the items, the actions and the focus return. */
  #saved: Snapshot | null = null;
  /** The built-in item that was clicked, with its click, until the menu has closed. The default action runs then, if the click was not cancelled. */
  #pending: { kind: BuiltinKind; event: Event } | null = null;
  #expanded = false;
  #listening = false;
  #lastPointer = '';
  #settleTimer: ReturnType<typeof setTimeout> | undefined;
  #quietUntil = 0;

  override connectedCallback(): void {
    super.connectedCallback();
    this.#ensureItems();
    this.addEventListener('click', this.#onClick, true);
    this.addEventListener('beforetoggle', this.#onBeforeToggle);
    this.addEventListener('toggle', this.#onToggle);
    this.#sync();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener('click', this.#onClick, true);
    this.removeEventListener('beforetoggle', this.#onBeforeToggle);
    this.removeEventListener('toggle', this.#onToggle);
    this.#triggerBinding.disconnect();
    this.#listen(false);
    clearTimeout(this.#settleTimer);
    this.#saved = null;
    this.#pending = null;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.#syncLabels();
    if (changed.has('htmlFor') && this.#on()) {
      this.#triggerBinding.bind();
      this.#listen(this.#triggerBinding.element !== null);
    }
  }

  /** A change of the global `editMenu` setting attaches or removes every listener. */
  protected override configChanged(): void {
    super.configChanged();
    this.#sync();
  }

  /** The bar is a capsule: the glass surface takes the `capsule` radius while it shows. */
  protected override surfaceRadius(): 'menu' {
    return (this.hasCustomState('bar') ? 'capsule' : 'menu') as 'menu';
  }

  /** The bar of iOS opens above the selection; the macOS menu below the pointer. */
  protected override effectivePlacement(): GlassPopoverPlacement {
    return this.resolvedPlatform === 'ios' ? 'top' : super.effectivePlacement();
  }

  /** The bar is a row, the expanded menu is a list. */
  protected override get menuOrientation(): 'vertical' | 'horizontal' {
    return this.hasCustomState('bar') ? 'horizontal' : 'vertical';
  }

  /**
   * Hook for hiding the native callout of iOS Safari (cut, copy, paste above the selection) while this menu shows (S19-9). Not built: it
   * is called before every touch open and does nothing.
   */
  protected suppressNativeCallout(): void {}

  /** The element that the menu belongs to, or `null`. */
  get target(): HTMLElement | null {
    const root = this.getRootNode() as Document | ShadowRoot;
    const found = this.htmlFor && 'getElementById' in root ? root.getElementById(this.htmlFor) : null;
    return found;
  }

  // Setting

  /** True when the setting says `apple` and the element is in a page. */
  #on(): boolean {
    return this.isConnected && resolveSetting(this, 'editMenu') === 'apple';
  }

  /** `browser`: no listener at all. `apple`: the trigger and the page listeners. */
  #sync(): void {
    if (!this.isConnected) return;
    if (this.#on()) {
      this.#triggerBinding.connect();
      this.#listen(this.#triggerBinding.element !== null);
    } else {
      this.#triggerBinding.disconnect();
      this.#listen(false);
      clearTimeout(this.#settleTimer);
    }
  }

  /** The page listeners for a touch selection. The `selectionchange` one lives only while the target is bound and the setting is `apple`. */
  #listen(on: boolean): void {
    if (on === this.#listening) return;
    this.#listening = on;
    const method = on ? 'addEventListener' : 'removeEventListener';
    document[method]('pointerdown', this.#onPointerDown, true);
    document[method]('pointerup', this.#onPointerUp, true);
    document[method]('selectionchange', this.#onSelectionChange, true);
  }

  // Items

  #ensureItems(): void {
    if (!this.#items) {
      const make = (kind: string): HTMLElement => {
        const item = document.createElement('glass-menu-item');
        item.setAttribute('data-glass-builtin', kind);
        item.hidden = true;
        return item;
      };
      const more = make('more');
      const icon = document.createElement('glass-tabler-icon') as GlassTablerIcon;
      icon.setAttribute('aria-hidden', 'true');
      icon.icon = tablerChevronRight;
      more.append(icon);
      this.#items = { cut: make('cut'), copy: make('copy'), paste: make('paste'), 'select-all': make('select-all'), more };
    }
    this.#placeItems();
    this.#syncLabels();
  }

  /** The built-in items first, the chevron last, whatever the parser or the app added in between. */
  #placeItems(): void {
    const items = this.#items;
    if (!items) return;
    const first = [items.cut, items.copy, items.paste, items['select-all']];
    if (first.some((item, index) => this.children[index] !== item)) this.prepend(...first);
    if (this.lastElementChild !== items.more) this.append(items.more);
  }

  #syncLabels(): void {
    const items = this.#items;
    if (!items) return;
    const labels: [HTMLElement, string][] = [
      [items.cut, this.cutLabel],
      [items.copy, this.copyLabel],
      [items.paste, this.pasteLabel],
      [items['select-all'], this.selectAllLabel],
    ];
    for (const [item, text] of labels) if (item.textContent !== text) item.textContent = text;
    items.more.setAttribute('aria-label', this.moreLabel);
  }

  /** Shows the items that apply to the selection (and the chevron on the bar) and hides the others. */
  #syncVisibility(snapshot: Snapshot | null): void {
    const items = this.#items;
    if (!items) return;
    const pasteApi = typeof navigator.clipboard?.readText === 'function';
    items.cut.hidden = !(snapshot && snapshot.editable && !snapshot.collapsed);
    items.copy.hidden = !(snapshot && !snapshot.collapsed);
    items.paste.hidden = !(snapshot && snapshot.editable && pasteApi);
    items['select-all'].hidden = !(snapshot && !snapshot.everything);
    items.more.hidden = !this.hasCustomState('bar');
  }

  #hasVisibleItems(snapshot: Snapshot): boolean {
    this.#placeItems();
    const previous = this.hasCustomState('bar');
    this.#syncVisibility(snapshot);
    // The chevron does not count as an item of its own.
    const visible = [...this.children].some((child) => child instanceof HTMLElement && !child.hidden && child !== this.#items?.more);
    this.#items!.more.hidden = !previous;
    return visible;
  }

  // Selection

  #read(target: HTMLElement): Snapshot {
    const control = controlOf(target);
    const rect = target.getBoundingClientRect();
    if (control) {
      const start = control.selectionStart ?? 0;
      const end = control.selectionEnd ?? start;
      const length = control.value.length;
      return {
        control,
        start,
        end,
        direction: control.selectionDirection ?? 'none',
        range: null,
        editable: !control.readOnly && !control.disabled,
        collapsed: start === end,
        everything: length === 0 || (start === 0 && end === length),
        rect,
      };
    }
    const selection = target.ownerDocument.getSelection();
    const live = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
    const range = live && target.contains(live.commonAncestorContainer) ? live.cloneRange() : null;
    const collapsed = !range || range.collapsed;
    const full = target.ownerDocument.createRange();
    full.selectNodeContents(target);
    const everything =
      full.collapsed ||
      (range !== null &&
        range.compareBoundaryPoints(Range.START_TO_START, full) <= 0 &&
        range.compareBoundaryPoints(Range.END_TO_END, full) >= 0);
    const selected = range && !collapsed ? range.getBoundingClientRect() : null;
    return {
      control: null,
      start: 0,
      end: 0,
      direction: 'none',
      range,
      editable: target.isContentEditable,
      collapsed,
      everything,
      rect: selected && (selected.width > 0 || selected.height > 0) ? selected : rect,
    };
  }

  /** Puts the saved selection back when focus or a click moved it. */
  #restoreSelection(snapshot: Snapshot): void {
    if (snapshot.control) {
      const control = snapshot.control;
      if (control.selectionStart === snapshot.start && control.selectionEnd === snapshot.end) return;
      try {
        control.setSelectionRange(snapshot.start, snapshot.end, snapshot.direction);
      } catch {
        // The control left the page: nothing to restore.
      }
    } else if (snapshot.range) {
      const selection = snapshot.range.startContainer.ownerDocument?.getSelection();
      if (!selection) return;
      const live = selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
      if (live && live.compareBoundaryPoints(Range.START_TO_START, snapshot.range) === 0 && live.compareBoundaryPoints(Range.END_TO_END, snapshot.range) === 0) return;
      selection.removeAllRanges();
      selection.addRange(snapshot.range.cloneRange());    }
  }

  /** Focus goes to the element that holds the text, when it can take it, and the selection comes back. */
  #focusTarget(target: HTMLElement, snapshot: Snapshot): void {
    const element = snapshot.control ?? target;
    if (snapshot.control || element.isContentEditable || element.hasAttribute('tabindex')) element.focus({ preventScroll: true });
    this.#restoreSelection(snapshot);
  }

  // Opening

  /** Pointer: a selection or an editable target. The keyboard: anything that has an item. */
  #canOpen(reason: MenuTriggerReason): boolean {
    if (!this.#on() || this.matches(':popover-open')) return false;
    const target = this.target;
    if (!target) return false;
    const snapshot = this.#read(target);
    if (reason === 'pointer') return (snapshot.editable || !snapshot.collapsed) && this.#hasVisibleItems(snapshot);
    return this.#hasVisibleItems(snapshot);
  }

  /** A `contextmenu` or a context key. The bar (iOS) opens over the selection, the macOS menu at the pointer (a key: over the selection). */
  #open({ trigger, reason, x, y }: MenuTriggerOpen): void {
    const snapshot = this.#read(trigger);
    const at = reason === 'pointer' && this.resolvedPlatform !== 'ios' ? { x, y } : snapshot.rect;
    this.#show(trigger, at);
  }

  /** Opens a touch selection: the bar over it, and focus stays where it is (the selection and the keyboard of the page stay). */
  #openTouch(target: HTMLElement): void {
    if (this.matches(':popover-open')) return;
    const snapshot = this.#read(target);
    if (snapshot.collapsed || !this.#hasVisibleItems(snapshot)) return;
    this.suppressNativeCallout();
    this._focusOnOpen = false;
    this.#show(target, snapshot.rect);
    // A menu that did not open must not leave the flag for a later open.
    if (!this.matches(':popover-open')) this._focusOnOpen = true;
  }

  #show(target: HTMLElement, at: { x: number; y: number } | DOMRectReadOnly): void {
    try {
      this.showPopoverAt(at, { source: target });
    } catch {
      // Not connected, or the browser has no popover: nothing to open.
      this._focusOnOpen = true;
    }
  }

  /** The target, the bar or the list and the relevant items are decided at every open, whoever opens the popover (the page can call `showPopover` too). */
  readonly #onBeforeToggle = (event: Event): void => {
    const toggle = event as Event & { newState?: string };
    if (toggle.newState !== 'open') return;
    const target = this.target;
    this.#saved = target ? this.#read(target) : null;
    this.#pending = null;
    this.#expanded = false;
    this.#placeItems();
    this.setCustomState('bar', this.resolvedPlatform === 'ios');
    this.#syncVisibility(this.#saved);
    this.requestUpdate();
  };

  readonly #onToggle = (event: Event): void => {
    const toggle = event as Event & { newState?: string };
    this.#quietUntil = performance.now() + QUIET_AFTER_CLOSE_MS;
    if (toggle.newState !== 'closed') return;
    const saved = this.#saved;
    const pending = this.#pending;
    this.#saved = null;
    this.#pending = null;
    this.setCustomState('bar', false);
    this.#expanded = false;
    const target = this.target;
    if (!saved || !target) return;
    if (pending) {
      // The click is done by now: every listener of the app has run, so `defaultPrevented` is final.
      if (!pending.event.defaultPrevented) void this.#run(pending.kind, target, saved);
      return;
    }
    // Esc, Tab or a dismiss: the selection stays. Focus goes back only when it was in the menu (or nowhere); the menu core may have
    // returned it to the target already, which in WebKit drops a document selection, so the range comes back in every case.
    const active = document.activeElement;
    if (!active || active === document.body || this.contains(active)) this.#focusTarget(target, saved);
    else if (active === target || active === saved.control) this.#restoreSelection(saved);
    // The browser's own focus return (to the invoker, after this event) can collapse a document selection again.
    requestAnimationFrame(() => {
      if (!this.matches(':popover-open') && !saved.control && document.activeElement === target) this.#restoreSelection(saved);
    });
  };

  // Clicks and actions

  /** Capture: the chevron expands the bar and stops the click, so the item does not close the menu. Any other built-in item is the pending action. */
  readonly #onClick = (event: Event): void => {
    const item = event.composedPath().find((node): node is HTMLElement => node instanceof HTMLElement && node.parentElement === this && node.hasAttribute('data-glass-builtin'));
    if (!item) return;
    const kind = item.getAttribute('data-glass-builtin');
    if (kind === 'more') {
      event.stopPropagation();
      event.preventDefault();
      this.#expand();
    } else {
      this.#pending = { kind: kind as BuiltinKind, event };
    }
  };

  /** The bar becomes the vertical menu with every item. */
  #expand(): void {
    if (this.#expanded) return;
    this.#expanded = true;
    this.setCustomState('bar', false);
    if (this.#items) this.#items.more.hidden = true;
    this.requestUpdate();
    void this.updateComplete.then(() => this._focusFirst());
  }

  async #run(kind: BuiltinKind, target: HTMLElement, snapshot: Snapshot): Promise<void> {
    this.#focusTarget(target, snapshot);
    const control = snapshot.control;
    const text = (): string => (control ? control.value.slice(control.selectionStart ?? 0, control.selectionEnd ?? 0) : (snapshot.range?.toString() ?? ''));
    try {
      if (kind === 'copy') {
        await this.#writeClipboard(text());
      } else if (kind === 'cut') {
        if (exec('cut')) return;
        // No `execCommand` (or it refused): the clipboard and a deletion, which is not on the undo stack of every engine.
        await this.#writeClipboard(text());
        if (control) {
          control.setRangeText('', control.selectionStart ?? 0, control.selectionEnd ?? 0, 'end');
          control.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteByCut' }));
        } else {
          exec('delete');
        }
      } else if (kind === 'paste') {
        const pasted = await navigator.clipboard.readText();
        if (!pasted) return;
        // The prompt of the browser can take focus away.
        this.#focusTarget(target, snapshot);
        if (exec('insertText', pasted)) return;
        if (control) {
          control.setRangeText(pasted, control.selectionStart ?? 0, control.selectionEnd ?? 0, 'end');
          control.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste', data: pasted }));
        }
      } else if (control) {
        control.select();
      } else {
        target.ownerDocument.getSelection()?.selectAllChildren(target);
      }
    } catch {
      // A refused clipboard (no permission, no gesture): the item did what the browser allowed.
    }
  }

  async #writeClipboard(text: string): Promise<void> {
    if (typeof navigator.clipboard?.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        return;
      } catch {
        // Refused: the older command may still work in this gesture.
      }
    }
    exec('copy');
  }

  // Touch selection (iOS)

  #inTarget(event: Event): HTMLElement | null {
    const bound = this.#triggerBinding.element;
    return bound && event.composedPath().includes(bound) ? bound : null;
  }

  readonly #onPointerDown = (event: Event): void => {
    this.#lastPointer = (event as PointerEvent).pointerType;
  };

  /** A touch or pen release with a selection opens the bar. After a task: the release itself must not light dismiss the new popover. */
  readonly #onPointerUp = (event: Event): void => {
    const pointerType = (event as PointerEvent).pointerType;
    if (pointerType === 'mouse' || this.resolvedPlatform !== 'ios') return;
    const target = this.#inTarget(event);
    if (!target) return;
    setTimeout(() => {
      if (this.#on() && target.isConnected) this.#openTouch(target);
    }, 0);
  };

  /** A selection that rested for 300 ms (the handles of iOS move it without any pointer event on the target). */
  readonly #onSelectionChange = (): void => {
    clearTimeout(this.#settleTimer);
    if (this.resolvedPlatform !== 'ios' || this.#lastPointer === 'mouse' || this.#lastPointer === '') return;
    if (performance.now() < this.#quietUntil || this.matches(':popover-open')) return;
    this.#settleTimer = setTimeout(() => {
      const target = this.#triggerBinding.element;
      if (this.#on() && target?.isConnected) this.#openTouch(target);
    }, SELECTION_SETTLE_MS);
  };
}
