import { html, nothing, type CSSResultGroup, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassPreferencesController } from '../../a11y/preferences';
import { GlassDialogBase } from '../../bases/dialog-base';
import { devWarn } from '../../config/dev';
import { resolveSetting } from '../../config/resolve';
import { DragTracker, type DragState } from '../../gestures/drag-tracker';
import { dragKeyDelta } from '../../gestures/keyboard';
import { rubberBand } from '../../gestures/rubber-band';
import { ScrollHandoff } from '../../gestures/scroll-handoff';
import { FocusRingController, focusRingStyles } from '../../interaction/focus-ring';
import { readKeyboardInset, trackKeyboardInset, type KeyboardInsetView } from '../../layout/keyboard-inset';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { parseDetents, pickDetent, resolveDetentHeights, shouldDismiss, type ParsedDetents, type ResolvedDetent } from '../../overlay/detents';
import { GlassSurface } from '../surface/surface';
import { sheetStyles } from './sheet.styles';

/** The height of the sheet in px. A motion channel on the dialog. */
const HEIGHT = '--glass-sheet-height';

/** How far the sheet is pulled below its smallest detent, in px. A motion channel on the dialog. */
const OFFSET = '--glass-sheet-offset';

/** Where the opaque overlay starts to show (height of the second largest detent, px) and where it is complete (height of the largest). Written on the dialog. */
const FILL_FROM = '--glass-sheet-fill-from';
const FILL_TO = '--glass-sheet-fill-to';
const SCRIM_FROM = '--glass-sheet-scrim-from';
const SCRIM_TO = '--glass-sheet-scrim-to';

/** Pressing these starts no sheet drag: they use the pointer themselves (text selection, a slider, a picker). */
const OWN_POINTER = 'textarea, select, [contenteditable]:not([contenteditable="false"]), input:not([type="button"], [type="submit"], [type="reset"], [type="checkbox"], [type="radio"], [type="image"], [type="file"])';

/** The room a sheet lives in: see `GlassSheet.measureRoom()`. */
export interface SheetRoom {
  /** The height the detents are a part of, in px. */
  height: number;
  /** A compact height: `medium` acts as `large`. */
  compact: boolean;
  /** Where the on-screen keyboard is read from (its `visualViewport`). */
  keyboard: KeyboardInsetView;
}

/** What `glass-detent-change` reports. */
export interface GlassDetentChangeDetail {
  /** The detent the sheet moves to, as written in `detents` (`medium`, `40%`, `320px`). */
  detent: string;
  /** The detent it left. */
  previousDetent: string;
}

/** What `glass-detent-settle` reports. */
export interface GlassDetentSettleDetail {
  /** The detent the sheet stands still at, as written in `detents`. */
  detent: string;
}

/** How the grabber is shown (`grabber` attribute). */
export type GlassSheetGrabber = 'auto' | 'visible' | 'hidden';

/** The look of the sheet at its largest detent (`large-glass` attribute). */
export type GlassSheetLargeGlass = 'solid' | 'frosted' | 'same';

