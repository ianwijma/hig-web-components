import { html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassPreferencesController } from '../../a11y/preferences';
import { popoverBaseStyles } from '../../bases/popover-base';
import { resolveSetting } from '../../config/resolve';
import { MenuTrigger, type MenuTriggerOpen, type MenuTriggerReason } from '../../interaction/menu-trigger';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { viewportSize } from '../../overlay/popover';
import { materialTokenStyles } from '../../tokens/material.generated';
import { GlassMenu } from '../menu/menu';
import { menuStyles } from '../menu/menu.styles';
import { contextMenuStyles } from './context-menu.styles';

/** The `showPopover` options newer than the TypeScript DOM lib. */
type ShowPopover = (options?: { source?: Element }) => void;

/** Elements that keep the browser's own menu (cut, copy, paste, spelling): the text fields and editable regions. */
const EDITABLE = 'input, textarea, select, [contenteditable]';

/** How far the preview grows when it lifts (S19-6). PROVISIONAL: the kit has the radius and the shadow but no lift scale. */
const LIFT_SCALE = 1.05;

/**
 * Which open paths the `contextMenu` setting turns on (S19-4). This is the one place that maps the setting to behaviour:
 * - `browser`: the `contextmenu` event (right click, Control-click, the long press of Android and desktop touch) and the
 *   ContextMenu key and Shift+F10. No own long press, no touch callout protection.
 * - `apple`: the same, and the own long press (iOS Safari fires no `contextmenu`) with the protection that goes with it.
 */
function openPaths(setting: 'browser' | 'apple'): { contextEvent: boolean; keyboard: boolean; longPress: boolean; protect: boolean } {
  const apple = setting === 'apple';
  return { contextEvent: true, keyboard: true, longPress: apple, protect: apple };
}

