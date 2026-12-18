/**
 * Suggestion list controller: the popup list of an editable combo box, with `aria-activedescendant` (S25).
 *
 * It follows the WAI-ARIA editable combobox pattern with list autocomplete. DOM focus stays on the text input; the list is a
 * popover under the field and the active option is named by `aria-activedescendant` on the input. This is the activedescendant
 * mode that the roving focus engine does not have. The combo box and the token field use it.
 *
 * - Source: the `<option>` children of the host (S25-b). Label is the `label` attribute or the text, value is the `value`
 *   attribute or the label, a `disabled` option is skipped. A MutationObserver keeps the list in step with the children.
 * - Filter (S25-c): `prefix` keeps the options whose label starts with the typed text (case and accents ignored), `none` always
 *   lists them all. The host passes the mode.
 * - Input: the controller sets `role="combobox"`, `aria-autocomplete`, `aria-expanded`, `aria-controls` and
 *   `aria-activedescendant` on the native input and listens to its `keydown`, `input` and `blur`.
 * - Keys: ArrowDown opens and goes to the next option (the first one when it opens), ArrowUp opens and goes to the previous (the
 *   last one when it opens), Alt+ArrowDown opens without moving, Alt+ArrowUp closes, Enter accepts the active option and closes,
 *   Escape closes (with the list closed it calls `clear`), Tab closes without accepting, Home and End stay in the text, typing
 *   opens the list when it has matches and clears the active option. A click on an option accepts it, a press outside closes.
 * - Render: the host adds `list.render()` to its template (anywhere in its shadow root; the popup is in the top layer) and
 *   {@link suggestionListStyles} to its styles. The listbox and its options are drawn in the shadow root of the host, in the same
 *   tree as the input, so that the element references of ARIA are valid.
 *
 * Events: none of its own. The host decides in `accept` what the choice does (and fires its native events).
 *
 * Nothing here runs at load (D: Q24): the popup element is registered, and the listeners are added, when the host connects.
 */
import { css, html, type ReactiveController, type ReactiveControllerHost, type TemplateResult } from 'lit';
import { ref } from 'lit/directives/ref.js';
import { setAriaActiveDescendant, setAriaElements } from '../a11y/aria';
import { resolveLocale } from '../locale/resolve';
import { isComposing } from './key-map';
import { defineSuggestionPopup, type GlassSuggestionPopup } from './suggestion-popup';

/** How the list is filtered: by the typed prefix (default), or not at all (the full list, like NSComboBox). */
export type GlassSuggestionFilter = 'prefix' | 'none';

/** One choice of the list: an `<option>` child of the host. */
export interface GlassSuggestion {
  /** Stable id of the option element in the list. */
  readonly id: string;
  /** The text shown, and matched against the typed text. */
  readonly label: string;
  /** The value of the option: its `value` attribute, else its label. */
  readonly value: string;
}

/** Options of {@link SuggestionListController}. */
export interface SuggestionListControllerOptions {
  /** The native text input the list belongs to, or `null` before the first render. Called fresh each time. */
  input: () => HTMLInputElement | null;
  /** The element the list opens under (the visible field). It must be in the same tree as the list. Default: the input. */
  anchor?: () => Element | null;
  /** The filter mode. Default `prefix`. */
  filter?: () => GlassSuggestionFilter;
  /** Called when the user accepts a suggestion (Enter on the active option, or a click). The host sets its value and fires its events. */
  accept: (suggestion: GlassSuggestion) => void;
  /** False while the host is disabled or read-only: the list stays closed. Default true. */
  enabled?: () => boolean;
  /** Called on Escape with the list closed and text in the input. Default: nothing. */
  clear?: () => void;
  /**
   * Where the `input` event of the text is heard. `host` (default) is after the form mixin read the control, which a
   * text input wrapped by the mixin needs. A host that does not wrap the input with the mixin (the token field) says
   * `input`, so it can hide that event from outside listeners.
   */
  inputOn?: 'host' | 'input';
}

/** A Lit element: the host of the controller, with the root its template is drawn in. */
type SuggestionHost = ReactiveControllerHost & HTMLElement & { readonly renderRoot: HTMLElement | DocumentFragment };

/** Counter of the ids. A module-level `let` runs nothing at load. */
let listCount = 0;