/**
 * A modal bottom sheet: it rises from the bottom edge, rests at a detent (a height), and the user can drag it between
 * detents or down to dismiss it (S11, C4-12). It is a native `<dialog>` in the top layer (see {@link GlassDialogBase}: `open`,
 * `show()`, `close()`, `requestClose()`, `closedby`, `returnValue`, and the `cancel`, `close`, `beforetoggle` and `toggle` events
 * on the host), with a `glass-surface` as its body.
 *
 * - **Detents.** `detents` is a space separated list of `medium` (0.5252 of the window height), `large` (the window height minus a top
 *   gap of the safe area, at least 10px), a percentage of the window height (`40%`) or a length in px (`320px`). Sorted by
 *   height, duplicates dropped, invalid entries dropped with a warning. Default `large`. `detent` is the one it rests at; empty
 *   is the smallest. `medium` is as tall as `large` in a window lower than 480px. The sheet changes its real height, so the content
 *   and its scroller shrink with it.
 * - **Look.** At a partial detent the sheet floats 6px from the sides and the bottom with all four corners rounded; it grows to the
 *   edges at the largest detent and turns to the system background colour as it gets there (the same in the css, svg and webgl
 *   renderers). It is at most 640px wide and centred in a wider window. macOS has the same bottom sheet with its own radius.
 * - **Drag.** Press and drag anywhere on the sheet, with a pointer or a finger: the sheet follows 1:1, lets go with a spring that
 *   takes the speed of the finger and settles at the detent the movement would reach. A pull below the smallest detent
 *   dismisses it when it goes far enough or fast enough, through the same `cancel` guard as Esc: a listener that calls
 *   `preventDefault()` on `cancel` makes the sheet spring back. `closedby="none"` never dismisses (the sheet only stretches).
 *   Content that scrolls keeps its scroll: a drag down from the top of a scroller, or a drag up while the sheet is smaller than its
 *   largest detent, moves the sheet; any other drag scrolls the content. A scroll that has started stays a scroll (the web cannot
 *   hand a touch over in the middle). The wheel and the trackpad never move the sheet. Inputs, text areas, selects and editable
 *   text keep their own pointer behaviour. The `gestures` setting turns the pointer drag off.
 * - **Keyboard.** The grabber is a button at the top: Enter, Space or a click goes to the next larger detent (from the largest back to
 *   the smallest), ArrowUp and ArrowDown one detent up or down, Home and End to the smallest and the largest. With
 *   `grabber="hidden"` it stays in the tab order and shows while it has focus. Esc is a close request. Focus goes to
 *   the autofocus element, else the first focusable element of the content, never the grabber, else the dialog.
 * - **On-screen keyboard.** The sheet lifts by the height of the keyboard (the visual viewport) while it is open and goes to the
 *   largest height that fits. The focused control is scrolled into view.
 * - **Motion.** Enter and exit slide with a spring without bounce. Reduce Motion: enter and exit fade, a drag still follows the
 *   finger 1:1, the release has no overshoot and a detent change by key jumps. `motion="none"` jumps everything.
 *
 * The sheet has no control size (it holds content, not a control) and no title: the content brings its own toolbar. Name the dialog
 * with `aria-label` or `aria-labelledby`. A sheet that is moved or removed while open lets go without events.
 *
 * @example
 * // <button commandfor="s" command="--show">Open</button>
 * // <glass-sheet id="s" aria-label="Filters" detents="medium large" grabber-label="Resize sheet">...</glass-sheet>
 *
 * @tagname glass-sheet
 *
 * @slot - The content of the sheet. It scrolls inside the sheet.
 *
 * @csspart dialog - The native `<dialog>`. It is the box that moves and changes height.
 * @csspart surface - The `glass-surface` that is the body of the sheet.
 * @csspart content - The scroll container of the content.
 * @csspart grabber - The grabber: a `<button>` with more than one detent, a plain decoration with one.
 *
 * @cssstate dragging - The user is dragging the sheet.
 * @cssstate detent-medium - The sheet rests at (or goes to) the `medium` detent.
 * @cssstate detent-large - The sheet rests at (or goes to) the `large` detent.
 * @cssstate at-largest - The sheet rests at its largest detent.
 * @cssstate non-modal - The sheet is open at or below its `undimmed-detent`: the page behind is usable.
 * @cssstate closing - The exit motion runs.
 * @cssstate has-grabber - The grabber is shown (visible, or hidden but focused).
 * @cssstate grabber-pressed - The grabber is pressed (pointer or key).
 * @cssstate focus-ring-apple - The Apple focus ring is on (the `focusRing` setting).
 * @cssstate more-contrast - Increase Contrast is on. The grabber uses the secondary label colour.
 *
 * @attr {string} detents - Space separated list of detents: `medium`, `large`, `N%` of the window height, `Npx`. Default `large`.
 * @attr {string} detent - The detent the sheet rests at, one of `detents`. Empty: the smallest. Changing it while open moves the sheet and fires no event.
 * @attr {'auto' | 'visible' | 'hidden'} grabber - `auto` shows the grabber with more than one detent. `hidden` keeps a focusable button that shows while it has focus. Default `auto`.
 * @attr {'any' | 'closerequest' | 'none'} closedby - Who may close the sheet besides the code. The sheet's default is `any`: Esc, and a tap on the dimmed page, ask it to close through the `cancel` guard (the base default is `closerequest`). `closerequest` leaves the tap out (Esc only). `none` also stops the drag dismissal.
 * @attr {string} grabber-label - Accessible name of the grabber button. A development build warns when it is missing.
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Glass method of the body (setting).
 * @attr {string} glass-level - See-through level of the body (setting). Default `regular`.
 * @attr {'solid' | 'frosted' | 'same'} large-glass - The look that fades in while the sheet grows from the second largest to the largest detent, in every renderer. `solid` (default) is the system background, `frosted` the tint and blur of the `frosted` level laid over the glass, `same` keeps the glass as it is.
 * @attr {string} undimmed-detent - One value of `detents`: up to and including it the page behind stays usable (scrollable, clickable, not dimmed, no scroll lock) and the sheet is not modal. Above it the sheet is modal again and the scrim fades in with the height. Off by default. A tap on the page never closes an undimmed sheet, and Esc closes it only while focus is inside it. Read when the sheet opens (S11-r): adding it while the sheet is open takes effect at the next open, removing it makes the sheet modal at once. The sheet is then shown as a non-modal top-layer dialog and the page is held (inert, scroll lock) while it is dimmed, so the focus never moves when it crosses the detent.
 * @attr {boolean} gestures - `off` turns the pointer drag off (setting). The grabber and its keys still work.
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 * @attr {string} motion-drag - Motion override of the detent change after a drag (setting).
 *
 * @fires glass-detent-change - No native event reports a changed sheet detent; change would mix with change events of form controls in the content. Fires when the user chose a detent (the release of a drag, the grabber, its keys), with `detail.detent` and `detail.previousDetent`. Not cancelable. A change of `detent` from code fires nothing.
 * @fires glass-detent-settle - No native event reports that the sheet came to rest; the settle is a JS spring, so transitionend and animationend never fire. Fires after `glass-detent-change`, when the sheet stands still at the chosen detent (right after the jump under Reduce Motion or `motion="none"`), with `detail.detent`. Not fired when a new drag, key or change of `detent` interrupts the settle, nor for a change from code.
 *
 * @cssprop [--glass-sheet-max-inline-size] - The widest the sheet gets in a wide window. Default `--glass-size-sheet-max-inline-size` (640px).
 */
export class GlassSheet extends GlassDialogBase {
  static tagName = 'glass-sheet';

  /** @internal A subclass that becomes a centred card in a regular width (page sheet, form sheet) sets this. */
  static card = false;

  /** @internal The elements the template uses. `define(GlassSheet)` registers them first (G26-e). */
  static dependencies = [GlassSurface];

  static override styles: CSSResultGroup = [GlassDialogBase.styles, focusRingStyles, sheetStyles];

