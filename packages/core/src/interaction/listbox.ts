/**
 * Listbox controller: selection, keys, pointer and typeahead for a list of options (G12b).
 *
 * Follows the WAI-ARIA listbox pattern on top of roving focus. The host sets `role="listbox"` and
 * `aria-multiselectable`, the items carry `role="option"`. The controller keeps `aria-selected` on every item and
 * treats that attribute as the selection state, so an author can preselect with `aria-selected="true"`.
 *
 * Events are native only (D: P6). After a user action that really changed the selection the host dispatches
 * `input` and then `change`, like a native `<select>`. Programmatic `select()` fires nothing.
 *
 * Nothing here runs at load (D: Q24): listeners are added when the host connects.
 */
import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { resolveDirection } from '../locale/resolve';
import { hasPrimaryModifier, isComposing, isSelectAll, isTypeaheadKey, navigationAction, SELECT_KEYS, type GlassOrientation } from './key-map';
import { RovingFocusController } from './roving-focus';
import { Typeahead } from './typeahead';

/** Options of {@link ListboxController}. */
export interface ListboxControllerOptions {
  /** The current options, in order. Called fresh each time. */
  items: () => HTMLElement[];
  /** Which arrow keys move focus. Vertical by default. */
  orientation?: GlassOrientation | (() => GlassOrientation);
  /** Whether focus wraps around at the ends. False by default. */
  wrap?: boolean | (() => boolean);
  /** True for an option that cannot be reached. Default: the `disabled` attribute or `aria-disabled="true"`. */
  isDisabled?: (item: HTMLElement) => boolean;
  /** True when several options can be selected. False by default. */
  multiple?: () => boolean;
  /** True when moving focus selects the focused option. Default: true for single, false for multiple. */
  selectionFollowsFocus?: () => boolean;
  /** Called with the new selection after a user action or `select()`. For host state, it is not an event. */
  onSelectionChange?: (selected: HTMLElement[]) => void;
  /** True for a click that is not a selection click, for example one on a button inside an option. Default: none. */
  ignoreClick?: (event: MouseEvent) => boolean;
  /**
   * False for an item that can take focus but is never selected: a group header of a tree. Focus moves to it like to any
   * item, but it gets no `aria-selected`, focus does not select it, and Enter, Space and a click leave it to the browser.
   * Default: every item can be selected.
   */
  isSelectable?: (item: HTMLElement) => boolean;
}

/**
 * Listbox behaviour for a host element.
 * Create it in the component constructor: `readonly listbox = new ListboxController(this, { items })`.
 */
export class ListboxController implements ReactiveController {
  readonly #host: ReactiveControllerHost & HTMLElement;
  readonly #options: ListboxControllerOptions;
  readonly #typeahead = new Typeahead();
  /** The roving focus controller that holds the active option. */
  readonly roving: RovingFocusController;
  #anchor: HTMLElement | null = null;
  #pointerType = 'mouse';
  #activeBeforePointer: HTMLElement | null = null;
  #initialised = false;

  constructor(host: ReactiveControllerHost & HTMLElement, options: ListboxControllerOptions) {
    this.#host = host;
    this.#options = options;
    this.roving = new RovingFocusController(host, {
      items: options.items,
      orientation: options.orientation,
      wrap: options.wrap,
      isDisabled: options.isDisabled,
      handleKeys: false,
      pageKeys: true,
      onSync: () => this.#onSync(),
    });
    host.addController(this);
  }

  /** The selected options, in list order. */
  get selected(): HTMLElement[] {
    return this.#options.items().filter((item) => this.isSelected(item));
  }

  /** True when the option is selected. */
  isSelected(item: HTMLElement): boolean {
    return item.getAttribute('aria-selected') === 'true';
  }