/**
 * A context menu (C4-07): the menu that opens on a right click, a long press or the ContextMenu key of an element. It extends
 * `GlassMenu` (S10, S46-l), so it is a `popover` with `role="menu"` content, the items are `glass-menu-item` children and the keys,
 * motion and glass (`regular`) are the menu's. It fires no event of its own: the native `beforetoggle` and `toggle` report the
 * open, and the items report a native `click` (and `command`).
 *
 * Trigger: `for` is the id of the target element, found in the same root as this element (a later or replaced element is found
 * again). With `targets` (a CSS selector) the menu serves many elements inside the target: the descendant that was hit (or its
 * closest match) is the trigger, so one menu serves every row of a list. A hit that matches nothing opens nothing and the browser
 * menu stays. The element that opened the menu is the `source` of the native `beforetoggle` and `toggle` event and the `trigger`
 * property, so the page can adapt the items in `beforetoggle` (enable, hide or label them for that row).
 *
 * Opening:
 * - a right click, Control-click, or the long press of Android and desktop touch screens (the `contextmenu` event): the menu opens
 *   at the pointer and flips at the window edges. The browser's menu is cancelled only when this menu opens: not when the page
 *   cancels `beforetoggle`, and not when no item is visible and enabled (then nothing opens). A right click while it is open opens
 *   it anew for what was hit;
 * - the ContextMenu key or Shift+F10 while the target has focus (the WAI-ARIA convention): the menu opens anchored to the target
 *   and the first item takes focus. The target needs a tab stop for the keyboard to work;
 * - a long press (the pointer held 500 ms without moving more than 10 px, the `long-press-duration` and `long-press-movement`
 *   settings change them) only with `context-menu="apple"`: the menu opens anchored to the target.
 *
 * Setting `context-menu` (three levels: this element, an area or `<glass-config>`, `configure()`): `browser` (default) uses the
 * browser's gestures only, with no touch callout protection. `apple` adds the own long press (iOS Safari fires no `contextmenu`)
 * and, while bound, sets `-webkit-touch-callout: none` and `user-select: none` on the target (inline, restored when it lets go).
 * It is read at every open and a change applies live.
 *
 * Editable targets keep the browser's menu: an `input`, `textarea`, `select` or `contenteditable` element that is the target or
 * inside it (the event's composed target) opens no glass menu, so cut, copy, paste and spelling stay.
 *
 * A context menu shows only what is available: disabled items are hidden (not just dimmed) and no keyboard shortcuts are shown
 * (HIG, P19). A title is a `label` section. Destructive items stay items.
 *
 * Focus: the first item takes focus. Esc closes the menu and returns focus to the trigger if it can take focus, otherwise to the
 * element that had focus before the menu opened.
 *
 * Accessibility: the APG menu pattern (there is no APG "context menu" pattern) and the Shift+F10 / ContextMenu key convention. The
 * trigger gets no `aria-haspopup`: it keeps its own role, and a context menu is not announced on it.
 *
 * Preview lift (only with `context-menu="apple"`, S19-6): the page behind is dimmed (`--glass-color-context-scrim`, black at 0.23) and
 * blurred through the `::backdrop` of the menu popover, so a click on the dimmed page is the browser's light dismiss. An element in the
 * `preview` slot (a copy of the row, an image) is drawn in the top layer above the dim, at the place and size of the trigger (kept
 * inside the window, mirrored in right-to-left text), radius 30, the kit shadow, and lifts to 1.05 with the `press` motion
 * (`spring.snappy`; `motion-press` changes it). The menu then opens anchored to the trigger on every path, so it sits above or below the preview. Without a
 * `preview` child only the dim and the blur show (the trigger is not copied). The preview is `aria-hidden` and `inert`: it never takes
 * focus, the menu is the interactive part. Reduce Motion: a fade, no scale; `motion="none"`: no animation. Reduce Transparency (media
 * query or `transparency` setting): dim only, no blur. Forced colours: no dim, no blur, the preview gets a `CanvasText` border. The
 * dim and the preview go away with the menu (Esc, an item, light dismiss). `browser` mode draws none of this.
 *
 * Server rendering: before the tag is defined the items are plain text on the page. Hide them until then with
 * `glass-context-menu:not(:defined) { display: none; }` in the page's CSS.
 *
 * @example
 * // <div id="note" tabindex="0">A note</div>
 * // <glass-context-menu for="note" label="Note">
 * //   <glass-menu-item>Copy</glass-menu-item>
 * //   <glass-menu-item destructive>Delete</glass-menu-item>
 * // </glass-context-menu>
 *
 * @example
 * // One menu for every row: the row that was hit is `event.source`.
 * // <ul id="list"><li class="row" tabindex="0">One</li><li class="row" tabindex="0">Two</li></ul>
 * // <glass-context-menu for="list" targets=".row">...</glass-context-menu>
 *
 * @summary The menu of an element: opens at the pointer on a right click, anchored on a long press or the context key.
 *
 * @tagname glass-context-menu
 *
 * @slot - The items and sections of the menu.
 * @slot preview - Content lifted above the dimmed page (a copy of the pressed row, an image), only with `context-menu="apple"`. It takes the place and size of the trigger, is `aria-hidden` and never takes focus.
 * @csspart surface - The glass surface behind the items.
 * @csspart body - The padded content box.
 * @csspart menu - The `role="menu"` box that holds the items.
 * @csspart panel - The box round the surface and the body.
 * @csspart preview - The lifted box that holds the `preview` slot (radius 30, shadow). Open only while the menu shows a preview.
 * @cssstate submenu - The menu is the submenu of an item.
 * @cssstate lifted - The menu opened with the dim behind it (`context-menu="apple"`); it stays set until the next open.
 * @cssstate reduced-transparency - Reduce Transparency is on (media query or the `transparency` setting): the dim has no blur.
 * @cssstate covered - A submenu of this menu is open (iOS dims this menu behind it).
 * @cssstate has-toggle - A checkbox or radio item is in the menu.
 * @fires beforetoggle - Before it opens or closes. Native `ToggleEvent`; `source` is the element that opened it.
 * @fires toggle - After it opened or closed. Native `ToggleEvent`; `source` is the element that opened it.
 *
 * @attr {string} for - Id of the target element, looked up in the same root.
 * @attr {string} targets - CSS selector of descendants of the target that open the menu (one menu for many rows).
 * @attr {'browser' | 'apple'} context-menu - How the menu opens (setting, three levels). `browser` (default): the browser's gestures
 *   and the context keys. `apple`: also the own long press and the touch callout protection.
 * @attr {number} long-press-duration - Hold time of the long press in ms, above 0 (setting). Default 500.
 * @attr {number} long-press-movement - How far the pointer may move during the hold, in px, 0 or more (setting). Default 10.
 * @attr {string} label - The accessible name of the menu. Without it the trigger names the menu.
 * @attr {string} glass-level - Glass level (setting). Default `regular`.
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Glass method (setting).
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 * @attr {'auto' | 'none' | 'smooth' | 'snappy' | 'bouncy'} motion-press - The lift of the preview (setting). Default `snappy`.
 */