  /**
   * `enter` and `exit` slide with a spring without bounce, `drag` settles at a detent (height and pull below the smallest detent are
   * movement: Reduce Motion makes a change by key jump and the release has no overshoot). `exit` and `enter` are springs, so the speed of a drag carries over.
   * `state` is the fade of the opaque overlay at the largest detent (it follows the height).
   */
  static override motion: MotionMap = {
    enter: { token: 'spring.smooth', interruptible: true },
    exit: { token: 'spring.smooth', interruptible: true },
    drag: { token: 'spring.snappy', movement: [HEIGHT, OFFSET] },
    state: { token: 'fade' },
  };

  /** Space separated list of detents. Default `large`. */
  @property({
    attribute: 'detents',
    converter: {
      fromAttribute: (value: string | null): string[] => (value ?? '').split(/\s+/).filter((entry) => entry !== ''),
      toAttribute: (value: string[]): string => value.join(' '),
    },
  })
  accessor detents: string[] = ['large'];

  /** The detent the sheet rests at, one of `detents`. Empty until the first render, then the smallest unless set. A value that is not in `detents` is ignored with a warning. */
  @property({ reflect: true })
  accessor detent = '';

  /** `auto` shows the grabber with more than one detent, `visible` always, `hidden` as a focus-only button. */
  @property()
  accessor grabber: GlassSheetGrabber = 'auto';

  /** The look that fades in while the sheet grows to its largest detent: `solid` (system background), `frosted` (frosted tint and blur) or `same` (nothing). */
  @property({ attribute: 'large-glass', reflect: true })
  accessor largeGlass: GlassSheetLargeGlass = 'solid';

  /**
   * The largest detent at which the page behind stays usable: scrollable, clickable and not dimmed (one value of `detents`).
   * Empty (default): the sheet is always modal. Above that detent the sheet is modal again, with a scrim that fades in with the height.
   */
  @property({ attribute: 'undimmed-detent', reflect: true })
  accessor undimmedDetent = '';

  /** Accessible name of the grabber button. */
  @property({ attribute: 'grabber-label' })
  accessor grabberLabel = '';

  readonly #motion = new MotionController(this);
  readonly #preferences = new GlassPreferencesController(this);

