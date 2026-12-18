import type { PropertyValues } from 'lit';
import { property } from 'lit/decorators.js';
import { devWarn } from '../../config/dev';
import { resolveSetting } from '../../config/resolve';
import { attachLongPress } from '../../interaction/long-press';
import { GlassMenu } from '../menu/menu';
import { MENU_OWNER_SELECTOR } from '../../interaction/menu-owner';
import { GlassMenuItem } from '../menu-item/menu-item';

/** The most items the menu shows, as on iOS (S46-m). Further items are hidden and a development warning is logged. */
export const QUICK_ACTIONS_MAX = 4;

/** Marks an item that the element built from the web app manifest, so it can be replaced and does not count as the page's own. */
const MANIFEST_ITEM = 'data-quick-action-manifest';

/** A `shortcuts` member of a web app manifest, as far as this element reads it. */
interface ManifestShortcut {
  name?: string;
  short_name?: string;
  description?: string;
  url?: string;
  icons?: { src?: string }[];
}

/** The `beforetoggle` and `showPopover` options newer than the TypeScript DOM lib. */
type ShowPopover = (options?: { source?: Element }) => void;

/**
 * The Home Screen quick actions (C7-12): the menu that opens when an app icon is pressed and held (iOS), and the menu of an app's
 * `shortcuts` (the PWA manifest). It extends `GlassMenu` (S10), so it is a `popover` with `role="menu"` content, the
 * items are `glass-menu-item` children (with the `subtitle` and `icon` slots) and everything about the menu keys, motion and glass
 * (`regular`, S10-a) is the menu's. It fires no event of its own: the items report a native `click`.
 *
 * Trigger: `for` is the id of the trigger, found in the same root as this element. It is usually a link or a button that
 * wraps a `glass-app-icon` (the icon then presses by itself). The element listens on the trigger and opens, anchored to it
 * (`showPopover({ source })`):
 *
 * - a long press: the pointer held for 500 ms without moving more than 10 px, Apple's defaults (S46-i); the
 *   `long-press-duration` and `long-press-movement` settings change them. The click that follows is swallowed, so the app is
 *   not launched;
 * - a `contextmenu` event (a right click, and the long press of Android and desktop touch screens): the browser's menu is
 *   replaced;
 * - the ContextMenu key or Shift+F10 while the trigger has focus (the WAI-ARIA context menu convention, PROVISIONAL, S46-o).
 *   The first item takes focus, Esc closes the menu and returns focus to the trigger.
 *
 * A plain click or Enter still activates the trigger (launches the app). The trigger has to exist when this element
 * connects or `for` is set. The trigger needs a tab stop for the keyboard to work (a link or a button has one).
 *
 * Items: at most four are shown, like iOS. More are hidden (`hidden`, so the arrow keys, the Tab order and the type-ahead skip
 * them) and a warning is logged. An item that the page hid itself stays hidden and does not count.
 *
 * PWA shortcuts (P10, PROVISIONAL, S46-n): when the `systemApis` setting is on and the element has no `glass-menu-item`
 * of its own, it reads the page's manifest (`<link rel="manifest">`) and builds the items from its `shortcuts` member: the
 * `name` (or `short_name`) is the label, the `description` the subtitle, the first of `icons` the icon, and choosing an item
 * navigates to its `url` (resolved against the manifest URL). So the app declares its shortcuts once, the system shows them for
 * the installed app and this menu shows the same list in the page. Without the setting, a manifest or shortcuts, only the
 * items written in the markup show.
 *
 * Not built: the preview lift of the pressed icon (like S10-i, there is no morph engine yet, S46-q). The motion is the menu's.
 *
 * Server rendering: before the tag is defined the items are plain text on the page. Hide them until then with
 * `glass-quick-actions:not(:defined) { display: none; }` in the page's CSS.
 *
 * @example
 * // <a id="notes" href="/notes"><glass-app-icon src="/notes.png" label="Notes"></glass-app-icon></a>
 * // <glass-quick-actions for="notes" label="Notes">
 * //   <glass-menu-item>New note</glass-menu-item>
 * //   <glass-menu-item>New checklist<span slot="subtitle">In Reminders</span></glass-menu-item>
 * // </glass-quick-actions>
 *
 * @tagname glass-quick-actions
 *
 * @slot - The items (`glass-menu-item`), at most four.
 * @csspart surface - The glass surface behind the items.
 * @csspart body - The padded content box.
 * @csspart menu - The `role="menu"` box that holds the items.
 * @csspart panel - The box round the surface and the body.
 * @fires beforetoggle - Before it opens or closes. Native `ToggleEvent`.
 * @fires toggle - After it opened or closed. Native `ToggleEvent`.
 *
 * @attr {string} for - Id of the trigger element, looked up in the same root.
 * @attr {string} label - The accessible name of the menu. Without it the trigger names the menu.
 * @attr {string} glass-level - Glass level (setting). Default `regular`.
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Glass method (setting).
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 * @attr {number} long-press-duration - Hold time of the long press in ms, above 0 (setting). Default 500.
 * @attr {number} long-press-movement - How far the pointer may move during the hold, in px, 0 or more (setting). Default 10.
 * @attr {boolean} system-apis - Read the manifest shortcuts (setting, global).
 */