/** The `<option>` children that count, as plain data. */
function readOptions(host: HTMLElement, base: string): GlassSuggestion[] {
  const out: GlassSuggestion[] = [];
  for (const option of host.querySelectorAll<HTMLOptionElement>(':scope > option')) {
    if (option.disabled) continue;
    const label = option.getAttribute('label') ?? option.textContent.replace(/\s+/g, ' ').trim();
    out.push({ id: `${base}-option-${out.length}`, label, value: option.getAttribute('value') ?? label });
  }
  return out;
}

/** The `mousedown` of a press in the list must not take the focus from the input. */
function keepFocus(event: Event): void {
  event.preventDefault();
}

/**
 * Suggestion list behaviour for a host that has a native text input in its shadow root.
 * Create it in the host constructor: `readonly list = new SuggestionListController(this, { input, accept })`.
 */
export class SuggestionListController implements ReactiveController {
  readonly #host: SuggestionHost;
  readonly #options: SuggestionListControllerOptions;
  readonly #base = `glass-suggestions-${++listCount}`;
  #all: GlassSuggestion[] = [];
  #open = false;
  /** True while the host's `accept` runs. */
  #accepting = false;
  #silent = false;
  #composing = false;
  /** Index in the visible suggestions of the active option, or -1. */
  #active = -1;
  #popup: GlassSuggestionPopup | null = null;
  #listbox: HTMLElement | null = null;
  /** The input the listeners are on. */
  #bound: HTMLInputElement | null = null;
  #observer: MutationObserver | null = null;
  /** The active option the input was last scrolled to. */
  #scrolled: string | null = null;

  constructor(host: SuggestionHost, options: SuggestionListControllerOptions) {
    this.#host = host;
    this.#options = options;
    host.addController(this);
  }

  /** True while the list is open. */
  get isOpen(): boolean {
    return this.#open;
  }

