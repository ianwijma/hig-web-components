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

/** One shortcut of a web app manifest after reading: only strings, with the label chosen. */
interface ManifestShortcut {
  label: string;
  description?: string;
  url: string;
  icon?: string;
}

/** A manifest as far as this element reads it: its address (the base of the shortcut addresses), its `scope` and the usable shortcuts. */
interface ReadManifest {
  base: string;
  scope: string | undefined;
  shortcuts: ManifestShortcut[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const text = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined);

/** Reads a parsed manifest without trusting its shape: anything that is not the expected type is left out, nothing throws. */
function readManifest(json: unknown, base: string): ReadManifest {
  const members = isRecord(json) ? json : {};
  const shortcuts: ManifestShortcut[] = [];
  for (const entry of Array.isArray(members.shortcuts) ? (members.shortcuts as unknown[]) : []) {
    if (!isRecord(entry)) continue;
    const label = text(entry.name) ?? text(entry.short_name);
    const url = text(entry.url);
    if (!label || !url) continue;
    const first = Array.isArray(entry.icons) ? (entry.icons as unknown[])[0] : undefined;
    shortcuts.push({ label, url, description: text(entry.description), icon: isRecord(first) ? text(first.src) : undefined });
  }
  return { base, scope: text(members.scope), shortcuts };
}

/**
 * One request per manifest address for the whole page (S46-n): many quick actions share it. A request that failed is dropped, so
 * the next element asks again. No element aborts it: an element that went away only ignores the result.
 */
let manifests: Map<string, Promise<ReadManifest>> | undefined;

function loadManifest(link: HTMLLinkElement): Promise<ReadManifest> {
  const href = link.href;
  const cache = (manifests ??= new Map());
  let request = cache.get(href);
  if (!request) {
    request = (async () => {
      const response = await fetch(href, { credentials: link.crossOrigin === 'use-credentials' ? 'include' : 'same-origin' });
      if (!response.ok) throw new Error(`manifest ${response.status}`);
      return readManifest(await response.json(), href);
    })();
    const shared = request;
    shared.catch(() => {
      if (cache.get(href) === shared) cache.delete(href);
    });
    cache.set(href, shared);
  }
  return request;
}

/** A shortcut may only go to http(s), on the page's own origin, and inside the manifest `scope` when it has one (S46-n). */
function allowedDestination(destination: URL, scope: URL | null): boolean {
  if (destination.protocol !== 'http:' && destination.protocol !== 'https:') return false;
  if (destination.origin !== location.origin) return false;
  return !scope || (scope.origin === destination.origin && destination.pathname.startsWith(scope.pathname));
}

/** The inline properties that stop the iOS long press callout and text selection on the trigger (restored on unbind). */
const TRIGGER_PROTECTION = [
  ['-webkit-touch-callout', 'none'],
  ['user-select', 'none'],
  ['-webkit-user-select', 'none'],
] as const;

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
 * A plain click or Enter still activates the trigger (launches the app). A trigger that is rendered later, or replaced under the
 * same id, is found again (the root is watched for added elements while this element is connected). The trigger needs a tab
 * stop for the keyboard to work (a link or a button has one).
 *
 * iOS Safari: a long press on a link or an image shows the system callout and selects text. While bound, this element sets
 * `-webkit-touch-callout: none` and `user-select: none` (inline) on the trigger and restores the earlier inline values when it
 * lets go. A `glass-app-icon` has the same styles itself. Any other element inside the trigger that a finger can land on (an
 * image, a label) needs the same two properties in the page's CSS.
 *
 * Items: at most four are shown, like iOS. More are hidden (`hidden`, so the arrow keys, the Tab order and the type-ahead skip
 * them) and a warning is logged. An item that the page hid itself stays hidden and does not count.
 *
 * PWA shortcuts (P10, PROVISIONAL, S46-n): when the `systemApis` setting is on and the element has no `glass-menu-item`
 * of its own, it reads the page's manifest (`<link rel="manifest">`) and builds the items from its `shortcuts` member: the
 * `name` (or `short_name`) is the label, the `description` the subtitle, the first of `icons` the icon, and choosing an item
 * navigates to its `url` (resolved against the manifest URL). Only an `http:` or `https:` address on the page's own origin, inside
 * the manifest `scope` when it has one, is accepted (checked again when the item is chosen); other shortcuts are skipped. One
 * request per manifest address serves all quick actions of the page. So the app declares its shortcuts once, the system shows them for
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
  /** Counts the manifest reads: a read whose number is no longer current (disconnected, setting off) is ignored when it ends. */
  #manifestRun = 0;
  /** Watches the root for a trigger that is added or replaced later. Only while connected. */
  readonly #rootObserver = new MutationObserver(() => this.#bindTrigger());
  /** The inline values of the trigger before this element protected it, restored on unbind. */
  #savedTriggerStyle: [string, string, string][] = [];