export class GlassQuickActions extends GlassMenu {
  static override tagName = 'glass-quick-actions';

  /** Id of the trigger element, looked up in the same root as this element. */
  @property({ attribute: 'for' })
  accessor htmlFor = '';

  #trigger: HTMLElement | null = null;
  #detachLongPress: (() => void) | undefined;
  /** The items this element hid for the four-item limit, so it never unhides one the page hid itself. */
  readonly #hidden = new WeakSet<HTMLElement>();
  readonly #observer = new MutationObserver(() => this.#syncItems());
  #warnedMax = false;
  /** The manifest the shortcut items were built from, so a repeat update does not fetch again. */
  #manifestLoaded = false;
  /** The manifest request that is under way: it ends when the element disconnects or no longer wants the shortcuts. */
  #manifestRequest: AbortController | undefined;

  override connectedCallback(): void {
    super.connectedCallback();
    // Items in a section too (subtree), and an item that the page hides or shows (the four item limit counts what is shown).
    this.#observer.observe(this, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    this.#bindTrigger();
    this.#syncItems();
    // A reconnect has to read the manifest again (the first connect updates anyway).
    this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#observer.disconnect();
    this.#unbindTrigger();
    this.#manifestRequest?.abort();
    this.#manifestRequest = undefined;
    this.#manifestLoaded = false;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (changed.has('htmlFor')) this.#bindTrigger();
    void this.#syncManifest();
  }

  /** The trigger element, or `null` while `for` names none. */
  get trigger(): HTMLElement | null {
    return this.#trigger;
  }

