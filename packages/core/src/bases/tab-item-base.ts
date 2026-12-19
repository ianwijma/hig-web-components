import { html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { GlassBadge } from '../components/badge/badge';
import { GlassTablerIcon } from '../components/tabler-icon/tabler-icon';
import type { GlassElementClass } from '../define';
import { GlassElement, type GlassPlatform } from '../glass-element';
import type { TablerIconData } from '../icons/types';
import { FocusRingController } from '../interaction/focus-ring';
import { PressController } from '../interaction/press';
import { MotionController } from '../motion/motion-controller';
import type { MotionMap } from '../motion/motion-map';

/** What a tab item asks of the tab bar (or any other element) that owns it. */
export interface GlassTabOwner extends Element {
  /** True when the owner is a `<nav>` of links: its items render a native `<a>` and mark the selected one with `aria-current="page"`. */
  readonly tabsLinkMode: boolean;
  /** The platform the owner draws: an item without an own `platform` follows it. */
  readonly resolvedPlatform: GlassPlatform;
  /** An item changed `selected` from code or markup. The owner keeps exactly one item selected. */
  tabSelectedChanged(item: GlassTabItemBase): void;
  /** An item connected (or was upgraded). The owner looks for its items again. */
  tabConnected(item: GlassTabItemBase): void;
  /** An item changed `href`, `disabled` or `value`. The owner looks at its items again. */
  tabChanged(item: GlassTabItemBase): void;
  /**
   * A search tab (S35) tells its owner what it does: it `expanded` or `collapsed` (with whether the focus was inside it),
   * the user asked to `user-collapse` it (Esc in an empty field), its morph `settled`, it came back into the DOM still
   * expanded (`restore`), or its `keep-tabs` changed while expanded (`options`). Only the search tab calls it.
   */
  tabSearch?(item: GlassTabItemBase, action: 'expanded' | 'collapsed' | 'user-collapse' | 'settled' | 'restore' | 'options', hadFocus?: boolean): void;
}

// Created on first use: nothing runs when the module is imported (D: Q24).
let owners: WeakSet<Element> | undefined;

/** Marks an element as an owner of tab items (the tab bar does it in its constructor). */
export function registerTabOwner(owner: Element): void {
  (owners ??= new WeakSet()).add(owner);
}

/** The nearest ancestor that owns tab items, or `null`. Items are light DOM children, so the walk is plain. */
export function findTabOwner(from: Element): GlassTabOwner | null {
  if (!owners) return null;
  for (let node = from.parentElement; node; node = node.parentElement) {
    if (owners.has(node)) return node as unknown as GlassTabOwner;
  }
  return null;
}

/** True when the text is a plain number: the badge then shows it as a count. */
function isCount(text: string): boolean {
  return /^\s*\d+\s*$/.test(text);
}

/**
 * Base class of the tab items (B5): an icon over a label, a badge, the selected look and the press look. It is abstract
 * and has no tag. `glass-tab-bar-item` extends it; the search tab of a later task extends it too.
 *
 * An item is a light DOM child of a tab bar. In the default mode the host is the tab: `ElementInternals` gives it the role
 * `tab`, `aria-selected` and `aria-disabled` (APG Tabs). A custom element cannot be a native `<button>` or `<a>`, so the
 * role comes from the internals (D: Q18). When the bar is a `<nav>` of links (an item has `href`), the item renders a
 * native `<a part="base">` instead: the host has no role, the link is the Tab stop, and the selected item gets
 * `aria-current="page"`. An item without `href` in such a bar renders a native `<button>`, a disabled one a link without
 * `href` that is announced as disabled.
 *
 * The tab bar owns the selection: it keeps exactly one item selected and moves the Tab stop. An item only shows it, and
 * tells the bar when `selected` is set from code. `value` is the key of the item for the bar (an item without one is
 * known by its index).
 *
 * The icon is the `icon` property (Tabler icon data) or the `icon` slot; the label is the default slot. A `badge` shows
 * a count (a text that is a plain number) or a short text on the icon through `glass-badge`. The badge keeps its size when
 * the text settings grow (S05-l): Apple's tab bar badge is fixed.
 *
 * @csspart base - The box of the item: the selected capsule, the press scale and the focus ring (the native `<a>` or `<button>` in a bar of links).
 * @csspart icon - The wrapper of the icon and its badge.
 * @csspart label - The wrapper of the label.
 *
 * @slot - The label.
 * @slot icon - An icon, replacing the `icon` property.
 *
 * @cssstate selected - The item is the selected one.
 * @cssstate pressed - A pointer or key is pressing the item.
 * @cssstate disabled - The item is disabled.
 * @cssstate link - The bar is a `<nav>` of links.
 * @cssstate compact - The bar is minimised: only the selected item shows, as an icon.
 * @cssstate recall - The search tab is expanded and this is the previous tab, shown as the small capsule.
 * @cssstate targeted - A drag across the bar is over the item: it shows as selected until the pointer is released.
 * @cssstate focus-ring-apple - The Apple focus ring is on (the `focusRing` setting).
 * @cssstate platform-ios - The resolved platform is iOS.
 * @cssstate platform-macos - The resolved platform is macOS.
 */
export abstract class GlassTabItemBase extends GlassElement {
  /** @internal The elements the template uses. `define()` registers them first (G26-e). */
  static dependencies: readonly GlassElementClass[] = [GlassTablerIcon, GlassBadge];

  /** The item itself is the focus target in a bar of tabs; nothing in the shadow tree should take its focus. */
  static override shadowRootOptions: ShadowRootInit = { ...GlassElement.shadowRootOptions, delegatesFocus: false };

  /** `press` scales the item, `state` is the fade of the selected capsule and of the colour when the selection changes. */
  static motion: MotionMap = {
    press: { token: 'spring.snappy' },
    state: { token: 'fade' },
  };

  readonly #motion = new MotionController(this);
  #owner: GlassTabOwner | null = null;
  #role: 'tab' | 'button' | 'none' = 'tab';

  constructor() {
    super();
    // The controllers register themselves with the host.
    new PressController(this, {
      onChange: (pressed) => this.setCustomState('pressed', pressed),
      disabled: () => this.disabled,
      motion: this.#motion,
      motionTarget: () => this.shadowRoot?.querySelector<HTMLElement>('.base') ?? null,
    });
    new FocusRingController(this, { onChange: (style) => this.setCustomState('focus-ring-apple', style === 'apple') });
  }

  /** The key of the item: what `value` of the tab bar is while the item is selected. Without it the bar uses the index of the item as a string. */
  @property({ reflect: true })
  accessor value = '';

  /** The item is the selected one. The tab bar keeps exactly one item selected and clears the others. */
  @property({ type: Boolean, reflect: true })
  accessor selected = false;

  /** The item is dimmed, cannot be selected and is skipped by the keyboard. */
  @property({ type: Boolean, reflect: true })
  accessor disabled = false;

  /** Makes the bar a `<nav>` of links: the item renders a native `<a>` with this address. */
  @property({ reflect: true })
  accessor href = '';

  /** A count or a short text on the icon. A text that is a plain number shows as a count (above 99 as "99+"), any other text as it is. Empty: no badge. */
  @property()
  accessor badge = '';

  /** The accessible name, replacing the text of the label (for example when the badge or the label alone is not a good name). */
  @property()
  accessor label = '';

  /** The icon: Tabler icon data (`tablerHome` from the icon exports). Not an attribute. The `icon` slot replaces it. */
  @property({ attribute: false })
  accessor icon: TablerIconData | undefined;

  /** The platform in use. An item without its own `platform` takes the one of its bar. */
  override get resolvedPlatform(): GlassPlatform {
    const own = this.platform;
    if (own === 'ios' || own === 'macos') return own;
    return findTabOwner(this)?.resolvedPlatform ?? super.resolvedPlatform;
  }

  /** @internal Called by the owner when its mode changed: the role and the markup follow. */
  _ownerChanged(): void {
    // The bar may have been defined after this item: the owner found at connect time is then missing.
    this.#owner ??= findTabOwner(this);
    this.requestUpdate();
  }

  /** @internal Called by the owner: marks the item as the only one that shows while the bar is minimised. */
  _setCompact(compact: boolean): void {
    this.setCustomState('compact', compact);
  }

  /** @internal Called by the owner while the search tab is expanded: this item is the one that stays as the small capsule of the previous tab. */
  _setRecall(recall: boolean): void {
    this.setCustomState('recall', recall);
  }

  /**
   * @internal Called by the owner (and by a standalone search tab) while a search tab is expanded. The bar is then no tab list:
   * the compact previous tab is a `button`, and the expanded search tab is `none` (it only holds the field).
   * Back to `tab` when the search tab collapses. A link item ignores it.
   */
  _setRole(role: 'tab' | 'button' | 'none'): void {
    if (role === this.#role) return;
    this.#role = role;
    this.#applyAria();
  }

  /** @internal Called by the owner after the user selected the item (or pressed the item that is already selected). The search tab expands here. */
  _userSelected(): void {}

  /** @internal Called by the owner while a drag is over the item. */
  _setTargeted(targeted: boolean): void {
    this.setCustomState('targeted', targeted);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#owner = findTabOwner(this);
    this.#owner?.tabConnected(this);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#owner = null;
    this._setCompact(false);
    this._setTargeted(false);
    this._setRecall(false);
    this._setRole('tab');
  }

  /** True when the item is a link in a bar of links. */
  get #linkMode(): boolean {
    return (this.#owner ??= findTabOwner(this))?.tabsLinkMode === true;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('selected', this.selected);
    this.setCustomState('disabled', this.disabled);
    this.setCustomState('link', this.#linkMode);
    this.#applyAria();
  }

  /** The role and the ARIA state of the host: a tab, or what the owner asked for (`_setRole`). A link item is no tab. */
  #applyAria(): void {
    const internals = this.internals;
    if (this.#linkMode) {
      // The native link inside is the control; the host only sits in the `<nav>`.
      internals.role = 'none';
      internals.ariaSelected = null;
      internals.ariaDisabled = null;
      internals.ariaLabel = null;
    } else if (this.#role === 'none') {
      // The search tab while it is expanded: it holds the field and is no tab (a control may not sit inside a tab).
      internals.role = 'none';
      internals.ariaSelected = null;
      internals.ariaDisabled = null;
      internals.ariaLabel = null;
    } else {
      internals.role = this.#role;
      // `aria-selected` belongs to a tab only: the compact previous tab beside an expanded search tab is a button.
      internals.ariaSelected = this.#role === 'tab' ? (this.selected ? 'true' : 'false') : null;
      internals.ariaDisabled = this.disabled ? 'true' : null;
      internals.ariaLabel = this.label ? this.label : null;
    }
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // Both can change in one update (`href` and `selected` set together): the mode must be looked at either way.
    if (changed.has('href') || changed.has('disabled') || changed.has('value')) this.#owner?.tabChanged(this);
    if (changed.has('selected')) this.#owner?.tabSelectedChanged(this);
  }

  /** The icon and its badge. */
  #renderIcon(): TemplateResult {
    // The badge keeps its size when the text grows (S05-l), so it is pinned in the styles.
    const icon = html`<slot name="icon"><glass-tabler-icon class="glyph" text-style="title-3" .icon=${this.icon}></glass-tabler-icon></slot>`;
    // Removing an attribute sets the property to `null`, so every string is read through `?? ''` or a truth test.
    const badge = (this.badge ?? '').trim();
    const content =
      badge === ''
        ? icon
        : html`<glass-badge
            class="badge"
            size="small"
            count=${ifDefined(isCount(badge) ? badge : undefined)}
            text=${ifDefined(isCount(badge) ? undefined : badge)}
            >${icon}</glass-badge
          >`;
    return html`<span class="icon" part="icon">${content}</span>`;
  }

  protected override render(): TemplateResult {
    // No white space between the tags: a stray text node would be one more thing to lay out in the bar.
    const inner = html`${this.#renderIcon()}<span class="label" part="label"><slot></slot></span>`;
    if (!this.#linkMode) return html`<div class="base" part="base">${inner}</div>`;
    const name = this.label ? this.label : undefined;
    if (!this.href) {
      // An action in a bar of links: a native button.
      return html`<button class="base" part="base" type="button" aria-label=${ifDefined(name)} ?disabled=${this.disabled}>${inner}</button>`;
    }
    if (this.disabled) {
      // A link without `href` is a placeholder: not focusable and not followed. It is announced as disabled.
      return html`<a class="base" part="base" role="link" aria-disabled="true" aria-label=${ifDefined(name)}>${inner}</a>`;
    }
    return html`<a
      class="base"
      part="base"
      href=${this.href}
      aria-label=${ifDefined(name)}
      aria-current=${ifDefined(this.selected ? 'page' : undefined)}
      >${inner}</a
    >`;
  }
}