  /** The suggestions that match the typed text now (all of them with filter `none` or empty text). */
  get suggestions(): GlassSuggestion[] {
    const text = this.#options.input()?.value ?? '';
    if (this.#filter === 'none' || text === '') return this.#all;
    const locale = resolveLocale(this.#host);
    const typed = text.toLocaleLowerCase(locale);
    return this.#all.filter((s) => s.label.toLocaleLowerCase(locale).startsWith(typed));
  }

  /** The active suggestion, or `null` when none is. */
  get active(): GlassSuggestion | null {
    return this.#open ? (this.suggestions[this.#active] ?? null) : null;
  }

  /** Opens the list. Returns false when it cannot open: disabled, nothing to show, or no popup yet. */
  open(): boolean {
    if (this.#open) return true;
    const popup = this.#popup;
    if (!this.#enabled || !popup || this.suggestions.length === 0) return false;
    try {
      popup.layer.show(this.#options.anchor?.() ?? this.#options.input() ?? undefined);
    } catch {
      // A popup that is not connected cannot be shown.
      return false;
    }
    this.#open = true;
    this.#active = -1;
    document.addEventListener('pointerdown', this.#onDocumentPointerDown, true);
    this.#host.requestUpdate();
    return true;
  }

  /** Closes the list and forgets the active option. */
  close(): void {
    document.removeEventListener('pointerdown', this.#onDocumentPointerDown, true);
    this.#active = -1;
    if (this.#popup?.layer.open) this.#popup.layer.hide();
    if (!this.#open) return;
    this.#open = false;
    this.#host.requestUpdate();
  }

  /** Opens a closed list and closes an open one. */
  toggle(): void {
    if (this.#open) this.close();
    else this.open();
  }

  /** Lit lifecycle: registers the popup element, reads the options and starts watching them. */
  hostConnected(): void {
    defineSuggestionPopup();
    if (this.#options.inputOn !== 'input') this.#host.addEventListener('input', this.#onInput);
    this.#all = readOptions(this.#host, this.#base);
    this.#observer = new MutationObserver(this.#onMutation);
    this.#observer.observe(this.#host, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['label', 'value', 'disabled'],
    });
  }

  /** Lit lifecycle: removes every listener and observer, and closes the list. */
  hostDisconnected(): void {
    this.#observer?.disconnect();
    this.#observer = null;
    this.#host.removeEventListener('input', this.#onInput);
    document.removeEventListener('pointerdown', this.#onDocumentPointerDown, true);
    this.#unbind();
    this.#open = false;
    this.#active = -1;
  }

  /** Lit lifecycle: puts the combobox attributes on the input and listens to it. */
  hostUpdated(): void {
    if (!this.#enabled && this.#open) this.close();
    const input = this.#options.input();
    if (input !== this.#bound) {
      this.#unbind();
      if (input) {
        input.addEventListener('keydown', this.#onKeyDown);
        input.addEventListener('blur', this.#onBlur);
        input.addEventListener('compositionstart', this.#onCompositionStart);
        input.addEventListener('compositionend', this.#onCompositionEnd);
        if (this.#options.inputOn === 'input') input.addEventListener('input', this.#onInput);
        this.#bound = input;
      }
    }
    if (!input) return;
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', this.#filter === 'none' ? 'none' : 'list');
    input.setAttribute('aria-expanded', String(this.#open));
    const listbox = this.#listbox;
    setAriaElements(input, 'ariaControlsElements', listbox ? [listbox] : null);
    this.#nameListbox(input, listbox);
    const active = this.#open && this.#active >= 0 ? this.suggestions[this.#active] : undefined;
    const element = active ? this.#host.renderRoot.querySelector<HTMLElement>(`[id="${active.id}"]`) : null;
    setAriaActiveDescendant(input, element);
    if (element && this.#scrolled !== element.id) element.scrollIntoView({ block: 'nearest' });
    this.#scrolled = element?.id ?? null;
  }

  /** The popup with the listbox. Put it in the template of the host. */
  render(): TemplateResult {
    const list = this.#open ? this.suggestions : [];
    return html`<glass-suggestion-popup part="suggestions" ${ref(this.#onPopup)} @toggle=${this.#onToggle}>
      <div
        class="suggestion-list"
        part="listbox"
        role="listbox"
        id=${`${this.#base}-listbox`}
        ${ref(this.#onListbox)}
        @mousedown=${keepFocus}
        @click=${this.#onClick}
      >
        ${list.map(
          (suggestion, index) => html`<div
            class="suggestion"
            part="option"
            role="option"
            id=${suggestion.id}
            data-index=${index}
            aria-selected=${index === this.#active ? 'true' : 'false'}
          >
            ${suggestion.label}
          </div>`,
        )}
      </div>
    </glass-suggestion-popup>`;
  }

  get #filter(): GlassSuggestionFilter {
    return this.#options.filter?.() === 'none' ? 'none' : 'prefix';
  }

  get #enabled(): boolean {
    return this.#options.enabled?.() ?? true;
  }

  #unbind(): void {
    const input = this.#bound;
    if (!input) return;
    input.removeEventListener('keydown', this.#onKeyDown);
    input.removeEventListener('blur', this.#onBlur);
    input.removeEventListener('compositionstart', this.#onCompositionStart);
    input.removeEventListener('compositionend', this.#onCompositionEnd);
    input.removeEventListener('input', this.#onInput);
    this.#bound = null;
  }

  /** The listbox has the name of the input (`aria-label`, or the label elements). */
  #nameListbox(input: HTMLInputElement, listbox: HTMLElement | null): void {
    if (!listbox) return;
    const labelledBy = input.ariaLabelledByElements;
    setAriaElements(listbox, 'ariaLabelledByElements', labelledBy ? [...labelledBy] : null);
    listbox.ariaLabel = labelledBy && labelledBy.length > 0 ? null : input.ariaLabel;
  }

  readonly #onPopup = (element?: Element): void => {
    this.#popup = (element as GlassSuggestionPopup | undefined) ?? null;
  };

  readonly #onListbox = (element?: Element): void => {
    this.#listbox = (element as HTMLElement | undefined) ?? null;
  };

  /** The popup closed without us (the host left the document, the browser hid it): the state follows. */
  readonly #onToggle = (event: Event): void => {
    const state = (event as Event & { newState?: string }).newState;
    if (state === 'closed' && this.#open) this.close();
  };

  readonly #onMutation = (): void => {
    this.#all = readOptions(this.#host, this.#base);
    if (this.#open && this.suggestions.length === 0) this.close();
    else {
      this.#active = Math.min(this.#active, this.suggestions.length - 1);
      this.#host.requestUpdate();
    }
  };

  #setActive(index: number): void {
    this.#active = index;
    this.#host.requestUpdate();
  }

  #move(delta: 1 | -1): void {
    const count = this.suggestions.length;
    if (count === 0) return;
    if (this.#active < 0) this.#setActive(delta > 0 ? 0 : count - 1);
    else this.#setActive(Math.max(0, Math.min(count - 1, this.#active + delta)));
  }

  #accept(suggestion: GlassSuggestion): void {
    this.close();
    // The host sets the text and fires `input`: that input must not open the list again.
    this.#accepting = true;
    try {
      this.#options.accept(suggestion);
    } finally {
      this.#accepting = false;
    }
  }

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || isComposing(event) || !this.#enabled) return;
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (event.altKey) this.open();
        else if (!this.#open) {
          if (this.open()) this.#setActive(0);
        } else this.#move(1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (event.altKey) this.close();
        else if (!this.#open) {
          if (this.open()) this.#setActive(this.suggestions.length - 1);
        } else this.#move(-1);
        break;
      case 'Enter': {
        const active = this.active;
        if (!active) break;
        event.preventDefault();
        this.#accept(active);
        break;
      }
      case 'Escape':
        if (event.altKey) break;
        if (this.#open) {
          event.preventDefault();
          event.stopPropagation();
          this.close();
        } else if (this.#options.clear && (this.#options.input()?.value ?? '') !== '') {
          event.preventDefault();
          event.stopPropagation();
          // The clear fires `input`, which would open the list again (an empty text matches every option): it is silent here.
          this.#silent = true;
          try {
            this.#options.clear();
          } finally {
            this.#silent = false;
          }
        }
        break;
      case 'Tab':
        this.close();
        break;
    }
  };

  /** Typing: the list opens when something matches, and no option is active (the text is the choice). */
  readonly #onInput = (event: Event): void => {
    // Listened to on the host, not on the input: the form mixin reads the control on the shadow root, which comes first. A
    // render that this handler starts must not run before the value was read, or it would write the old value back.
    if (event.composedPath()[0] !== this.#bound) return;
    // Text that an input method is still composing is not a query yet: the list follows once it ends.
    if (this.#composing || (event as InputEvent).isComposing) return;
    this.#refresh();
  };

  readonly #onCompositionStart = (): void => {
    this.#composing = true;
  };

  readonly #onCompositionEnd = (): void => {
    this.#composing = false;
    this.#refresh();
  };

  /** The text changed: open the list, or close it when nothing matches. Not for a clear or an accept (they are silent). */
  #refresh(): void {
    if (!this.#enabled || this.#accepting || this.#silent) return;
    this.#active = -1;
    // Only a text with no match closes the list: an empty text matches every option.
    if (this.#open) {
      if (this.suggestions.length === 0) this.close();
      else this.#host.requestUpdate();
    } else this.open();
  }

  readonly #onBlur = (): void => {
    this.close();
  };

  /** A press outside the field and the list closes it. A press on the field (its chevron button) is the host's. */
  readonly #onDocumentPointerDown = (event: PointerEvent): void => {
    const path = event.composedPath();
    const anchor = this.#options.anchor?.() ?? this.#options.input();
    if ((anchor && path.includes(anchor)) || (this.#popup && path.includes(this.#popup))) return;
    this.close();
  };

  readonly #onClick = (event: MouseEvent): void => {
    const target = (event.target as Element | null)?.closest<HTMLElement>('[role="option"]');
    if (!target) return;
    const suggestion = this.suggestions[Number(target.dataset.index)];
    if (suggestion) this.#accept(suggestion);
  };
}

/**
 * Styles of the list that {@link SuggestionListController.render} draws. Add them to the `static styles` of the host: the
 * listbox is a child of the popup, drawn in the shadow root of the host, so the host styles it. Tokens only, logical properties.
 *
 * The active option has the `fill` colour behind its label (white text on the accent colour does not reach 4.5:1 contrast). In
 * forced colours it is `Highlight` with `HighlightText`.
 */
export const suggestionListStyles = css`
  .suggestion-list {
    box-sizing: border-box;
    max-block-size: calc(var(--glass-size-menu-item-height) * 8 + var(--glass-space-menu-block) * 2);
    overflow-y: auto;
    padding: var(--glass-space-menu-block);
    color: var(--glass-color-label);
    font-family: var(--glass-font-sans);
    font-size: var(--glass-font-body-size);
    line-height: var(--glass-font-body-line-height);
    letter-spacing: var(--glass-font-body-tracking);
    cursor: default;
  }
  .suggestion {
    display: flex;
    align-items: center;
    box-sizing: border-box;
    min-block-size: var(--glass-size-menu-item-height);
    padding-inline: var(--glass-space-menu-inline);
    border-radius: var(--glass-radius-menu-inner);
    cursor: pointer;
  }
  .suggestion[aria-selected='true'] {
    background: var(--glass-color-fill);
  }
  @media (forced-colors: active) {
    .suggestion[aria-selected='true'] {
      forced-color-adjust: none;
      background: Highlight;
      color: HighlightText;
    }
  }
`;