  /** Selects exactly these options. Fires no events. A single listbox keeps only the first. */
  select(items: HTMLElement[]): void {
    const list = this.#multiple ? items : items.slice(0, 1);
    this.#write(list);
    const first = list.find((item) => !this.roving.isDisabled(item));
    if (first && !this.#host.matches(':focus-within')) this.roving.setActive(first);
    this.#options.onSelectionChange?.(this.selected);
  }

  /**
   * Selects exactly these options as an act of the user (a key the host handles itself, a tree item that closes over a selected child):
   * when that changes the selection the host dispatches `input` and then `change`. A single listbox keeps only the first.
   */
  selectByUser(items: HTMLElement[]): void {
    const list = this.#multiple ? items : items.slice(0, 1);
    this.#commit(list);
    this.#anchor = list[0] ?? null;
  }

  /** Applies `aria-selected` and the roving tabindex again. Call it after the options changed. */
  sync(): void {
    this.roving.sync();
  }

  /** Lit lifecycle: starts listening on the host. */
  hostConnected(): void {
    const host = this.#host;
    host.addEventListener('keydown', this.#onKeyDown);
    host.addEventListener('pointerdown', this.#onPointerDown);
    host.addEventListener('click', this.#onClick);
  }

  /** Lit lifecycle: removes every listener. */
  hostDisconnected(): void {
    const host = this.#host;
    host.removeEventListener('keydown', this.#onKeyDown);
    host.removeEventListener('pointerdown', this.#onPointerDown);
    host.removeEventListener('click', this.#onClick);
    this.#typeahead.reset();
  }

  get #multiple(): boolean {
    return this.#options.multiple?.() ?? false;
  }

  get #follows(): boolean {
    return this.#options.selectionFollowsFocus?.() ?? !this.#multiple;
  }

  /** True when the item can be selected (a group header of a tree cannot). */
  #selectable(item: HTMLElement): boolean {
    return this.#options.isSelectable?.(item) ?? true;
  }

  #onSync(): void {
    const items = this.#options.items();
    for (const item of items) if (this.#selectable(item) && !item.hasAttribute('aria-selected')) item.setAttribute('aria-selected', 'false');
    if (!this.#initialised && items.length > 0) {
      this.#initialised = true;
      // The first Tab lands on the selected option.
      const selected = this.selected.find((item) => !this.roving.isDisabled(item));
      if (selected) this.roving.setActive(selected);
    }
  }

  #write(selected: HTMLElement[]): void {
    // A set lookup: a list of thousands of options is one pass, not rows times selected.
    const on = new Set(selected);
    for (const item of this.#options.items()) if (this.#selectable(item)) item.setAttribute('aria-selected', String(on.has(item)));
  }

  /** Applies a selection that came from the user and tells the host when it really changed. */
  #commit(next: HTMLElement[]): void {
    const before = this.selected;
    const wanted = new Set(next);
    const same = before.length === next.length && before.every((item) => wanted.has(item));
    if (same) return;
    this.#write(next);
    this.#options.onSelectionChange?.(this.selected);
    this.#host.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    this.#host.dispatchEvent(new Event('change', { bubbles: true }));
  }

  #toggle(item: HTMLElement): HTMLElement[] {
    const current = this.selected;
    return current.includes(item) ? current.filter((i) => i !== item) : [...current, item];
  }

  /** The options of `items` that are not in `remove`, in one pass. */
  #without(items: readonly HTMLElement[], remove: readonly HTMLElement[]): HTMLElement[] {
    const out = new Set(remove);
    return items.filter((item) => !out.has(item));
  }

  /** The enabled options between two options, both included. */
  #range(a: HTMLElement, b: HTMLElement): HTMLElement[] {
    const items = this.#options.items();
    const from = items.indexOf(a);
    const to = items.indexOf(b);
    if (from < 0 || to < 0) return [b];
    const [low, high] = from <= to ? [from, to] : [to, from];
    return items.slice(low, high + 1).filter((item) => !this.roving.isDisabled(item) && this.#selectable(item));
  }

  #union(a: HTMLElement[], b: HTMLElement[]): HTMLElement[] {
    const wanted = new Set([...a, ...b]);
    return this.#options.items().filter((item) => wanted.has(item));
  }

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.altKey || isComposing(event)) return;
    // Keys from anything that is not an option (a filter input slotted into the listbox) belong to that element.
    if (event.composedPath()[0] !== this.roving.itemFromEvent(event)) return;
    const multiple = this.#multiple;
    const primary = hasPrimaryModifier(event);
    const active = this.roving.active;

    if (multiple && isSelectAll(event)) {
      event.preventDefault();
      const enabled = this.roving.enabledItems.filter((item) => this.#selectable(item));
      const all = enabled.length > 0 && enabled.every((item) => this.isSelected(item));
      this.#commit(all ? this.#without(this.selected, enabled) : this.#union(this.selected, enabled));
      return;
    }

    const typing = isTypeaheadKey(event);
    const isSpace = event.key === ' ';
    if (typing && (!isSpace || this.#typeahead.active)) {
      this.#typeaheadKey(event);
      return;
    }

    const action = navigationAction(event, this.roving.orientation, resolveDirection(this.#host));
    if (action) {
      // Control or Command is only handled as the primary modifier. Anything else is left to the browser.
      if ((event.ctrlKey || event.metaKey) && !primary) return;
      event.preventDefault();
      const edge = action === 'first' || action === 'last';
      // A page key extends like an edge key: the range from the anchor to where focus lands.
      const ranged = edge || action === 'pageUp' || action === 'pageDown';
      const before = active;
      if (multiple && event.shiftKey && primary && edge) {
        // Primary + Shift + Home or End selects from the focused option to the first or last.
        const target = this.roving.move(action);
        if (before && target) this.#commit(this.#union(this.selected, this.#range(before, target)));
        this.#anchor = target;
        return;
      }
      const target = this.roving.move(action);
      if (!target) return;
      if (primary) return;
      if (multiple && event.shiftKey) {
        if (ranged) this.#commit(this.#range(this.#anchor ?? before ?? target, target));
        else {
          // At an end with wrap off the focus did not move: nothing to extend.
          if (target === before) return;
          this.#commit(this.#toggle(target));
          this.#anchor = target;
        }
        return;
      }
      if (this.#follows && this.#selectable(target)) {
        this.#commit([target]);
        this.#anchor = target;
      }
      return;
    }

    if (isSpace || SELECT_KEYS.includes(event.key)) {
      if (event.ctrlKey || event.metaKey) return;
      if (!active || this.roving.isDisabled(active)) return;
      // A group header takes no selection: the key is left to the browser (the summary toggles).
      if (!this.#selectable(active)) return;
      event.preventDefault();
      if (multiple && isSpace && event.shiftKey) {
        // Shift + Space selects the range from the anchor and keeps the anchor.
        this.#commit(this.#union(this.selected, this.#range(this.#anchor ?? active, active)));
        return;
      }
      this.#commit(multiple ? this.#toggle(active) : [active]);
      this.#anchor = active;
    }
  };

  #typeaheadKey(event: KeyboardEvent): void {
    const hit = this.#typeahead.match(
      event.key,
      event.timeStamp,
      this.#options.items(),
      this.roving.active,
      (item) => this.roving.isDisabled(item),
    );
    // A search keeps the key, so the page does not scroll with Space.
    if (hit || event.key === ' ') event.preventDefault();
    if (!hit) return;
    this.roving.setActive(hit, { focus: true });
    if (this.#follows && this.#selectable(hit)) {
      this.#commit([hit]);
      this.#anchor = hit;
    }
  }

  readonly #onPointerDown = (event: PointerEvent): void => {
    this.#pointerType = event.pointerType;
    // Pointer focus makes the clicked option active before the click event, so remember where focus was.
    this.#activeBeforePointer = this.roving.active;
  };

  readonly #onClick = (event: MouseEvent): void => {
    if (this.#options.ignoreClick?.(event)) return;
    const item = this.roving.itemFromEvent(event);
    if (!item || this.roving.isDisabled(item)) return;
    const before = this.#activeBeforePointer ?? this.roving.active;
    this.#activeBeforePointer = null;
    this.roving.setActive(item, { focus: true });
    this.#typeahead.reset();
    if (!this.#selectable(item)) return;
    if (!this.#multiple) {
      this.#commit([item]);
    } else if (event.shiftKey) {
      this.#commit(this.#range(this.#anchor ?? before ?? item, item));
      return;
    } else if (hasPrimaryModifier(event) || (this.#pointerType === 'touch' && !this.#follows)) {
      // A touch tap toggles, except where the selection follows the focus (a column view): there a tap is the way to browse.
      this.#commit(this.#toggle(item));
    } else {
      this.#commit([item]);
    }
    this.#anchor = item;
  };
}