export class GlassContextMenu extends GlassMenu {
  static override tagName = 'glass-context-menu';

  /** A context menu hides what is unavailable and shows no shortcuts (HIG, P19). */
  protected static override hideDisabledItems = true;
  protected static override hideShortcuts = true;

  /** The material tokens are there for the blur of the backdrop (the glass surface in the shadow root has its own copy). */
  static override styles = [...popoverBaseStyles, materialTokenStyles, menuStyles, contextMenuStyles];

  /** `enter` and `exit` are the menu's; `press` is the lift of the preview (S19-6). */
  static override motion: MotionMap = {
    ...GlassMenu.motion,
    press: { token: 'spring.snappy' },
  };

  /** Id of the target element, looked up in the same root as this element. */
  @property({ attribute: 'for' })
  accessor htmlFor = '';

  /** CSS selector of descendants of the target that open the menu: one menu for many rows. Unset: the target itself. */
  @property({ attribute: 'targets' })
  accessor targets = '';

  /** Finds the target and opens the menu on `contextmenu`, the context keys and (with `apple`) a long press (`interaction/menu-trigger.ts`). */
  readonly #triggerBinding = new MenuTrigger(this, {
    htmlFor: () => this.htmlFor,
    targets: () => this.targets || undefined,
    contextMenu: () => openPaths(this.#setting()).contextEvent,
    keyboard: () => openPaths(this.#setting()).keyboard,
    longPress: () => openPaths(this.#setting()).longPress,
    protect: () => openPaths(this.#setting()).protect,
    canOpen: (_trigger, _reason, _event, path) => this.#canOpen(path),
    onOpen: (open) => this.#open(open),
  });

  readonly #motion = new MotionController(this);
  /** Reduce Transparency (media query or setting) for the `reduced-transparency` state: the dim keeps no blur. */
  readonly #preferences = new GlassPreferencesController(this);

  #trigger: HTMLElement | null = null;
  /** Set by `#open` for the open that follows: it is an `apple` open, so the dim shows (read and cleared in `beforetoggle`). */
  #lifting = false;
  /** The element that had focus when the menu opened, for the focus return when the trigger cannot take focus. */
  #before: Element | null = null;

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener('beforetoggle', this.#onBeforeToggle);
    this.addEventListener('toggle', this.#onToggle);
    this.addEventListener('contextmenu', this.#onContextMenuWhileOpen);
    this.#triggerBinding.connect();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.removeEventListener('beforetoggle', this.#onBeforeToggle);
    this.removeEventListener('toggle', this.#onToggle);
    this.removeEventListener('contextmenu', this.#onContextMenuWhileOpen);
    this.#triggerBinding.disconnect();
    this.#before = null;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (changed.has('htmlFor')) this.#triggerBinding.bind();
  }

  /** A change of the `contextMenu` setting (attribute, area, `configure()`) applies live: the protection is switched, the paths read it per event. */
  protected override configChanged(): void {
    super.configChanged();
    this.#triggerBinding.refresh();
  }

  /** The element that opened the menu last (the target, or with `targets` the row), or `null` before the first open. */
  get trigger(): HTMLElement | null {
    return this.#trigger;
  }

  #setting(): 'browser' | 'apple' {
    return resolveSetting(this, 'contextMenu');
  }

  /** The browser keeps its menu for an editable target: the composed path starts at the real element, also inside a shadow root. */
  #canOpen(path: readonly EventTarget[]): boolean {
    for (const node of path) {
      if (!(node instanceof HTMLElement)) continue;
      if (node.matches(EDITABLE) || node.isContentEditable) return false;
      // Past the bound element nothing counts any more.
      if (node === this.#triggerBinding.element) break;
    }
    return true;
  }

  /** An item of this menu (not of a submenu) that shows and can be chosen. */
  #hasItems(): boolean {
    return [...this.querySelectorAll<HTMLElement & { disabled?: boolean }>('glass-menu-item')].some((item) => {
      if (item.closest('glass-menu, glass-context-menu') !== this || item.disabled || item.hasAttribute('disabled')) return false;
      if (item.getAttribute('aria-disabled') === 'true') return false;
      const hidden = item.closest('[hidden]');
      return !hidden || !this.contains(hidden) || hidden === this;
    });
  }

  /**
   * A `contextmenu` that reaches this element while it is open: from inside the menu, or from its backdrop. The browser menu is
   * not wanted over an open menu; over the backdrop the element under the pointer gets its own menu.
   */
  readonly #onContextMenuWhileOpen = (event: Event): void => {
    if (!this.matches(':popover-open')) return;
    const bound = this.#triggerBinding.element;
    if (event.composedPath()[0] === this && bound) {
      const { clientX, clientY } = event as MouseEvent;
      const root = this.getRootNode() as Document | ShadowRoot;
      const under = root.elementsFromPoint(clientX, clientY).find((element) => element !== this && !this.contains(element));
      if (under && bound.contains(under)) this.#triggerBinding.contextMenu(event, under);
    }
    event.preventDefault();
  };

  /** A `preview` child is there: with `apple` the menu then sits beside the preview, so it is anchored to the trigger on every path. */
  #hasPreview(): boolean {
    return this.querySelector(':scope > [slot="preview"]') !== null;
  }

  /** Pointer: at the pointer. Keyboard and long press: anchored to the trigger (placement `bottom`). With a preview (`apple`): always anchored. */
  #open({ trigger, reason, x, y }: MenuTriggerOpen): void {
    // Asked for again while open (a right click on another row): close, then open anew. The focus to go back to stays.
    if (this.matches(':popover-open')) this.hidePopover();
    else this.#before = document.activeElement;
    this.#trigger = trigger;
    const lift = this.#setting() === 'apple';
    this.#lifting = lift;
    try {
      if (reason === 'pointer' && !(lift && this.#hasPreview())) this.showPopoverAt({ x, y }, { source: trigger });
      else (this.showPopover as ShowPopover).call(this, { source: trigger });
    } catch {
      // Not connected, or the browser has no popover: nothing to open.
    }
    this.#lifting = false;
    // Judged after `beforetoggle`, where the page adapts the items for this row: an empty panel is no menu.
    if (this.matches(':popover-open') && !this.#hasItems()) this.hidePopover();
    if (!this.matches(':popover-open')) {
      this.#before = null;
      return;
    }
    this.showPreview(trigger, reason);
  }

  /**
   * The preview lift of the pressed element (apple, S19-6), called after every open: draws the `preview` slot above the dim at the
   * place of the trigger and lifts it. The dim and the blur are the `::backdrop` of the menu (state `lifted`), not drawn here. A
   * subclass may replace it.
   */
  protected showPreview(trigger: HTMLElement, _reason: MenuTriggerReason): void {
    const box = this.renderRoot?.querySelector<HTMLElement>('.preview');
    if (!box || !this.hasCustomState('lifted') || !this.#hasPreview() || !this.matches(':popover-open')) return;
    const rect = trigger.getBoundingClientRect();
    const view = viewportSize();
    const margin = Number.parseFloat(getComputedStyle(this).getPropertyValue('--glass-space-menu-window-margin')) || 8;
    const width = Math.min(rect.width, view.width - 2 * margin);
    const height = Math.min(rect.height, view.height - 2 * margin);
    const left = Math.min(Math.max(rect.left, margin), view.width - width - margin);
    const top = Math.min(Math.max(rect.top, margin), view.height - height - margin);
    // The box is placed with logical insets, so in right-to-left text the inline start is the right edge.
    const inlineStart = getComputedStyle(this).direction === 'rtl' ? view.width - left - width : left;
    box.style.setProperty('--_glass-preview-inline-start', String(CSS.px(inlineStart)));
    box.style.setProperty('--_glass-preview-block-start', String(CSS.px(top)));
    box.style.setProperty('--_glass-preview-inline-size', String(CSS.px(width)));
    box.style.setProperty('--_glass-preview-block-size', String(CSS.px(height)));
    // A run of an earlier open may have left a scale or an opacity behind; each open starts clean.
    this.#motion.stop();
    box.style.scale = '';
    box.style.opacity = '';
    try {
      box.showPopover();
    } catch {
      return;
    }
    // Reduce Motion: a fade, no scale (Q12). `motion="none"` (or `motion-press="none"`): no lift, no fade, the preview just shows.
    const mode = this.#motion.modeFor('press');
    if (mode === 'full') void this.#motion.run('press', { scale: LIFT_SCALE }, { target: box, from: { scale: 1 } });
    else if (mode === 'reduced') void this.#motion.run('press', { opacity: 1 }, { target: box, from: { opacity: 0 } });
  }

  /** The preview goes away with the menu. */
  #hidePreview(): void {
    this.#motion.stop();
    const box = this.renderRoot?.querySelector<HTMLElement>('.preview');
    if (!box?.matches(':popover-open')) return;
    try {
      box.hidePopover();
    } catch {
      // Already hidden.
    }
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('reduced-transparency', this.#preferences.value.reducedTransparency);
  }

  protected override render(): TemplateResult {
    // The preview is its own top layer box, shown after the menu so it is above the dim (the `::backdrop` of the menu). Inert: no focus,
    // no pointer, and `aria-hidden`: the menu is the interactive part.
    return html`${super.render()}<div class="preview" part="preview" popover="manual" aria-hidden="true" inert><slot name="preview"></slot></div>`;
  }

  readonly #onBeforeToggle = (event: Event): void => {
    const toggle = event as Event & { newState?: string; source?: Element | null };
    if (toggle.newState === 'open') this.setCustomState('lifted', this.#lifting);
    else if (toggle.newState === 'closed') this.#hidePreview();
    // An open the page started itself (`showPopover({ source })`): that source is the trigger.
    if (toggle.newState === 'open' && toggle.source instanceof HTMLElement) this.#trigger = toggle.source;
    if (toggle.newState === 'open' && !this.#before) this.#before = document.activeElement;
  };

  /** After a close focus goes to the trigger when it can take focus, else back to where it was before the menu opened. */
  readonly #onToggle = (event: Event): void => {
    if ((event as Event & { newState?: string }).newState !== 'closed') return;
    const before = this.#before;
    this.#before = null;
    const active = document.activeElement;
    // Only a close with focus still inside the menu (Esc, a chosen item) returns it. A click elsewhere or Tab moved it on already.
    if (!active || !this.contains(active)) return;
    const trigger = this.#trigger;
    const focusable = trigger && trigger.isConnected && (trigger.tabIndex >= 0 || trigger.hasAttribute('tabindex'));
    const target = focusable ? trigger : before;
    if (target instanceof HTMLElement && target.isConnected) target.focus({ preventScroll: true });
  };
}