  override connectedCallback(): void {
    super.connectedCallback();
    // Items in a section too (subtree), and an item that the page hides or shows (the four item limit counts what is shown).
    this.#observer.observe(this, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    this.#bindTrigger();
    // A trigger that does not exist yet, or is replaced under the same id: look again when elements come or an id changes.
    this.#rootObserver.observe(this.getRootNode(), { childList: true, subtree: true, attributes: true, attributeFilter: ['id'] });
    this.#syncItems();
    // A reconnect has to read the manifest again (the first connect updates anyway).
    this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#observer.disconnect();
    this.#rootObserver.disconnect();
    this.#unbindTrigger();
    // The shared request goes on for the other elements; this one ignores its result.
    this.#manifestRun++;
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
    this.#savedTriggerStyle = TRIGGER_PROTECTION.map(([name]) => [name, found.style.getPropertyValue(name), found.style.getPropertyPriority(name)]);
    for (const [name, value] of TRIGGER_PROTECTION) found.style.setProperty(name, value);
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
    for (const [name, value, priority] of this.#savedTriggerStyle) {
      if (value) this.#trigger?.style.setProperty(name, value, priority);
      else this.#trigger?.style.removeProperty(name);
    }
    this.#savedTriggerStyle = [];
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
      this.#manifestRun++;
      if (this.#manifestLoaded) this.#clearManifestItems();
      this.#manifestLoaded = false;
      return;
    }
    if (this.#manifestLoaded) return;
    this.#manifestLoaded = true;
    const link = document.querySelector<HTMLLinkElement>('link[rel~="manifest"][href]');
    if (!link) return;
    const run = ++this.#manifestRun;
    let manifest: ReadManifest;
    try {
      manifest = await loadManifest(link);
    } catch {
      return;
    }
    // The setting, the connection or the page's own items may have changed while the manifest loaded (the run number says so).
    if (run !== this.#manifestRun || !this.isConnected || !resolveSetting(this, 'systemApis')) return;
    if (this.#ownItems().some((item) => !item.hasAttribute(MANIFEST_ITEM))) return;
    this.#clearManifestItems();
    let scope: URL | null = null;
    try {
      if (manifest.scope) scope = new URL(manifest.scope, manifest.base);
    } catch {
      // A scope that does not parse is ignored, as the browser does; the origin rule still holds.
    }
    for (const shortcut of manifest.shortcuts) {
      const item = this.#manifestItem(shortcut, manifest.base, scope);
      if (item) this.append(item);
    }
    this.#syncItems();
  }

  #clearManifestItems(): void {
    for (const item of this.querySelectorAll(`:scope > [${MANIFEST_ITEM}]`)) item.remove();
  }

  /** One item for one shortcut, or `null` when its `url` does not parse or is not allowed (see `allowedDestination`). */
  #manifestItem(shortcut: ManifestShortcut, manifestUrl: string, scope: URL | null): GlassMenuItem | null {
    let destination: URL;
    try {
      destination = new URL(shortcut.url, manifestUrl);
    } catch {
      return null;
    }
    if (!allowedDestination(destination, scope)) return null;
    const item = document.createElement('glass-menu-item') as GlassMenuItem;
    item.setAttribute(MANIFEST_ITEM, '');
    item.append(shortcut.label);
    if (shortcut.description) {
      const subtitle = document.createElement('span');
      subtitle.slot = 'subtitle';
      subtitle.textContent = shortcut.description;
      item.append(subtitle);
    }
    const icon = shortcut.icon;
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
    // Checked again when chosen: nothing but an allowed address reaches `location.assign`.
    item.addEventListener('click', () => {
      if (allowedDestination(destination, scope)) location.assign(destination.href);
    });
    return item;
  }
}
