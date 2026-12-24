import { html, nothing, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { announce } from '../../a11y/announce';
import { setAriaActiveDescendant, setAriaElements } from '../../a11y/aria';
import { GlassDialogBase } from '../../bases/dialog-base';
import { findRowOwner, registerRowOwner, type GlassRowOwner } from '../../bases/row-base';
import { devWarn } from '../../config/dev';
import { resolveSetting } from '../../config/resolve';
import { isControl } from '../../interaction/inner-control';
import { isComposing } from '../../interaction/key-map';
import { matchesKeys } from '../../interaction/keys';
import { trackKeyboardInset } from '../../layout/keyboard-inset';
import { resolveLocale } from '../../locale/resolve';
import { DEFAULT_COMMAND_PALETTE_LABELS } from '../../locale/strings';
import type { MotionMap } from '../../motion/motion-map';
import { parentFor, topModal } from '../../overlay/modal-manager';
import { GlassListRow } from '../list-row/list-row';
import { GlassListSection } from '../list-section/list-section';
import { GlassSearchField } from '../search-field/search-field';
import { GlassSurface } from '../surface/surface';
import { commandPaletteStyles } from './command-palette.styles';

/** How the palette filters its commands: by the typed words (default), or not at all (the app does it). */
export type GlassCommandPaletteFilter = 'contains' | 'none';

const FILTERS: readonly GlassCommandPaletteFilter[] = ['contains', 'none'];

/** How long the typing must pause before the result is announced: a screen reader says the letters and the active command first. */
const RESULT_DELAY_MS = 500;

/** What a change in the light DOM must touch to count: the text, the rows, and the attributes that hide, block or describe one. */
const OBSERVED: MutationObserverInit = {
  childList: true,
  subtree: true,
  characterData: true,
  attributes: true,
  attributeFilter: ['disabled', 'hidden', 'keywords', 'slot'],
};

/**
 * A command palette (extra, P18; C4-21): search and run the commands of an app, in the style of Spotlight. It is a modal native
 * `<dialog>` in the top layer (see {@link GlassDialogBase}: `open`, `show()`, `close()`, `requestClose()`, `closedby`, `returnValue`,
 * and the `cancel`, `close`, `beforetoggle` and `toggle` events on the host) with a search field above a listbox, on a `glass-surface`.
 *
 * - **Commands.** The default slot holds `glass-list-row` elements, directly or in `glass-list-section` groups with a `header`. The slots
 *   of the row are used as they are: `leading` for an icon, `subtitle`, and `trailing` for a `glass-kbd` with the shortcut.
 * - **Running one.** Enter runs the active command, a click runs the one under the pointer. Both are one native `click` on the row, so
 *   the app listens on the row. Then the palette closes with the `value` of the row (else its title) as `returnValue`, without a
 *   `cancel`; so one `close` listener on the palette can do it all. `preventDefault()` on the click keeps the palette open. A
 *   `disabled` row is skipped, and its click reaches nobody. A palette that was cancelled closes with an empty `returnValue`.
 * - **Search.** Typing filters: a command stays when every typed word is somewhere in its text, its `keywords` attribute (words that are
 *   not shown) or the header of its section. Case and accents do not count. `filter="none"` turns it off for an app that searches
 *   itself (on a server): listen to the native `input`, read `query`, and replace the rows. Set `loading` while it fetches, so an
 *   empty list does not say "No results". The query is empty again after a close.
 * - **Shortcut.** `shortcut="mod+k"` opens the palette from anywhere on the page, and closes it again. There is none by default:
 *   the app picks one that is free. A key that something else handled (`preventDefault()`) is left alone, a shortcut without a
 *   modifier does not open while the user types, and none opens over a modal that the palette is not a part of. A button opens it with
 *   `commandfor` and `command="--show"`.
 * - **Keyboard** (APG combobox with a listbox popup, automatic selection). The focus stays in the search field and `aria-activedescendant` names the
 *   active command. The first match is active, so Enter runs the best one. ArrowDown and ArrowUp move and stop at the ends, PageDown and
 *   PageUp move by what fits; Home, End, Left and Right stay in the text. Esc clears the text first (the search field), then closes.
 *   On a close the focus goes back to where it was.
 * - **Names.** `aria-label` or `aria-labelledby` on the host names the dialog, the search field and the list. When the typing pauses the
 *   number of results is announced (`count-label`), or that there are none.
 * - **Place.** In the upper part of the window, so the field does not move while the list grows and shrinks; at the top edge in a narrow or
 *   low window. The list scrolls, and the palette ends above the on-screen keyboard. macOS does not dim the page, as Spotlight.
 * - **Motion.** It settles from a little smaller and fades. Reduce Motion: a fade.
 *
 * @example
 * // <button commandfor="palette" command="--show">Commands</button>
 * // <glass-command-palette id="palette" shortcut="mod+k" aria-label="Commands">
 * //   <glass-list-section>
 * //     <span slot="header">File</span>
 * //     <glass-list-row value="new" keywords="create add">New document<glass-kbd slot="trailing" keys="mod+n"></glass-kbd></glass-list-row>
 * //   </glass-list-section>
 * // </glass-command-palette>
 * // palette.addEventListener('close', () => run(palette.returnValue)); // "new", or "" when cancelled
 *
 * @tagname glass-command-palette
 *
 * @slot - The commands: `glass-list-row` elements, directly or in `glass-list-section` groups.
 * @slot empty - What shows when no command matches. Wins over `empty-label`.
 *
 * @csspart surface - The `glass-surface` that is the body of the palette.
 * @csspart body - The box inside the surface.
 * @csspart field - The search field (a `glass-search-field`).
 * @csspart listbox - The scrolling list of commands.
 * @csspart empty - The box of the text that shows when no command matches.
 *
 * @cssstate empty - No command matches the query.
 *
 * @attr {'any' | 'closerequest' | 'none'} closedby - Who may close the palette besides a command. Default `any`: Esc and a tap outside.
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Glass method of the body (setting).
 * @attr {string} glass-level - See-through level of the body (setting).
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 *
 * @fires input - The user changed the text of the search field. Native event of the inner input; `query` has the new text.
 */
export class GlassCommandPalette extends GlassDialogBase implements GlassRowOwner {
  static tagName = 'glass-command-palette';

  /** @internal The elements the template uses, and the rows and sections the app puts in it. `define(GlassCommandPalette)` registers them first (G26-e). */
  static dependencies = [GlassSurface, GlassSearchField, GlassListRow, GlassListSection];

  static override styles: CSSResultGroup = [GlassDialogBase.styles, commandPaletteStyles];

  /** @internal The rows are parts of the palette: they take the settings of the host (see `config/resolve.ts`). */
  static slottedArea = true;

  /** The scale and the fade are CSS transitions of the dialog with these tokens; `state` is the highlight of the active row. */
  static override motion: MotionMap = {
    enter: { token: 'spring.snappy' },
    exit: { token: 'fade' },
    state: { token: 'fade' },
  };

  /** The keys that open and close the palette from anywhere on the page, such as `mod+k` (`mod` is Command on Apple devices, Control elsewhere). Default: none. */
  @property({ reflect: true })
  accessor shortcut = '';

  /** The text in the search field. The user changes it (native `input`), code may set it. A close empties it. */
  @property()
  accessor query = '';

  /** `contains` (default) shows the commands that hold every typed word, `none` shows all rows: the app filters. */
  @property({ reflect: true })
  accessor filter: GlassCommandPaletteFilter = 'contains';

  /** The hint in the empty search field. Default `Search`. */
  @property()
  accessor placeholder = '';

  /** The accessible name of the clear button of the search field. Default `Clear`. */
  @property({ attribute: 'clear-label' })
  accessor clearLabel = '';

  /** The text that shows, and is announced, when no command matches. Default `No results`. */
  @property({ attribute: 'empty-label' })
  accessor emptyLabel = '';

  /** What a screen reader hears after a search, a template: `{count}` is the number of commands that show. Default `Results: {count}`. */
  @property({ attribute: 'count-label' })
  accessor countLabel = '';

  /** The app is fetching commands (`filter="none"`): the list is `aria-busy`, and nothing says that there are no results. */
  @property({ type: Boolean, reflect: true })
  accessor loading = false;

  /** The commands that show, in order. */
  #visible: GlassListRow[] = [];
  #active: GlassListRow | null = null;
  /** The user moved to the active command: it stays active when the rows change, else the first one is. */
  #moved = false;
  #mutations: MutationObserver | undefined;
  #stopKeyboard: (() => void) | undefined;
  /** Where the pointer was at its last move: rows that scroll under a pointer that stands still do not take the highlight. */
  #pointer = '';
  #rowSettings: string | undefined;
  #detailWarned = false;
  /** The rows and sections that know this palette is their owner. */
  readonly #adopted = new WeakSet<Element>();
  /** The result of the search that a screen reader was told, or is about to be: the same one is not said again for the next letter. */
  #result = '';
  #resultTimer: ReturnType<typeof setTimeout> | undefined;
  /** The query at the start of the exit: it goes when the palette is opened again before it has closed. */
  #leavingQuery: string | null = null;

  constructor() {
    super();
    this.closedBy = 'any';
    registerRowOwner(this);
    this.addEventListener('click', this.#blockDisabled, { capture: true });
    this.addEventListener('click', this.#onClick);
  }

  // The owner of the rows (`GlassRowOwner`)

  /** True: the rows are the options of a listbox. */
  get rowsSelectable(): boolean {
    return true;
  }

  /** False: a row that comes in does not animate, because the list changes at every key. */
  get rowsSettled(): boolean {
    return false;
  }

  /** Nothing to do: a command is run, not selected. */
  rowSelectedChanged(): void {}

  /** A row connected: the palette reads its rows again. */
  rowConnected(): void {
    this.requestUpdate();
  }

  /** Never: see `rowsSettled`. */
  rowIsNew(): boolean {
    return false;
  }

  /** A row asked for the `detail` button: an option holds no controls, so it is not drawn. Warns once. */
  rowDetailRefused(): void {
    if (this.#detailWarned) return;
    this.#detailWarned = true;
    devWarn('accessory="detail" is not drawn in a <glass-command-palette>: an option holds no controls.');
  }

  // Lifecycle

  override connectedCallback(): void {
    super.connectedCallback();
    this.#mutations ??= new MutationObserver(() => this.requestUpdate());
    this.#mutations.observe(this, OBSERVED);
    document.addEventListener('keydown', this.#onShortcut);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#mutations?.disconnect();
    document.removeEventListener('keydown', this.#onShortcut);
  }

  protected override didOpen(): void {
    super.didOpen();
    // Opened again during the exit: there was no close, so what the last open took is still there. A query the app set since then stays.
    this.#stopKeyboard?.();
    if (this.#leavingQuery !== null && this.query === this.#leavingQuery) this.query = '';
    this.#leavingQuery = null;
    this.#stopKeyboard = trackKeyboardInset(this);
    this.#moved = false;
    this.#pointer = '';
    this.#setActive(this.#firstEnabled());
    this.#field?.focus({ preventScroll: true });
  }

  protected override exitMotion(): Promise<unknown> {
    this.#leavingQuery = this.query;
    return super.exitMotion();
  }

  protected override didClose(): void {
    super.didClose();
    this.#stopKeyboard?.();
    this.#stopKeyboard = undefined;
    this.#leavingQuery = null;
    clearTimeout(this.#resultTimer);
    // After the `close` listeners of the app, which may read the query, and not over one they set.
    const last = this.query;
    queueMicrotask(() => {
      if (this.query === last) this.query = '';
    });
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (changed.has('filter') && !FILTERS.includes(this.filter)) {
      devWarn(`Invalid filter "${this.filter}" on <glass-command-palette>. Use ${FILTERS.join(', ')}. It is "contains".`);
    }
    if (changed.has('query')) this.#moved = false;
    this.#applyFilter();
    this.setCustomState('empty', this.#isEmpty);
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    const keep = this.#moved && this.#active !== null && this.#visible.includes(this.#active) && !this.#active.disabled;
    if (!keep) {
      // Rows that arrive do not scroll a list the user may be scrolling. A new query does, and so does a highlight that lost its row.
      this.#setActive(this.#firstEnabled(), { still: !changed.has('query') && !this.#moved });
      this.#moved = false;
    }
    // The rows and sections take these from the palette: they draw again when one changes.
    const settings = [this.resolvedPlatform, this.resolvedControlSize, resolveSetting(this, 'motion')].join(' ');
    if (this.#rowSettings !== undefined && this.#rowSettings !== settings) {
      for (const row of this.#rows()) row.requestUpdate();
      for (const section of this.#sections()) section.requestUpdate();
    }
    this.#rowSettings = settings;
    this.#tellResult();
    // The input is there once the field has rendered.
    void this.#field?.updateComplete.then(() => this.#wireInput());
  }

  /**
   * Announces what a search found, once the typing pauses: how many commands, or that there are none. Through the announcer: Orca does
   * not read a status that is filled inside this shadow root (S31-l).
   */
  #tellResult(): void {
    const result = this.open && !this.loading && this.query.trim() !== '' ? this.#resultText() : '';
    if (result === this.#result) return;
    this.#result = result;
    clearTimeout(this.#resultTimer);
    if (result !== '') this.#resultTimer = setTimeout(() => announce(result), RESULT_DELAY_MS);
  }

  #resultText(): string {
    const labels = DEFAULT_COMMAND_PALETTE_LABELS;
    if (this.#visible.length > 0) return (this.countLabel || labels.count).replace('{count}', String(this.#visible.length));
    const own = this.querySelector(':scope > [slot="empty"]')?.textContent?.replace(/\s+/g, ' ').trim();
    return own || this.emptyLabel || labels.empty;
  }

  protected override renderDialog(): TemplateResult {
    const name = this.#name();
    const none = this.#visible.length === 0;
    return html`<glass-surface part="surface" class="surface" radius="popover">
      <div class="body" part="body">
        <glass-search-field
          class="field"
          part="field"
          aria-label=${name}
          placeholder=${this.placeholder || DEFAULT_COMMAND_PALETTE_LABELS.placeholder}
          clear-label=${this.clearLabel || DEFAULT_COMMAND_PALETTE_LABELS.clear}
          .value=${this.query}
          @input=${this.#onInput}
          @keydown=${this.#onKeyDown}
        ></glass-search-field>
        <div
          class="list"
          part="listbox"
          role="listbox"
          tabindex="-1"
          aria-label=${name}
          aria-busy=${this.loading ? 'true' : nothing}
          ?hidden=${none}
          @mousedown=${this.#keepFocus}
          @pointermove=${this.#onPointerMove}
        >
          <slot></slot>
        </div>
        ${this.#isEmpty ? html`<div class="empty" part="empty"><slot name="empty">${this.emptyLabel || DEFAULT_COMMAND_PALETTE_LABELS.empty}</slot></div>` : ''}
      </div>
    </glass-surface>`;
  }

  // Parts

  get #field(): GlassSearchField | null {
    return (this.renderRoot as ParentNode | undefined)?.querySelector<GlassSearchField>('.field') ?? null;
  }

  get #list(): HTMLElement | null {
    return (this.renderRoot as ParentNode | undefined)?.querySelector<HTMLElement>('.list') ?? null;
  }

  /** The rows of this palette, also the ones that are filtered out. */
  #rows(): GlassListRow[] {
    return [...this.querySelectorAll<GlassListRow>(GlassListRow.tagName)].filter((row) => findRowOwner(row) === this);
  }

  #sections(): GlassListSection[] {
    return [...this.querySelectorAll<GlassListSection>(GlassListSection.tagName)];
  }

  /** The text of the name of the dialog. The search field and the list are in the shadow root, where an id of the page finds nothing. */
  #name(): string {
    const root = this.getRootNode() as Document | ShadowRoot;
    const labels = (this.getAttribute('aria-labelledby') ?? '').split(/\s+/).map((id) => (id ? (root.getElementById?.(id)?.textContent ?? '') : ''));
    const text = labels.join(' ').replace(/\s+/g, ' ').trim();
    return text || this.getAttribute('aria-label')?.trim() || this.placeholder || DEFAULT_COMMAND_PALETTE_LABELS.placeholder;
  }

  /** Nothing matches what was typed. Without a query an empty palette says nothing: the app may still have to fill it. */
  get #isEmpty(): boolean {
    return this.#visible.length === 0 && this.query.trim() !== '' && !this.loading;
  }

  // Search

  /** Case and accents do not count. */
  #normalise(text: string): string {
    return text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase(resolveLocale(this));
  }

  /** Decides which rows show. The rows keep their order and their `hidden` attribute. */
  #applyFilter(): void {
    const words = this.filter === 'none' ? [] : this.#normalise(this.query).split(/\s+/).filter(Boolean);
    const headers = new Map<Element, string>();
    const left = new Set<Element>();
    this.#visible = [];
    for (const row of this.#rows()) {
      // A row that was there before the palette was defined found no owner then: it asks for its role again.
      if (!this.#adopted.has(row)) {
        this.#adopted.add(row);
        row._ownerChanged();
      }
      const section = row.closest<GlassListSection>(GlassListSection.tagName);
      let matches = true;
      if (words.length > 0) {
        if (section && !headers.has(section)) headers.set(section, section.querySelector(':scope > [slot="header"]')?.textContent ?? '');
        const text = this.#normalise([row.textContent, row.keywords, section && headers.get(section)].join(' '));
        matches = words.every((word) => text.includes(word));
      }
      row._setFilteredOut(!matches);
      if (!matches || row.hidden || section?.hidden) continue;
      this.#visible.push(row);
      if (section) left.add(section);
    }
    // A header over nothing goes too, also where the app hid all the rows of the section.
    for (const section of this.#sections()) {
      if (!this.#adopted.has(section)) {
        this.#adopted.add(section);
        section.requestUpdate();
      }
      section._setFilteredOut(!left.has(section));
    }
  }

  readonly #onInput = (): void => {
    this.query = this.#field?.value ?? '';
  };

  // The active command

  #firstEnabled(): GlassListRow | null {
    return this.#visible.find((row) => !row.disabled) ?? null;
  }

  /** Makes a command the active one. `reveal` scrolls to it (a key moved there); without it the list goes back to its start. */
  #setActive(row: GlassListRow | null, options: { reveal?: boolean; still?: boolean } = {}): void {
    if (this.#active !== row) this.#active?._setActive(false);
    this.#active = row;
    for (const other of this.#visible) if (other !== row && other.getAttribute('aria-selected') !== 'false') other._setActive(false);
    row?._setActive(true);
    if (!options.still) {
      const first = row === this.#firstEnabled();
      // With the first command its header, and disabled ones above it, come into view too.
      if (first || !options.reveal) this.#list?.scrollTo({ top: 0, behavior: 'instant' });
      else row?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
    this.#wireInput();
  }

  /** The combobox attributes of the native input (APG). Element references reach from the shadow root of the field to the rows in the page. */
  #wireInput(): void {
    const input = this.#field?.shadowRoot?.querySelector<HTMLInputElement>('input');
    const list = this.#list;
    if (!input || !list) return;
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', String(this.open && this.#visible.length > 0));
    setAriaElements(input, 'ariaControlsElements', [list]);
    setAriaActiveDescendant(input, this.#active);
  }

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    // The dialog still has the focus while it fades out: its keys run nothing any more.
    if (!this.open || event.defaultPrevented || isComposing(event)) return;
    // Keys on the clear button are its own.
    if (!(event.composedPath()[0] instanceof HTMLInputElement)) return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      // A held Enter that opened the palette (on its button) must not run the first command.
      if (!event.repeat) this.#active?.click();
      return;
    }
    const step = this.#stepOf(event.key);
    if (step === 0) return;
    event.preventDefault();
    const rows = this.#visible.filter((row) => !row.disabled);
    if (rows.length === 0) return;
    const at = this.#active ? rows.indexOf(this.#active) : -1;
    this.#moved = true;
    this.#setActive(rows[Math.max(0, Math.min(rows.length - 1, at + step))]!, { reveal: true });
  };

  /** How many commands a key moves by; 0 for a key that does not move. */
  #stepOf(key: string): number {
    if (key === 'ArrowDown') return 1;
    if (key === 'ArrowUp') return -1;
    if (key !== 'PageDown' && key !== 'PageUp') return 0;
    const height = this.#active?.getBoundingClientRect().height || 1;
    const page = Math.max(1, Math.floor((this.#list?.clientHeight ?? 0) / height) - 1);
    return key === 'PageDown' ? page : -page;
  }

  #rowOf(event: Event): GlassListRow | null {
    for (const node of event.composedPath()) {
      if (node === this) return null;
      if (node instanceof GlassListRow && findRowOwner(node) === this) return node;
    }
    return null;
  }

  /** A pointer that moves over a command makes it the active one, so there is one highlight. A finger does not hover. */
  readonly #onPointerMove = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') return;
    const place = `${event.clientX} ${event.clientY}`;
    const moved = this.#pointer !== '' && this.#pointer !== place;
    this.#pointer = place;
    const row = moved ? this.#rowOf(event) : null;
    if (!row || row === this.#active || row.disabled) return;
    this.#moved = true;
    this.#setActive(row, { still: true });
  };

  /** A press on a command leaves the focus in the search field. */
  readonly #keepFocus = (event: MouseEvent): void => {
    event.preventDefault();
  };

  // Running a command

  /** In the capture phase, before the listeners on the row: a disabled command, and any command while the palette is closed or fading out. */
  readonly #blockDisabled = (event: MouseEvent): void => {
    const row = this.#rowOf(event);
    if (!row || (this.open && !row.disabled)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  /** The listener of the host runs after the ones on the row, so a command that prevented its click keeps the palette open. */
  readonly #onClick = (event: MouseEvent): void => {
    const row = this.#rowOf(event);
    if (!row || event.defaultPrevented || !this.open) return;
    // A control in the row (a link in the subtitle) has its own click.
    for (const node of event.composedPath()) {
      if (node === row) break;
      if (node instanceof Element && isControl(node)) return;
    }
    void this.close(row.itemValue);
  };

  // The shortcut

  readonly #onShortcut = (event: KeyboardEvent): void => {
    if (this.shortcut === '' || event.defaultPrevented || event.repeat || isComposing(event) || !matchesKeys(event, this.shortcut)) return;
    const target = event.composedPath()[0];
    const plain = !event.ctrlKey && !event.metaKey && !event.altKey;
    if (plain && event.key.length === 1 && target instanceof Element && isEditable(target)) return;
    if (this.open) {
      event.preventDefault();
      void this.requestClose();
      return;
    }
    // Opening from the page would close a modal that is open. A shortcut may not do that.
    if (topModal()?.modal && !parentFor(this, deepActiveElement())) return;
    event.preventDefault();
    void this.show();
  };
}

/** Whether keys typed on the element are text. */
function isEditable(element: Element): boolean {
  if (element instanceof HTMLElement && element.isContentEditable) return true;
  return element.matches('textarea, select, input:not([type="button"], [type="checkbox"], [type="radio"], [type="range"], [type="submit"], [type="reset"], [type="file"], [type="color"])');
}

function deepActiveElement(): Element | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active;
}