  /** Looks the trigger up and listens on it. A trigger that did not change keeps its listeners. */
  #bindTrigger(): void {
    const root = this.getRootNode() as Document | ShadowRoot;
    const found = this.htmlFor && 'getElementById' in root ? root.getElementById(this.htmlFor) : null;
    if (found === this.#trigger) return;
    this.#unbindTrigger();
    if (!found) return;
    this.#trigger = found;
    this.#detachLongPress = attachLongPress(found, {
      delay: () => resolveSetting(this, 'longPressDuration'),
      tolerance: () => resolveSetting(this, 'longPressMovement'),
      onLongPress: (event) => {
        // The trigger may have left the page while the finger was down.
        if (!found.isConnected) return;
        this.#open(found);
        if (this.matches(':popover-open')) this.#keepOpenThroughRelease(event.pointerId);
      },
    });
    found.addEventListener('contextmenu', this.#onContextMenu);
    found.addEventListener('keydown', this.#onTriggerKeyDown);
  }

  #unbindTrigger(): void {
    this.#detachLongPress?.();
    this.#detachLongPress = undefined;
    this.#trigger?.removeEventListener('contextmenu', this.#onContextMenu);
    this.#trigger?.removeEventListener('keydown', this.#onTriggerKeyDown);
    this.#trigger = null;
  }

  /** True while there is an item to show: an empty menu does not open (and the browser's own context menu stays). */
  #canOpen(): boolean {
    return this.#ownItems().some((item) => !item.hidden);
  }

  /** Opens the menu next to the trigger. An open menu stays as it is. */
  #open(trigger: HTMLElement): void {
    if (this.matches(':popover-open') || !this.#canOpen()) return;
    try {
      (this.showPopover as ShowPopover).call(this, { source: trigger });
    } catch {
      // Not connected, or the browser has no popover: nothing to open.
    }
  }

  /**
   * A press that opened the menu ends with a `pointerup` outside the menu, which the browser takes for a click outside and
   * light dismisses the menu with (the press began before the menu was open). The menu captures the pointer, so the release
   * lands on the menu itself and is not outside (S46-p). The click that follows has no common target with the trigger.
   */
  #keepOpenThroughRelease(pointerId: number): void {
    try {
      this.setPointerCapture(pointerId);
    } catch {
      // The pointer is already gone (a finger lifted): there is no release to come.
    }
  }

  readonly #onContextMenu = (event: Event): void => {
    if (!this.#trigger || event.defaultPrevented || !this.#canOpen()) return;
    event.preventDefault();
    this.#open(this.#trigger);
    // A right click opens on the press: its release must not dismiss the menu either. A key has no pointer.
    if (event instanceof PointerEvent && this.matches(':popover-open')) this.#keepOpenThroughRelease(event.pointerId);
  };

  readonly #onTriggerKeyDown = (event: Event): void => {
    const key = event as KeyboardEvent;
    if (!this.#trigger || key.defaultPrevented || key.isComposing) return;
    const contextKey = key.key === 'ContextMenu';
    const shiftF10 = key.key === 'F10' && key.shiftKey && !key.ctrlKey && !key.altKey && !key.metaKey;
    if (!contextKey && !shiftF10) return;
    // Only when the trigger itself has focus: a key from a control inside it is that control's.
    const target = key.target as Element | null;
    if (target !== this.#trigger && !(target instanceof Element && this.#trigger.contains(target) && !target.matches('input, textarea, select, [contenteditable]'))) return;
    if (!this.#canOpen()) return;
    key.preventDefault();
    this.#open(this.#trigger);
  };

  /** The items of this menu, in document order, in sections or not. */
  #ownItems(): GlassMenuItem[] {
    return [...this.querySelectorAll<GlassMenuItem>('glass-menu-item')].filter((item) => item.closest(MENU_OWNER_SELECTOR) === this);
  }

  /** Shows the first four items and hides the rest. An item that the page hid itself stays hidden and does not count. */
  #syncItems(): void {
    const items = this.#ownItems().filter((item) => !item.hidden || this.#hidden.has(item));
    items.forEach((item, index) => {
      if (index < QUICK_ACTIONS_MAX) {
        if (this.#hidden.has(item)) {
          this.#hidden.delete(item);
          item.hidden = false;
        }
      } else if (!item.hidden) {
        this.#hidden.add(item);
        item.hidden = true;
      }
    });
    if (items.length > QUICK_ACTIONS_MAX && !this.#warnedMax) {
      this.#warnedMax = true;
      devWarn(`<glass-quick-actions> shows at most ${QUICK_ACTIONS_MAX} items, like iOS. The other ${items.length - QUICK_ACTIONS_MAX} are hidden.`);
    }
  }

  /** Builds the items from the manifest `shortcuts`, once, when the setting is on and the page wrote no item. */
  async #syncManifest(): Promise<void> {
    const own = this.#ownItems().filter((item) => !item.hasAttribute(MANIFEST_ITEM));
    const wanted = resolveSetting(this, 'systemApis') && own.length === 0;
    if (!wanted) {
      this.#manifestRequest?.abort();
      this.#manifestRequest = undefined;
      if (this.#manifestLoaded) this.#clearManifestItems();
      this.#manifestLoaded = false;
      return;
    }
    if (this.#manifestLoaded) return;
    this.#manifestLoaded = true;
    const link = document.querySelector<HTMLLinkElement>('link[rel~="manifest"][href]');
    if (!link) return;
    const request = new AbortController();
    this.#manifestRequest = request;
    let manifest: { shortcuts?: ManifestShortcut[] } | undefined;
    try {
      const response = await fetch(link.href, { credentials: link.crossOrigin === 'use-credentials' ? 'include' : 'same-origin', signal: request.signal });
      if (!response.ok) return;
      manifest = (await response.json()) as { shortcuts?: ManifestShortcut[] };
    } catch {
      return;
    }
    // The setting, the connection or the page's own items may have changed while the manifest loaded (an abort says so).
    if (request.signal.aborted || !this.isConnected || !this.#manifestLoaded || !resolveSetting(this, 'systemApis')) return;
    this.#manifestRequest = undefined;
    if (this.#ownItems().some((item) => !item.hasAttribute(MANIFEST_ITEM))) return;
    this.#clearManifestItems();
    for (const shortcut of Array.isArray(manifest?.shortcuts) ? manifest.shortcuts : []) {
      const item = this.#manifestItem(shortcut, link.href);
      if (item) this.append(item);
    }
    this.#syncItems();
  }

  #clearManifestItems(): void {
    for (const item of this.querySelectorAll(`:scope > [${MANIFEST_ITEM}]`)) item.remove();
  }

  /** One item for one shortcut, or `null` when it has no label or no usable `url`. */
  #manifestItem(shortcut: ManifestShortcut, manifestUrl: string): GlassMenuItem | null {
    const label = shortcut.name || shortcut.short_name;
    if (!label || typeof shortcut.url !== 'string') return null;
    let destination: URL;
    try {
      destination = new URL(shortcut.url, manifestUrl);
    } catch {
      return null;
    }
    const item = document.createElement('glass-menu-item') as GlassMenuItem;
    item.setAttribute(MANIFEST_ITEM, '');
    item.append(label);
    if (shortcut.description) {
      const subtitle = document.createElement('span');
      subtitle.slot = 'subtitle';
      subtitle.textContent = shortcut.description;
      item.append(subtitle);
    }
    const icon = shortcut.icons?.[0]?.src;
    if (icon) {
      try {
        const image = document.createElement('img');
        image.slot = 'icon';
        image.alt = '';
        image.width = 24;
        image.height = 24;
        image.src = new URL(icon, manifestUrl).href;
        item.append(image);
      } catch {
        // An icon address that does not parse: the item has no icon.
      }
    }
    item.addEventListener('click', () => location.assign(destination.href));
    return item;
  }
}
