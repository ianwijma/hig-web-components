import type { PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { popoverBaseStyles, type GlassPopoverPlacement } from '../../bases/popover-base';
import { resolveSetting } from '../../config/resolve';
import { tablerChevronRight } from '../../icons/tabler';
import { MENU_OWNER_SELECTOR } from '../../interaction/menu-owner';
import { MenuTrigger, type MenuTriggerOpen, type MenuTriggerReason } from '../../interaction/menu-trigger';
import { GlassMenu } from '../menu/menu';
import { menuStyles } from '../menu/menu.styles';
import type { GlassTablerIcon } from '../tabler-icon/tabler-icon';
import { editMenuStyles } from './edit-menu.styles';

/** How long a touch selection must rest before the bar opens (after the last `selectionchange`). PROVISIONAL (S19-8, no kit source). */
const SELECTION_SETTLE_MS = 300;

/** After a close the bar ignores `selectionchange` for this long: a restored range changes the selection. */
const QUIET_AFTER_CLOSE_MS = 600;

/** The elements that can hold their own text selection (a text control, a `contenteditable`, or a glass wrapper of a text control). */
const FIELDS = 'input, textarea, [contenteditable], glass-text-field, glass-text-view';

type TextControl = HTMLInputElement | HTMLTextAreaElement;

/** What the menu knows about the selection of its target at the moment it opens. */
interface Snapshot {
  /** The element the selection is read from: the `for` target, a field on the page, or the document element. */
  readonly scope: HTMLElement;
  /** The text control that holds the selection (the scope, or the control inside a `glass-text-field`), or `null` for a document selection. */
  readonly control: TextControl | null;
  readonly start: number;
  readonly end: number;
  readonly direction: 'forward' | 'backward' | 'none';
  /** A copy of the document selection inside the scope, or `null`. */
  readonly range: Range | null;
  /** Text can be changed: a writable control, or a `contenteditable` scope. */
  readonly editable: boolean;
  readonly collapsed: boolean;
  /** Where the bar sits: the selection (a document selection) or the box of the scope (a control gives no rectangle of its text). */
  readonly rect: DOMRect;
}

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

/**
 * An edit menu (C4-08): the menu of an iOS or macOS text selection. It shows and positions a menu for a selection; it has no items of its
 * own. The app supplies every `glass-menu-item` and handles its clicks (cut, copy, translate, look up ...). It extends `GlassMenu` (S10,
 * S46-l), so it is a `popover` with `role="menu"` content, and the keys, motion and glass (`regular`) are the menu's. It fires no event of
 * its own: the native `beforetoggle` and `toggle` report the open, and the items report a native `click`.
 *
 * Setting `editMenu` (global only, `configure({ editMenu })`): `browser` (default) makes the element inert. It adds no listener, it
 * never opens and the browser's own selection menu shows. `apple` turns it on. A change applies live: the listeners are attached or
 * removed. An `edit-menu` attribute on the element (or on an area) is ignored, with a warning in development builds (the global-only rule).
 *
 * Target (S19-7): with `for` set (the id of an element in the same root as this one, found again when it is added or replaced), only a
 * selection inside that element opens the menu. It is a `textarea`, an `input` with a text selection, a `contenteditable` element, a
 * piece of static text, or a `glass-text-field` or `glass-text-view` (the menu reaches the `input` or `textarea` in their shadow root,
 * through `nativeControl` or the first control it finds there). Any other custom element that keeps its text control in a closed shadow
 * root is not supported: the selection of a closed root cannot be read. Without `for` the menu is page-wide: any selection in the
 * document opens it (text anywhere, and the selection of a text field, textarea or `contenteditable` on the page). A selection outside
 * the `for` target never opens it.
 *
 * Items (S19-8): the app puts every item in the default slot and handles its `click`. The element only shows and positions the menu.
 * There is no Cut, Copy, Paste or Select All code, no clipboard access and no label attribute for items. A menu with no visible, enabled
 * item does not open, and then it leaves the browser's menu alone (`contextmenu` is not cancelled). Disabled items are hidden and no
 * shortcuts are shown when it does open. A click on an item closes the menu (the menu core).
 *
 * iOS (the resolved `platform`): a horizontal glass capsule above the selection (232 x 44 at least, the kit). It opens when a touch
 * selection settles: on `pointerup` of a touch or pen pointer with a selection, or when `selectionchange` has been quiet for 300 ms
 * (provisional) after a touch. It does not take focus then, so the keyboard and the selection stay. The Left and Right arrows move
 * through the items (`aria-orientation="horizontal"`). A trailing chevron item (named by `more-label`) is part of the look of the bar: it
 * turns the bar into the vertical menu with the same items as a list, which is the way to reach items that do not fit the row. The
 * ContextMenu key, Shift+F10 and the `contextmenu` event open the bar too. The anchor is the rectangle of a document selection, or the box
 * of the control for an `input` or `textarea` (the rectangle of text in a control is not available).
 *
 * macOS: the vertical menu opens at the pointer on a right click when there is a selection or the target is an editable field (with
 * `for`: inside the target). It does not open for a click on static text without a selection (the browser menu stays).
 *
 * Keyboard: Shift+F10 or the ContextMenu key opens the menu with the first item focused: on the `for` target, or page-wide on a field or
 * a selection. Esc closes it and returns focus to the target with the selection kept (a text control gets its range back when focus had
 * moved). Tab closes it.
 *
 * iOS Safari (S19-9): the menu shows there too. The system callout of iOS Safari is not hidden, so both can show together. This is a
 * known limit.
 *
 * Server rendering: before the tag is defined the items are plain text on the page. Hide them until then with
 * `glass-edit-menu:not(:defined) { display: none; }` in the page's CSS.
 *
 * @example
 * // <textarea id="note"></textarea>
 * // <glass-edit-menu for="note"><glass-menu-item id="copy">Copy</glass-menu-item></glass-edit-menu>
 * // configure({ editMenu: 'apple' });
 * // copy.addEventListener('click', () => navigator.clipboard.writeText(getSelection().toString()));
 *
 * @summary The menu of a text selection: a bar above the selection on iOS, a menu at the pointer on macOS. The app supplies the items.
 *
 * @tagname glass-edit-menu
 *
 * @slot - The items of the app (`glass-menu-item`, `glass-menu-section`).
 * @csspart surface - The glass surface behind the items.
 * @csspart body - The padded content box.
 * @csspart menu - The `role="menu"` box that holds the items.
 * @csspart panel - The box round the surface and the body.
 * @cssstate bar - The menu is the horizontal iOS bar (not expanded).
 * @cssstate submenu - The menu is the submenu of an item.
 * @cssstate covered - A submenu of this menu is open (iOS dims this menu behind it).
 * @cssstate has-toggle - A checkbox or radio item is in the menu.
 * @fires beforetoggle - Before it opens or closes. Native `ToggleEvent`; `source` is the element that asked for it.
 * @fires toggle - After it opened or closed. Native `ToggleEvent`; `source` is the element that asked for it.
 *
 * @attr {string} for - Id of the target element, looked up in the same root. Without it the menu is page-wide.
 * @attr {'browser' | 'apple'} edit-menu - Global only (`configure({ editMenu })`). On the element it is ignored with a warning. `browser` (default): inert. `apple`: this menu.
 * @attr {string} [more-label=More] - Accessible name of the chevron item that expands the iOS bar (it labels our own control, not an item of the app).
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

  /** Id of the target element, looked up in the same root as this element. Unset: the whole page. */
  @property({ attribute: 'for' })
  accessor htmlFor = '';

  /** Accessible name of the chevron item of the iOS bar. */
  @property({ attribute: 'more-label' })
  accessor moreLabel = 'More';

  /** Finds the `for` target and opens on `contextmenu` and the context keys. No long press and no protection: the text must stay selectable. */
  readonly #triggerBinding = new MenuTrigger(this, {
    htmlFor: () => this.htmlFor,
    longPress: false,
    protect: false,
    canOpen: (trigger, reason) => this.#canOpen(trigger, reason),
    onOpen: (open) => this.#open(open),
  });

  /** The chevron item of the iOS bar: the only item this element creates. */
  #more: HTMLElement | null = null;
  /** What the target looked like when the menu opened, for the focus return. */
  #saved: Snapshot | null = null;
  /** The scope the open that is under way was asked for. */
  #scope: HTMLElement | null = null;
  #expanded = false;
  #listening = false;
  #lastPointer = '';
  #settleTimer: ReturnType<typeof setTimeout> | undefined;
  #quietUntil = 0;
  /** The invoker of the open: the menu core gives focus back to it. */
  #source: HTMLElement | null = null;
  /** An item of the app was activated during this open: the selection is the app's now. */
  #activated = false;
  /** The last press was outside the open menu: it light dismisses it, and it must not open it again. */
  #outsidePress = false;
  /** Focus was in the menu when it began to close. */
  #focusInside = false;
  /** Attaches the listeners when the `for` target comes (or goes) later. */
  readonly #targetObserver = new MutationObserver(() => {
    this.#triggerBinding.bind();
    this.#listen(this.#wantsListeners());
  });

  override connectedCallback(): void {
    super.connectedCallback();
    this.#ensureMore();
    this.addEventListener('click', this.#onClick, true);
    this.addEventListener('beforetoggle', this.#onBeforeToggle);
    this.addEventListener('toggle', this.#onToggle);
    this.addEventListener('contextmenu', this.#onContextMenuWhileOpen);
    this.#sync();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener('click', this.#onClick, true);
    this.removeEventListener('beforetoggle', this.#onBeforeToggle);
    this.removeEventListener('toggle', this.#onToggle);
    this.removeEventListener('contextmenu', this.#onContextMenuWhileOpen);
    this.#triggerBinding.disconnect();
    this.#targetObserver.disconnect();
    this.#listen(false);
    clearTimeout(this.#settleTimer);
    this.#saved = null;
    this.#scope = null;
    this.#source = null;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.#more?.setAttribute('aria-label', this.moreLabel);
    if (changed.has('htmlFor') && this.#on()) {
      this.#triggerBinding.bind();
      this.#listen(this.#wantsListeners());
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

  /** The element `for` names, or `null` (also when `for` is not set: the menu is page-wide then). */
  get target(): HTMLElement | null {
    const root = this.getRootNode() as Document | ShadowRoot;
    return this.htmlFor && 'getElementById' in root ? root.getElementById(this.htmlFor) : null;
  }

  // Setting

  /** True when the setting says `apple` and the element is in a page. */
  #on(): boolean {
    return this.isConnected && resolveSetting(this, 'editMenu') === 'apple';
  }

  /** The page listeners are needed when the menu is page-wide, or when `for` names an element that exists. */
  #wantsListeners(): boolean {
    return !this.htmlFor || this.#triggerBinding.element !== null;
  }

  /** `browser`: no listener at all. `apple`: the trigger and the page listeners. */
  #sync(): void {
    if (!this.isConnected) return;
    if (this.#on()) {
      this.#triggerBinding.connect();
      this.#targetObserver.observe(this.getRootNode(), { childList: true, subtree: true, attributes: true, attributeFilter: ['id'] });
      this.#listen(this.#wantsListeners());
    } else {
      this.#triggerBinding.disconnect();
      this.#targetObserver.disconnect();
      this.#listen(false);
      clearTimeout(this.#settleTimer);
    }
  }

  /**
   * The page listeners. The touch ones (and `selectionchange`, which lives only while the setting is `apple`) serve a touch selection;
   * the `contextmenu` and key ones serve the page-wide menu (with `for` the trigger helper owns those two).
   */
  #listen(on: boolean): void {
    if (on === this.#listening) return;
    this.#listening = on;
    const method = on ? 'addEventListener' : 'removeEventListener';
    document[method]('pointerdown', this.#onPointerDown, true);
    document[method]('pointerup', this.#onPointerUp, true);
    document[method]('selectionchange', this.#onSelectionChange, true);
    document[method]('contextmenu', this.#onPageContextMenu);
    document[method]('keydown', this.#onPageKeyDown);
  }

  // The chevron

  #ensureMore(): void {
    if (!this.#more) {
      const more = document.createElement('glass-menu-item');
      more.hidden = true;
      const icon = document.createElement('glass-tabler-icon') as GlassTablerIcon;
      icon.setAttribute('aria-hidden', 'true');
      icon.icon = tablerChevronRight;
      more.append(icon);
      more.setAttribute('aria-label', this.moreLabel);
      this.#more = more;
    }
    this.#placeMore();
  }

  /** The chevron is the last item, whatever the parser or the app added after it. */
  #placeMore(): void {
    if (this.#more && this.lastElementChild !== this.#more) this.append(this.#more);
  }

  /** The chevron shows on the bar only. */
  #syncMore(): void {
    if (this.#more) this.#more.hidden = !this.hasCustomState('bar');
  }

  /** The app has an item that is visible and enabled (the chevron is not one). */
  #hasVisibleItems(): boolean {
    return [...this.querySelectorAll<HTMLElement>('glass-menu-item')].some(
      (item) => item !== this.#more && item.closest(MENU_OWNER_SELECTOR) === this && !item.hidden && !item.hasAttribute('disabled') && !(item as { disabled?: boolean }).disabled,
    );
  }

  // Target

  /**
   * The element the selection is read from. With `for`: that element only (`null` while it does not exist). Page-wide: the field the
   * hint is in (the element that was hit, else the focused one), else the document element, whose selection is any text on the page.
   */
  #scopeFor(hint: Element | null): HTMLElement | null {
    if (this.htmlFor) return this.target;
    const root = this.getRootNode() as Document | ShadowRoot;
    const candidate = hint ?? root.activeElement;
    const field = candidate?.closest<HTMLElement>(FIELDS) ?? null;
    if (field && (controlOf(field) || field.isContentEditable)) return field;
    return this.ownerDocument.documentElement;
  }

  // Selection

  #read(scope: HTMLElement): Snapshot {
    const control = controlOf(scope);
    const rect = scope.getBoundingClientRect();
    if (control) {
      const start = control.selectionStart ?? 0;
      const end = control.selectionEnd ?? start;
      return {
        scope,
        control,
        start,
        end,
        direction: control.selectionDirection ?? 'none',
        range: null,
        editable: !control.readOnly && !control.disabled,
        collapsed: start === end,
        rect,
      };
    }
    const selection = scope.ownerDocument.getSelection();
    const live = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
    const range = live && scope.contains(live.commonAncestorContainer) ? live.cloneRange() : null;
    const collapsed = !range || range.collapsed;
    const selected = range && !collapsed ? range.getBoundingClientRect() : null;
    return {
      scope,
      control: null,
      start: 0,
      end: 0,
      direction: 'none',
      range,
      editable: scope.isContentEditable,
      collapsed,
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
      selection.addRange(snapshot.range.cloneRange());
    }
  }

  /** Focus goes to the element that holds the text, when it can take it, and the selection comes back. */
  #focusScope(snapshot: Snapshot): void {
    const element = snapshot.control ?? snapshot.scope;
    if (snapshot.control || element.isContentEditable || element.hasAttribute('tabindex')) element.focus({ preventScroll: true });
    this.#restoreSelection(snapshot);
  }

  // Opening

  /**
   * Whether a menu for `hint` opens now: it must have a visible enabled item. A pointer open (and every open of a page-wide menu) also
   * needs a selection or an editable field. With `for` a key opens it for any state of the target.
   */
  #canOpen(hint: Element | null, reason: MenuTriggerReason): boolean {
    if (!this.#on() || this.matches(':popover-open')) return false;
    const scope = this.#scopeFor(hint);
    if (!scope) return false;
    if (reason === 'pointer' || !this.htmlFor) {
      const snapshot = this.#read(scope);
      if (!snapshot.editable && snapshot.collapsed) return false;
    }
    return this.#hasVisibleItems();
  }

  /** A `contextmenu` or a context key. The bar (iOS) opens over the selection, the macOS menu at the pointer (a key: over the selection). */
  #open({ trigger, reason, x, y }: MenuTriggerOpen): void {
    const scope = this.#scopeFor(trigger);
    if (!scope) return;
    const snapshot = this.#read(scope);
    const at = reason === 'pointer' && this.resolvedPlatform !== 'ios' ? { x, y } : snapshot.rect;
    this.#show(trigger, at, scope);
  }

  /** Opens a touch selection: the bar over it, and focus stays where it is (the selection and the keyboard of the page stay). */
  #openTouch(scope: HTMLElement): void {
    if (this.matches(':popover-open')) return;
    const snapshot = this.#read(scope);
    if (snapshot.collapsed || !this.#hasVisibleItems()) return;
    this._focusOnOpen = false;
    this.#show(scope, snapshot.rect, scope);
    // A menu that did not open must not leave the flag for a later open.
    if (!this.matches(':popover-open')) this._focusOnOpen = true;
  }

  #show(source: HTMLElement, at: { x: number; y: number } | DOMRectReadOnly, scope: HTMLElement): void {
    this.#scope = scope;
    this.#source = source;
    try {
      this.showPopoverAt(at, { source });
    } catch {
      // Not connected, or the browser has no popover: nothing to open.
      this._focusOnOpen = true;
    }
    if (!this.matches(':popover-open')) this.#scope = null;
  }

  /** The target and the bar or the list are decided at every open, whoever opens the popover (the page can call `showPopover` too). */
  readonly #onBeforeToggle = (event: Event): void => {
    const toggle = event as Event & { newState?: string };
    if (toggle.newState !== 'open') {
      // Read now: the menu core and the browser move focus before `toggle`.
      this.#focusInside = this.contains(document.activeElement);
      return;
    }
    const scope = this.#scope ?? this.#scopeFor(null);
    this.#saved = scope ? this.#read(scope) : null;
    this.#activated = false;
    this.#outsidePress = false;
    this.#expanded = false;
    this.#placeMore();
    this.setCustomState('bar', this.resolvedPlatform === 'ios');
    this.#syncMore();
    this.requestUpdate();
  };

  readonly #onToggle = (event: Event): void => {
    const toggle = event as Event & { newState?: string };
    this.#quietUntil = performance.now() + QUIET_AFTER_CLOSE_MS;
    if (toggle.newState !== 'closed') return;
    const saved = this.#saved;
    const source = this.#source;
    this.#saved = null;
    this.#scope = null;
    this.#source = null;
    this.setCustomState('bar', false);
    this.#expanded = false;
    // The selection comes back only for a close from inside the menu (Esc). Not after an item (the app may have changed the text or the
    // selection) and not after a light dismiss (the user is somewhere else now).
    if (!saved || this.#activated || this.#outsidePress || !this.#focusInside) return;
    // Focus that moved on (Tab) stays where it is.
    const stayed = (): boolean => {
      const active = document.activeElement;
      return !active || active === document.body || this.contains(active) || active === source || active === saved.scope || active === saved.control;
    };
    if (!stayed()) return;
    // The menu core may have returned focus to the target already, which in WebKit drops a document selection.
    const active = document.activeElement;
    if (!active || active === document.body || this.contains(active)) this.#focusScope(saved);
    else this.#restoreSelection(saved);
    // The browser's own focus return (to the invoker, after this event) can collapse a document selection again.
    requestAnimationFrame(() => {
      if (!this.matches(':popover-open') && saved.range && stayed()) this.#restoreSelection(saved);
    });
  };

  /** The browser's menu is not wanted over the open menu (a right click on an item, or on its backdrop). */
  readonly #onContextMenuWhileOpen = (event: Event): void => {
    if (this.matches(':popover-open')) event.preventDefault();
  };

  // Item clicks

  /**
   * Capture, so before the handlers of the app. An item of the app is noted as activated (a submenu parent only opens its submenu). The
   * chevron expands the bar and stops the click, so the item does not close the menu.
   */
  readonly #onClick = (event: Event): void => {
    const path = event.composedPath();
    if (!this.#more || !path.includes(this.#more)) {
      const item = path.find((node): node is HTMLElement => node instanceof HTMLElement && node.localName === 'glass-menu-item');
      if (item && !item.hasAttribute('disabled') && !item.querySelector(':scope > glass-menu')) this.#activated = true;
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    this.#expand();
  };

  /** The bar becomes the vertical menu with every item. */
  #expand(): void {
    if (this.#expanded) return;
    this.#expanded = true;
    this.setCustomState('bar', false);
    if (this.#more) this.#more.hidden = true;
    this.requestUpdate();
    void this.updateComplete.then(() => this._focusFirst());
  }

  // Page-wide open (no `for`)

  /** A right click anywhere on the page. With `for` the trigger helper does this. */
  readonly #onPageContextMenu = (event: Event): void => {
    if (this.htmlFor || event.defaultPrevented || !this.#on()) return;
    const hit = event.target instanceof HTMLElement ? event.target : null;
    if (!hit || !this.#canOpen(hit, 'pointer')) return;
    event.preventDefault();
    const mouse = event as MouseEvent;
    this.#open({ trigger: hit, reason: 'pointer', x: mouse.clientX, y: mouse.clientY });
    // The release of the right click must not dismiss the menu it opened (S46-p).
    if (event instanceof PointerEvent && this.matches(':popover-open')) {
      try {
        this.setPointerCapture(event.pointerId);
      } catch {
        // The pointer is already gone.
      }
    }
  };

  /** The ContextMenu key and Shift+F10 anywhere on the page. With `for` the trigger helper does this. */
  readonly #onPageKeyDown = (event: Event): void => {
    const key = event as KeyboardEvent;
    if (this.htmlFor || key.defaultPrevented || key.isComposing || !this.#on()) return;
    const contextKey = key.key === 'ContextMenu';
    const shiftF10 = key.key === 'F10' && key.shiftKey && !key.ctrlKey && !key.altKey && !key.metaKey;
    if (!contextKey && !shiftF10) return;
    const hit = key.target instanceof HTMLElement ? key.target : null;
    if (!hit || !this.#canOpen(hit, 'keyboard')) return;
    key.preventDefault();
    this.#open({ trigger: hit, reason: 'keyboard', x: 0, y: 0 });
  };

  // Touch selection (iOS)

  /** The scope of a touch event: inside the `for` target, or (page-wide) the field that was hit, else the page. Never the menu itself. */
  #touchScope(event: Event): HTMLElement | null {
    const path = event.composedPath();
    if (path.includes(this)) return null;
    if (this.htmlFor) {
      const bound = this.#triggerBinding.element;
      return bound && path.includes(bound) ? bound : null;
    }
    const first = path[0];
    return this.#scopeFor(first instanceof Element ? first : null);
  }

  readonly #onPointerDown = (event: Event): void => {
    this.#lastPointer = (event as PointerEvent).pointerType;
    // Still open here: the light dismiss happens on the release.
    this.#outsidePress = this.matches(':popover-open') && !event.composedPath().includes(this);
  };

  /** A touch or pen release with a selection opens the bar. After a task: the release itself must not light dismiss the new popover. */
  readonly #onPointerUp = (event: Event): void => {
    const pointerType = (event as PointerEvent).pointerType;
    if (pointerType === 'mouse' || this.resolvedPlatform !== 'ios') return;
    // The tap that dismissed the bar does not open it again (the selection is still there).
    if (this.#outsidePress) return;
    const scope = this.#touchScope(event);
    if (!scope) return;
    setTimeout(() => {
      if (this.#on() && scope.isConnected) this.#openTouch(scope);
    }, 0);
  };

  /** A selection that rested for 300 ms (the handles of iOS move it without any pointer event on the target). */
  readonly #onSelectionChange = (): void => {
    clearTimeout(this.#settleTimer);
    if (this.resolvedPlatform !== 'ios' || this.#lastPointer === 'mouse' || this.#lastPointer === '') return;
    if (performance.now() < this.#quietUntil || this.matches(':popover-open')) return;
    this.#settleTimer = setTimeout(() => {
      const scope = this.htmlFor ? this.#triggerBinding.element : this.#scopeFor(null);
      if (this.#on() && scope?.isConnected) this.#openTouch(scope);
    }, SELECTION_SETTLE_MS);
  };
}