  /** Moves the sheet while a pointer drags. The `touch-action` of the dialog is the sheet's own (see the styles). */
  readonly #drag = new DragTracker(this, {
    target: () => this.#dialogElement,
    axis: 'y',
    touchAction: false,
    shouldStart: (event) => this.modalLayer.open && !this.#hasOwnPointer(event),
    onStart: (state) => this.#onDragStart(state),
    onMove: (state) => this.#onDragMove(state),
    onEnd: (state) => this.#onDragEnd(state),
    onCancel: () => this.#onDragCancel(),
  });

  /** Tells the sheet's drag from the scroll of the content (a touch that starts in a scroller). */
  readonly #handoff = new ScrollHandoff(this, {
    target: () => this.#dialogElement,
    canExpand: () => !this.#atLargest(),
    enabled: () => resolveSetting(this, 'gestures'),
    // The same presses the drag refuses: a text field keeps its pointer, so the browser may scroll from it.
    canDrag: (event) => !this.#hasOwnPointer(event),
  });

  #parsed: ParsedDetents = parseDetents(['large']);
  #parsedFor: string[] | undefined;
  /** The detents with their heights now (fitted above the on-screen keyboard), smallest first. Empty until the sheet opens. */
  #heights: ResolvedDetent[] = [];
  /** The detent the sheet rests at or moves to. */
  #target: ResolvedDetent | undefined;
  #available = 0;
  #largeTop = 0;
  #keyboard = 0;
  #stopKeyboard: (() => void) | undefined;
  /** The sheet is a centred card now (see {@link usesCard}). */
  #centred = false;
  #dragging = false;
  /** The height the finger would give the sheet if nothing held it: below the smallest detent when pulled down. */
  #position = 0;
  #positionStart = 0;
  /** The downward speed (px/s) the exit starts with, set by a drag that dismisses. */
  #exitVelocity = 0;
  #warnedGrabber = false;
  #pressedPointer: number | undefined;
  #keyPressed = false;
  #lastDetents = '';
  #watching = 0;
  /** The detent whose `glass-detent-settle` is owed (its run has not ended), and the count of runs that carried one. */
  #owedSettle: string | undefined;
  #settleRun = 0;

  constructor() {
    super();
    // A tap on the dimmed page closes a sheet (through the `cancel` guard). The base default stays `closerequest`.
    this.closedBy = 'any';
    // The browser picks the first focusable element when it opens the dialog, and the grabber comes first (Q15): keep it out of the way for that moment.
    this.addEventListener('beforetoggle', (event) => {
      const toggle = event as ToggleEvent;
      if (event.target !== this || toggle.newState !== 'open') return;
      const grabber = this.#grabberElement;
      grabber?.setAttribute('inert', '');
      // The browser chooses the focus inside `showModal()`, right after this event. A refused open must not leave the button inert.
      queueMicrotask(() => grabber?.removeAttribute('inert'));
    });
  }

  get #dialogElement(): HTMLDialogElement | null {
    return ((this.renderRoot as ParentNode | undefined)?.querySelector('dialog') as HTMLDialogElement | null | undefined) ?? null;
  }

  get #grabberElement(): HTMLElement | null {
    return ((this.renderRoot as ParentNode | undefined)?.querySelector('[part~="grabber"]') as HTMLElement | null | undefined) ?? null;
  }

  protected override renderDialog(): TemplateResult {
    return html`<glass-surface part="surface" class="surface" radius="sheet">
        <div class="opaque"></div>
        <div part="content" class="content"><slot></slot></div>
        ${this.#renderGrabber(!this.#centred && this.#detentCount() > 1, this.#grabberShown())}
      </glass-surface>
      <span class="ruler" aria-hidden="true"></span><span class="card-size" aria-hidden="true"></span>`;
  }

  /**
   * Whether the sheet is a centred card now (a regular width) instead of a bottom sheet. The page sheet and the form sheet set the
   * static `card` and get a card in a regular horizontal size class; the plain sheet never does. The card has one implicit detent
   * (its height, from the `.card-size` ruler that the subclass styles size), no grabber and no detent events. Read on every layout.
   */
  protected usesCard(): boolean {
    return (this.constructor as typeof GlassSheet).card && this.horizontalSizeClass === 'regular';
  }

  /** How many detents there are to choose from: by height once the sheet has measured (`medium` and `large` are one in a low window), else by the list. */
  #detentCount(): number {
    return this.#heights.length > 0 ? this.#heights.length : this.#parsedDetents().detents.length;
  }

  /** Whether the grabber capsule is drawn: `visible`, or `auto` with more than one detent. `hidden` draws it only while the button has focus. */
  #grabberShown(): boolean {
    if (this.#centred) return false;
    return this.grabber === 'visible' || (this.grabber === 'auto' && this.#detentCount() > 1);
  }

  #renderGrabber(multiple: boolean, shown: boolean): TemplateResult | typeof nothing {
    if (!multiple) {
      // One detent: nothing to resize, so no keyboard role. Visible, it is a decoration.
      return shown ? html`<span part="grabber" class="grabber" aria-hidden="true"><span class="capsule"></span></span>` : nothing;
    }
    return html`<button
      part="grabber"
      class="grabber"
      type="button"
      data-visibility=${shown ? 'visible' : 'hidden'}
      aria-label=${this.grabberLabel || nothing}
      aria-expanded=${this.#detentIsLargest() ? 'true' : 'false'}
      @click=${this.#onGrabberClick}
      @keydown=${this.#onGrabberKeydown}
      @keyup=${this.#onGrabberKeyup}
      @pointerdown=${this.#onGrabberPointerDown}
      ><span class="capsule"></span
    ></button>`;
  }

  // Detents

  /** The parsed `detents`, cached for the value that was parsed. */
  #parsedDetents(): ParsedDetents {
    if (this.#parsedFor !== this.detents) {
      this.#parsedFor = this.detents;
      this.#parsed = parseDetents(this.detents);
    }
    return this.#parsed;
  }

  /** The id of the smallest detent, from the detent list alone (the order of the heights does not depend on the window). */
  #smallestId(): string {
    const room = this.measureRoom();
    return resolveDetentHeights(this.#parsedDetents().detents, room.height, room.compact)[0]?.id ?? 'large';
  }

  /**
   * The room the sheet lives in: the height of the window, whether it is a compact height, and the window whose visual
   * viewport tells the on-screen keyboard. A subclass overrides it to put the sheet in something else than the window
   * (the story preview does, to show sheets in phone frames).
   */
  protected measureRoom(): SheetRoom {
    return { height: window.innerHeight, compact: this.verticalSizeClass === 'compact', keyboard: window };
  }

  #entryFor(id: string): ResolvedDetent | undefined {
    return this.#heights.find((entry) => entry.id === id || entry.aliases.includes(id));
  }

  /** Whether the `detent` property names the largest one. The render reads this: the target of the motion is set after it. */
  #detentIsLargest(): boolean {
    const entry = this.#entryFor(this.detent);
    return entry ? entry === this.#heights.at(-1) : this.#parsedDetents().detents.length === 1;
  }

  /** The detent named by `undimmed-detent`, when it is one of the list. */
  #undimmedEntry(): ResolvedDetent | undefined {
    const wanted = this.undimmedDetent.trim().toLowerCase();
    return wanted === '' || this.#centred ? undefined : this.#entryFor(wanted);
  }

  /**
   * Makes the sheet modal or not by where it is (S11, Q2 b). It is not modal at heights up to and including the undimmed
   * detent: the page behind is usable. While the finger drags, the height of the sheet decides. Otherwise the detent it goes
   * to decides, and a sheet on its way down to the undimmed detent stays modal until it reaches that height (so a spring that
   * overshoots does not swap back and forth).
   */
  #syncModality(): void {
    const dialog = this.#dialogElement;
    if (!dialog || !this.modalLayer.open) return;
    const undimmed = this.#undimmedEntry();
    let modal = true;
    if (undimmed) {
      const limit = undimmed.height + 0.5;
      const height = this.#motion.current(HEIGHT, dialog) ?? this.#target?.height ?? 0;
      const goingTo = this.#target?.height ?? height;
      if (this.#dragging) modal = height > limit;
      else if (goingTo > limit) modal = true;
      else modal = this.modalLayer.modal && height > limit;
    }
    if (modal === this.modalLayer.modal) return;
    // The layer tells `didChangeModal()` when it switched (at once, or later when it waited for a modal above).
    this.modalLayer.setModal(modal);
  }

  /** The layer made the sheet modal or non-modal: the state follows, and a sheet that becomes modal over a page that has the focus takes it. */
  protected override didChangeModal(): void {
    const dialog = this.#dialogElement;
    const modal = this.modalLayer.modal;
    this.setCustomState('non-modal', !modal);
    if (!modal || !dialog) return;
    // The page had the focus while the sheet was not modal: the sheet takes it when it becomes modal (QU5), the page is inert now.
    // (`:focus-within` is not true for the host while the focus is in its shadow root, so it is asked in two places.)
    const inside = (this.renderRoot as ParentNode & { activeElement?: Element | null }).activeElement != null || (document.activeElement !== null && this.contains(document.activeElement));
    if (!inside) this.focusInitialContent(dialog);
  }

  /** Read when the sheet opens: with an `undimmed-detent` the sheet can become non-modal while it is open (a later change of the attribute takes effect at the next open). */
  protected override isSwitchable(): boolean {
    return this.undimmedDetent.trim() !== '';
  }

  /** While the sheet moves, the swap is checked once per frame (the spring writes the height, nobody tells the sheet). */
  #watchModality(): void {
    if (this.#watching !== 0 || !this.#undimmedEntry()) return;
    const step = (): void => {
      this.#watching = 0;
      this.#syncModality();
      if (this.modalLayer.open && this.#undimmedEntry() && (this.#dragging || this.#motion.isRunning())) this.#watching = requestAnimationFrame(step);
    };
    this.#watching = requestAnimationFrame(step);
  }

  #atLargest(): boolean {
    const last = this.#heights.at(-1);
    if (!last) return this.#parsedDetents().detents.length === 1;
    return this.#target === last;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    const parsed = this.#parsedDetents();
    const written = this.detents.join(' ');
    if (written !== this.#lastDetents) {
      this.#lastDetents = written;
      if (parsed.invalid.length > 0) {
        devWarn(`<${this.localName}> ignores the invalid detent${parsed.invalid.length > 1 ? 's' : ''} ${parsed.invalid.map((entry) => `"${entry}"`).join(', ')}. Use medium, large, a percentage (40%) or a length (320px).`);
      }
    }
    // The detent must be one of the list. A new list can drop the current one: then the smallest is the fallback, silently.
    const wanted = this.detent.trim().toLowerCase();
    const known = parsed.detents.some((entry) => entry.id === wanted);
    if (wanted === '') {
      this.detent = this.#smallestId();
    } else if (!known) {
      if (changed.has('detent')) {
        devWarn(`<${this.localName}> ignores detent="${this.detent}": it is not in detents (${parsed.detents.map((entry) => entry.id).join(' ')}).`);
      }
      const before = changed.get('detent') as string | undefined;
      const back = before !== undefined && parsed.detents.some((entry) => entry.id === before) ? before : this.#smallestId();
      this.detent = back;
    } else if (wanted !== this.detent) {
      this.detent = wanted;
    }
    // A new list measures before the render, so the grabber and the states see the new heights.
    if (changed.has('detents') && this.modalLayer.open) this.#layout();
    this.#syncStates();
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (this.modalLayer.open && changed.has('undimmedDetent')) {
      this.#layout();
      this.#syncModality();
    }
    if (this.modalLayer.open && !this.#dragging && (changed.has('detents') || changed.has('detent'))) {
      const entry = this.#entryFor(this.detent) ?? this.#heights[0];
      // A detent the user chose is the target already (its spring runs with the speed of the finger): nothing to start.
      if (entry && entry !== this.#target) void this.#goTo(entry, 'programmatic');
    }
    this.#warnGrabberLabel();
  }

  #syncStates(): void {
    const entry = this.#entryFor(this.detent);
    const matches = (name: string): boolean => entry?.id === name || entry?.aliases.includes(name) === true || (entry === undefined && this.detent === name);
    this.setCustomState('detent-medium', matches('medium'));
    this.setCustomState('detent-large', matches('large'));
    this.setCustomState('at-largest', this.#centred || (entry ? entry === this.#heights.at(-1) : this.#parsedDetents().detents.length === 1));
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
    this.setCustomState('has-grabber', this.#grabberShown());
  }

  #warnGrabberLabel(): void {
    if (this.#warnedGrabber || !this.modalLayer.open) return;
    const button = this.#grabberElement;
    if (button instanceof HTMLButtonElement && this.grabberLabel === '') {
      this.#warnedGrabber = true;
      devWarn(`<${this.localName}> has a grabber button without a name. Set grabber-label="..." (for example "Resize sheet"), or grabber="hidden" with one detent.`);
    }
  }

  // Layout

  /** Reads the window and the tokens, resolves the detent heights, and writes what the styles need (the opaque overlay range). */
  #layout(): void {
    const dialog = this.#dialogElement;
    const ruler = this.renderRoot.querySelector('.ruler');
    if (!dialog || !ruler) return;
    const room = this.measureRoom();
    this.#available = room.height;
    this.#largeTop = ruler.getBoundingClientRect().height;
    this.#keyboard = readKeyboardInset(room.keyboard);
    const fraction = parseFloat(getComputedStyle(dialog).getPropertyValue('--glass-size-sheet-detent-medium'));
    // A centred card has one implicit detent: its height (the size the styles give the ruler, at most the window minus the gap above and below).
    const cardSize = this.renderRoot.querySelector('.card-size');
    this.#centred = cardSize !== null && this.usesCard();
    this.setCustomState('centred', this.#centred);
    // The card has no grabber: the render removes it, and a focus that is on it would fall to the page.
    const grabber = this.#grabberElement;
    if (this.#centred && grabber && (this.renderRoot as ShadowRoot).activeElement === grabber) dialog.focus();
    const asked = cardSize ? parseFloat(getComputedStyle(cardSize).blockSize) : 0;
    const resolved: ResolvedDetent[] = this.#centred
      ? [{ id: 'card', height: Math.min(asked > 0 ? asked : Number.POSITIVE_INFINITY, Math.max(0, this.#available - 2 * this.#largeTop)), aliases: [] }]
      : resolveDetentHeights(this.#parsedDetents().detents, this.#available, room.compact, {
          largeTop: this.#largeTop,
          mediumFraction: Number.isFinite(fraction) ? fraction : undefined,
        });
    const top = Math.max(0, this.#available - this.#largeTop);
    this.#heights = resolved.map((entry) => ({ ...entry, height: this.#fit(entry.height) }));
    // The opaque overlay is complete at the largest detent when that one reaches the top gap, and starts at the one below it. A card has it whole.
    const largest = resolved.at(-1);
    const second = resolved.at(-2);
    const reachesTop = largest !== undefined && largest.height >= top - 0.5;
    const from = this.#centred ? 0 : reachesTop ? this.#fit(second?.height ?? 0) : Number.MAX_SAFE_INTEGER - 1;
    const to = this.#centred ? 1 : reachesTop ? Math.max(this.#fit(largest.height), from + 1) : Number.MAX_SAFE_INTEGER;
    dialog.style.setProperty(FILL_FROM, String(from));
    dialog.style.setProperty(FILL_TO, String(to));
    // The scrim fades in from the undimmed detent to the next one above it (QU6). Without an undimmed detent it is whole at once.
    const undimmed = this.#undimmedEntry();
    const next = undimmed ? this.#heights[this.#heights.indexOf(undimmed) + 1] : undefined;
    if (undimmed) {
      dialog.style.setProperty(SCRIM_FROM, String(undimmed.height));
      dialog.style.setProperty(SCRIM_TO, String(Math.max(next?.height ?? 0, undimmed.height + 1)));
    } else {
      dialog.style.removeProperty(SCRIM_FROM);
      dialog.style.removeProperty(SCRIM_TO);
    }
    // A target of an earlier layout is looked up again by id.
    this.#target = this.#target ? this.#entryFor(this.#target.id) : undefined;
  }

  /** A height that fits above the on-screen keyboard and below the top gap. A card keeps the gap below itself too: it sits in the middle of the room. */
  #fit(height: number): number {
    const gaps = this.#centred ? 2 * this.#largeTop : this.#largeTop;
    return Math.min(height, Math.max(0, this.#available - this.#keyboard - gaps));
  }

  /**
   * Moves the sheet to a detent.
   * - `programmatic` and `user`: a key, the grabber or the `detent` property. A spring, or a jump under Reduce Motion.
   * - `release`: the end of a drag. A spring with the speed of the finger (no overshoot under Reduce Motion).
   * - `jump`: no motion.
   */
  #goTo(entry: ResolvedDetent, how: 'programmatic' | 'user' | 'release' | 'jump', velocity = 0): Promise<boolean> {
    const dialog = this.#dialogElement;
    this.#target = entry;
    if (!dialog) return Promise.resolve(false);
    const values = { [HEIGHT]: entry.height, [OFFSET]: 0 };
    const spring = how === 'release' || (how !== 'jump' && this.#motion.modeFor('drag') === 'full');
    if (!spring) {
      this.#motion.track(values, { target: dialog });
      this.#syncModality();
      return Promise.resolve(true);
    }
    const pulled = (this.#motion.current(OFFSET, dialog) ?? 0) > 0;
    // A sheet that was pulled below its smallest detent has its speed in the pull, else in the height.
    const speed = pulled ? { [HEIGHT]: 0, [OFFSET]: -velocity } : { [HEIGHT]: velocity, [OFFSET]: 0 };
    const moving = this.#motion.release(values, speed, { target: dialog });
    // Going up past the undimmed detent makes it modal at once; going down waits for the height.
    this.#syncModality();
    this.#watchModality();
    return moving;
  }

  // Open and close

  protected override didOpen(): void {
    const dialog = this.#dialogElement;
    if (!dialog) return;
    this.setCustomState('closing', false);
    this.#grabberElement?.removeAttribute('inert');
    this.#layout();
    const entry = this.#entryFor(this.detent) ?? this.#heights[0];
    if (!entry) return;
    this.#target = entry;
    if (!this.#centred && this.detent !== entry.id && !entry.aliases.includes(this.detent)) this.detent = entry.id;
    this.#syncStates();
    // The sheet that was still leaving continues from where it is, a new one starts below the window.
    const leaving = this.#motion.isRunning('exit');
    this.#motion.track({ [HEIGHT]: entry.height, [OFFSET]: 0, opacity: 1 }, { target: dialog });
    void this.#motion.run('enter', { y: 0 }, { target: dialog, from: leaving ? undefined : { y: this.#offscreen(dialog) } });
    // Opens at an undimmed detent: the page stays usable. (The dialog was opened modal: the swap is the first thing that happens.)
    this.#syncModality();
    this.#stopKeyboard?.();
    let first = true;
    this.#stopKeyboard = trackKeyboardInset(this, {
      view: this.measureRoom().keyboard,
      onChange: () => {
        if (first) return;
        this.#onKeyboardInset();
      },
    });
    first = false;
    window.addEventListener('resize', this.#onResize);
    this.focusInitialContent(dialog);
    this.#warnGrabberLabel();
    this.requestUpdate();
  }

  protected override didClose(): void {
    this.#stopKeyboard?.();
    this.#stopKeyboard = undefined;
    window.removeEventListener('resize', this.#onResize);
    this.#grabberElement?.removeAttribute('inert');
    cancelAnimationFrame(this.#watching);
    this.#watching = 0;
    this.setCustomState('non-modal', false);
    this.#dragging = false;
    this.#drag.cancel();
    this.setCustomState('dragging', false);
    this.setCustomState('closing', false);
    this.#setPressed(false);
    const dialog = this.#dialogElement;
    if (dialog) this.#motion.track({ y: 0, [OFFSET]: 0, opacity: 1 }, { target: dialog });
    this.#exitVelocity = 0;
  }

  protected override exitMotion(): Promise<unknown> {
    this.setCustomState('closing', true);
    // A drag that is under way ends here without a settle: the exit takes the sheet from where it is.
    this.#dragging = false;
    this.setCustomState('dragging', false);
    this.#drag.cancel();
    const dialog = this.#dialogElement;
    if (!dialog) return Promise.resolve();
    // A sheet that was pulled down leaves from where it is: its pull is moved into the exit channel.
    const pulled = this.#motion.current(OFFSET, dialog) ?? 0;
    if (pulled !== 0) this.#motion.track({ [OFFSET]: 0, y: (this.#motion.current('y', dialog) ?? 0) + pulled }, { target: dialog });
    const velocity = this.#exitVelocity;
    this.#exitVelocity = 0;
    return this.#motion.run('exit', { y: this.#offscreen(dialog) }, { target: dialog, velocity: velocity === 0 ? undefined : { y: velocity } });
  }

  /** How far the dialog moves down from where it rests to be out of the window, with its shadow (read from the shadow token). */
  #offscreen(dialog: HTMLElement): number {
    const rest = dialog.getBoundingClientRect().top - (this.#motion.current('y', dialog) ?? 0) - (this.#motion.current(OFFSET, dialog) ?? 0);
    const shadow = /(-?[\d.]+)px\s+(-?[\d.]+)px\s+(-?[\d.]+)px/.exec(getComputedStyle(dialog).boxShadow);
    const reach = shadow ? Math.abs(Number(shadow[2])) + Number(shadow[3]) : 0;
    return Math.max(0, this.measureRoom().height - rest) + reach;
  }

  readonly #onResize = (): void => {
    if (!this.modalLayer.open) return;
    this.#relayout();
  };

  #onKeyboardInset(): void {
    if (!this.modalLayer.open) return;
    this.#relayout();
    // The focused control stays in view above the keyboard.
    let active: Element | null = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    if (active instanceof HTMLElement && this.contains(active)) active.scrollIntoView({ block: 'nearest' });
  }

  /**
   * A container (`glass-layout`) can change the size class without a window resize: the sentinel of the base tells, through
   * the states. It lives in the shadow root, so there is nothing to clean up.
   */
  protected override setCustomState(name: string, on: boolean): void {
    super.setCustomState(name, on);
    if (name !== 'size-class-horizontal-regular' || !(this.constructor as typeof GlassSheet).card) return;
    queueMicrotask(() => {
      if (this.modalLayer.open && this.usesCard() !== this.#centred) this.#relayout();
    });
  }

  /** The window, the size class or the keyboard changed: heights again, and the sheet goes to its detent at the new height. */
  #relayout(): void {
    // Bottom sheet and card are different layouts: a drag does not carry over, its positions belong to the old one.
    if (this.#dragging && this.usesCard() !== this.#centred) {
      this.#dragging = false;
      this.setCustomState('dragging', false);
      this.#drag.cancel();
    }
    if (this.#dragging) {
      // The finger still holds the sheet: the new heights are the bounds of the drag from now on (the sheet follows the finger
      // within them at once, and the release picks from the new detents), and the sheet does not spring anywhere yet.
      this.#layout();
      this.#applyDrag();
      this.requestUpdate();
      return;
    }
    const id = this.#target?.id;
    const wasCentred = this.#centred;
    this.#layout();
    const entry = (id ? this.#entryFor(id) : undefined) ?? this.#entryFor(this.detent) ?? this.#heights[0];
    if (entry) {
      // Crossing between the bottom sheet and the card is a new layout, not a movement: it jumps.
      const moving = this.#goTo(entry, wasCentred === this.#centred ? 'programmatic' : 'jump');
      // A settle the user chose is still under way: the new run to the same detent carries it, it is not a new choice.
      if (this.#owedSettle === entry.id) this.#expectSettle(moving, entry.id);
    }
    this.requestUpdate();
  }

  // Drag

  #hasOwnPointer(event: PointerEvent): boolean {
    return event.composedPath().some((node) => node instanceof Element && node.matches(OWN_POINTER));
  }

  #onDragStart(state: DragState): void {
    const dialog = this.#dialogElement;
    // A touch that started in a scroller that scrolls: the content's, not the sheet's.
    if (!dialog || this.#handoff.decide(state.event) === 'scroll') {
      this.#drag.cancel();
      return;
    }
    const height = this.#motion.current(HEIGHT, dialog) ?? this.#target?.height ?? 0;
    const pulled = this.#motion.current(OFFSET, dialog) ?? 0;
    this.#positionStart = height - pulled;
    this.#position = this.#positionStart;
    this.#dragging = true;
    this.setCustomState('dragging', true);
  }

  #onDragMove(state: DragState): void {
    const dialog = this.#dialogElement;
    if (!dialog || !this.#dragging || this.#heights.length === 0) return;
    this.#position = this.#positionStart - state.dy;
    this.#applyDrag();
  }

  /** Puts the sheet where the finger holds it (`#position`), inside the bounds of the detents of now. */
  #applyDrag(): void {
    const dialog = this.#dialogElement;
    if (!dialog || !this.#dragging || this.#heights.length === 0) return;
    const smallest = this.#heights[0]!.height;
    const largest = this.#heights.at(-1)!.height;
    let height = this.#position;
    let pulled = 0;
    if (height < smallest) {
      // Below the smallest detent the sheet leaves downward. Without a dismissal it only stretches.
      const down = smallest - height;
      pulled = this.closedBy === 'none' ? rubberBand(down, smallest) : down;
      height = smallest;
    } else if (height > largest) {
      // Above the largest the sheet stretches into the top gap, never beyond it.
      height = this.#centred ? largest : largest + rubberBand(height - largest, this.#largeTop);
    }
    this.#motion.track({ [HEIGHT]: height, [OFFSET]: pulled }, { target: dialog });
    this.#syncModality();
  }

  #onDragEnd(state: DragState): void {
    if (!this.#dragging) return;
    this.#dragging = false;
    this.setCustomState('dragging', false);
    const heights = this.#heights;
    if (heights.length === 0) return;
    // Up is positive for heights, a finger that moves up has a negative vy.
    const velocity = -state.vy;
    const smallest = heights[0]!.height;
    if (this.closedBy !== 'none' && shouldDismiss(this.#position, velocity, smallest)) {
      void this.#dismiss(velocity);
      return;
    }
    const index = pickDetent(this.#position, velocity, heights);
    this.#choose(heights[index]!, velocity);
  }

  /** A drag that went far or fast enough: a close request through the `cancel` guard. A refusal springs the sheet back. */
  async #dismiss(velocity: number): Promise<void> {
    // `exitMotion()` runs inside the call when the guard allows it, and takes the speed of the finger.
    this.#exitVelocity = -velocity;
    const closed = await this.requestClose();
    this.#exitVelocity = 0;
    if (closed || !this.modalLayer.open) return;
    const first = this.#heights[0];
    if (first) void this.#goTo(first, 'release', velocity);
  }

  #onDragCancel(): void {
    // The browser took the touch, or gestures were turned off: the nearest detent, without a speed.
    if (!this.#dragging) return;
    this.#dragging = false;
    this.setCustomState('dragging', false);
    const heights = this.#heights;
    if (heights.length === 0) return;
    const index = pickDetent(this.#position, 0, heights);
    void this.#goTo(heights[index]!, 'release');
  }

  /** The user chose a detent (the release of a drag): the sheet moves there and the app hears of it once. */
  #choose(entry: ResolvedDetent, velocity: number, how: 'release' | 'user' = 'release'): void {
    const previous = this.#target;
    const moving = this.#goTo(entry, how, velocity);
    // A card has no detents to choose from: no `detent`, no events.
    if (this.#centred) return;
    this.detent = entry.id;
    if (previous && previous !== entry) {
      this.dispatchEvent(
        new CustomEvent<GlassDetentChangeDetail>('glass-detent-change', {
          detail: { detent: entry.id, previousDetent: previous.id },
          bubbles: true,
          composed: true,
        }),
      );
      this.#expectSettle(moving, entry.id);
    }
    this.requestUpdate();
  }

  /**
   * Fires `glass-detent-settle` when this run of the sheet comes to rest at the detent the user chose. The run ends with
   * `true` at rest, with `false` when something took over (a new drag, key or change): then the settle is not owed any
   * more. A new layout (a resize, the keyboard) restarts the run to the same detent and takes the settle over (see {@link #relayout}).
   */
  #expectSettle(moving: Promise<boolean>, id: string): void {
    const run = ++this.#settleRun;
    this.#owedSettle = id;
    void moving.then((rested) => {
      // A later run took the settle over.
      if (run !== this.#settleRun) return;
      this.#owedSettle = undefined;
      if (!rested || this.#target?.id !== id || this.#dragging || !this.isConnected) return;
      this.dispatchEvent(new CustomEvent<GlassDetentSettleDetail>('glass-detent-settle', { detail: { detent: id }, bubbles: true, composed: true }));
    });
  }

  // Grabber

  /** One detent up or down, or to an end. Not past the ends (the key never dismisses). */
  #step(index: number): void {
    const heights = this.#heights;
    const entry = heights[Math.min(heights.length - 1, Math.max(0, index))];
    if (entry && entry !== this.#target) this.#choose(entry, 0, 'user');
  }

  #targetIndex(): number {
    return Math.max(0, this.#target ? this.#heights.indexOf(this.#target) : 0);
  }

  readonly #onGrabberClick = (): void => {
    if (this.#heights.length < 2) return;
    // From the largest back to the smallest (UIKit).
    this.#step(this.#atLargest() ? 0 : this.#targetIndex() + 1);
  };

  readonly #onGrabberKeydown = (event: KeyboardEvent): void => {
    if (event.key === ' ' || event.key === 'Enter') {
      this.#keyPressed = true;
      this.#setPressed(true);
      return;
    }
    if (this.#heights.length < 2 || event.ctrlKey || event.metaKey || event.altKey) return;
    const delta = dragKeyDelta(event, { axis: 'y' });
    let index: number;
    if (delta) index = this.#targetIndex() + (delta.y < 0 ? 1 : -1);
    else if (event.key === 'Home') index = 0;
    else if (event.key === 'End') index = this.#heights.length - 1;
    else return;
    event.preventDefault();
    this.#step(index);
  };

  readonly #onGrabberKeyup = (event: KeyboardEvent): void => {
    if (this.#keyPressed && (event.key === ' ' || event.key === 'Enter')) {
      this.#keyPressed = false;
      this.#setPressed(false);
    }
  };

  readonly #onGrabberPointerDown = (event: PointerEvent): void => {
    if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
    this.#pressedPointer = event.pointerId;
    this.#setPressed(true);
    document.addEventListener('pointerup', this.#onPointerEnd);
    document.addEventListener('pointercancel', this.#onPointerEnd);
  };

  readonly #onPointerEnd = (event: PointerEvent): void => {
    if (event.pointerId !== this.#pressedPointer) return;
    this.#pressedPointer = undefined;
    document.removeEventListener('pointerup', this.#onPointerEnd);
    document.removeEventListener('pointercancel', this.#onPointerEnd);
    this.#setPressed(false);
  };

  #setPressed(pressed: boolean): void {
    this.setCustomState('grabber-pressed', pressed);
    if (!pressed && this.#pressedPointer !== undefined) {
      document.removeEventListener('pointerup', this.#onPointerEnd);
      document.removeEventListener('pointercancel', this.#onPointerEnd);
      this.#pressedPointer = undefined;
    }
  }
}
