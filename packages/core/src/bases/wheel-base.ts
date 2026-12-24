import { html, nothing, type PropertyDeclaration, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { ref } from 'lit/directives/ref.js';
import { repeat } from 'lit/directives/repeat.js';
import { GlassLabelController } from '../a11y/label';
import { GlassPreferencesController } from '../a11y/preferences';
import { GlassSurface } from '../components/surface/surface';
import { devWarn } from '../config/dev';
import { resolveSetting } from '../config/resolve';
import { GROUP_OPT_OUT } from '../glass/group-link';
import { DragTracker, type DragState } from '../gestures/drag-tracker';
import { rubberBandClamp } from '../gestures/rubber-band';
import { WHEEL_IDLE_MS, WHEEL_LINE_PX } from '../gestures/scroll';
import { project } from '../gestures/thresholds';
import { GlassElement } from '../glass-element';
import { FocusRingController } from '../interaction/focus-ring';
import { isComposing, isTypeaheadKey, navigationAction } from '../interaction/key-map';
import { Typeahead, TYPEAHEAD_TIMEOUT_MS } from '../interaction/typeahead';
import { formatNumber } from '../locale/format';
import { resolveLocale } from '../locale/resolve';
import { FormAssociatedMixin } from '../mixins/form-associated';
import { MotionController } from '../motion/motion-controller';
import type { MotionKey, MotionMap } from '../motion/motion-map';
import { wheelBaseStyles } from './wheel-base.styles';

/** The looks of the band over the selected row: `flat` (default) or `glass`. */
export type GlassWheelVariant = 'flat' | 'glass';

const VARIANTS: readonly GlassWheelVariant[] = ['flat', 'glass'];

/** When a turned wheel changes the value: when it stands still (`settle`, default) or when the user lets go (`release`). */
export type GlassWheelCommit = 'settle' | 'release';

const COMMITS: readonly GlassWheelCommit[] = ['settle', 'release'];

/** Where a wheel stands, in rows from its origin. A motion channel on `.wheel`. */
const POSITION = '--glass-wheel-position';

/** The angle between two rows, in radians. The same 17 degrees as in the styles. */
const ROW_ANGLE = (17 * Math.PI) / 180;

/** Rows you can see on each side of the middle one: the fifth is at 85 degrees. */
const VISIBLE_ROWS = 5;

/** Rows drawn on each side: two more than you see, so a fast wheel does not run out of rows between two frames. */
const DRAWN_ROWS = VISIBLE_ROWS + 2;

/** How fast a flicked wheel slows down, per ms (docs/hig/02-motion.md, `scroll.decel.fast`: paging and pickers). */
const WHEEL_DECELERATION = 0.99;

/** The longest way a wheel turns after a key or a new value, in rows. A longer one starts closer to its end. */
const LONGEST_TURN = 40;

/** The most rows a typed letter searches. A wheel of days has millions. */
const TYPEAHEAD_ROWS = 400;

/** How many of the longest texts give a wheel its width. */
const SIZER_TEXTS = 24;

/** One wheel, as a subclass describes it. A row is a whole number from `first` to `last`. */
export interface GlassWheel {
  /** Stable name of the wheel, unique in the picker. */
  readonly id: string;
  /** Accessible name. A picker with one wheel is named by the host instead. */
  readonly label?: string | undefined;
  readonly first: number;
  readonly last: number;
  /** The row of the current value. */
  readonly selected: number;
  /** The rows go round: after the last comes the first. */
  readonly wrap?: boolean;
  /** The text of a row. */
  text(row: number): string;
  /** The accessible name of a row, when the text alone does not say enough. */
  name?(row: number): string;
  /** A row that cannot be chosen. It is drawn grey and the wheel does not stop on it. */
  disabled?(row: number): boolean;
  /** The texts that give the wheel its width. Default: the longest ones of all rows. Give it for a wheel with many rows. */
  readonly sizer?: readonly string[];
  /** Where the text of a row stands in the wheel. Default `center`. */
  readonly align?: 'start' | 'center' | 'end';
  /** A unit beside the wheel, for example `hours`. */
  readonly unit?: string;
  /** Every form the unit can take, for the width. */
  readonly unitSizer?: readonly string[];
  /** Typed digits choose a row: `row` gives the row of a number, `length` is how many digits a number has at most, `exact` waits for all of them. */
  readonly digits?: { readonly length: number; readonly exact?: boolean; row(value: number): number | undefined };
  /** The wheel keeps its place left of the next one in right-to-left text (hour and minute). */
  readonly ltr?: boolean;
  /** False when the first and last row mean nothing (no limit set): Home and End are ignored then. */
  readonly ends?: boolean;
}

/** What the base remembers of a wheel. */
interface WheelState {
  /** The row `--glass-wheel-position` counts from. A wheel that goes round counts on past its last row. */
  origin: number;
  /** Where the wheel stands or is heading for. */
  target: number;
  /** The row in the middle now, while the wheel moves. */
  centre: number;
  /** True while the finger, the scroll wheel or an animation moves it. */
  moving: boolean;
  /** True while the user's choice waits for the wheel to stop (`commit="settle"`). */
  pending: boolean;
  /** Counts the moves, so the end of an old one is not taken for the end of a new one. */
  run: number;
  /** The element the position was written on. */
  element: HTMLElement | null;
  sizerKey: string;
  sizer: readonly string[];
}

/** A run of `wheel` events over one wheel. */
interface ScrollStream {
  readonly id: string;
  position: number;
  timer: ReturnType<typeof setTimeout> | undefined;
}

/** `value` modulo `size`, never negative. */
const modulo = (value: number, size: number) => ((value % size) + size) % size;

/**
 * Wheel base (B5, S27): one or more turning wheels side by side, with a band over the chosen row. `glass-picker`,
 * `glass-date-wheel-picker` and `glass-countdown-picker` extend it. It is abstract and has no tag.
 *
 * There is no native wheel to wrap (D: Q18), so the wheels are our own. Only the rows near the middle are in the DOM, so a wheel can have any
 * number of rows.
 *
 * Pointer (D: P11): a drag turns the wheel 1:1 with the finger and stretches past the ends; a flick turns on with its velocity and stops on
 * a row; a press stops a turning wheel; a tap on a row turns it to the middle. The mouse wheel and the trackpad turn the wheel under
 * the cursor; a page scroll that passes over the picker does not. The `gestures` setting turns drag and scroll off, not the
 * tap and the keys.
 *
 * Keyboard and screen reader: each wheel is an APG listbox (`aria-activedescendant`) and one Tab stop. Up and Down go one row, Page Up and
 * Page Down five, Home and End to the ends, Left and Right to the wheel beside it. Typed digits or letters choose a row.
 *
 * The value changes when the wheel stops, as in Apple's pickers, and then `input` and `change` fire once, only if the value changed. So a
 * wheel that is flicked and caught again fires once. `commit="release"` changes the value as soon as the user lets go, to the row
 * the wheel will stop on. A key, a typed letter and a click from assistive technology change it at once in both. Code changes fire
 * nothing, and a value from code while a wheel turns replaces the choice. There is always a value.
 *
 * Reduce Motion (D: Q12): the wheel follows the finger and stops without a bounce; after a key, a tap or a new value it jumps and the rows fade in.
 *
 * For a subclass: implement `wheels()` (what there is to choose, from the current value) and `selectRow()` (write the new value).
 *
 * @csspart base - The box of the wheels. A group named by the host when there is more than one wheel.
 * @csspart band - The band over the chosen row. With `variant="glass"` it is a `glass-surface`.
 * @csspart wheel - One wheel: a listbox.
 * @csspart row - One row of a wheel.
 * @csspart unit - The unit beside a wheel.
 *
 * @cssprop {<length>} --glass-wheel-picker-width - The widest the picker gets. Default 320px on iOS and 260px on macOS, growing with the text.
 *
 * @cssstate dragging - A wheel is being dragged.
 * @cssstate disabled - The control is disabled, by its own attribute or by a disabled `<fieldset>`.
 * @cssstate more-contrast - Increase Contrast is on.
 * @cssstate glass-dimmed - The glass band draws its dark dim (level `clear`), so the text on it is light.
 * @cssstate focus-ring-apple - The Apple focus ring is on (the `focusRing` setting).
 *
 * @attr {string} name - Name of the control in the form data.
 * @attr {boolean} disabled - Disables the control and leaves it out of the form data.
 * @attr {'flat' | 'glass'} variant - The look of the band. Default `flat`.
 * @attr {'settle' | 'release'} commit - When a turned wheel changes the value: when it stops (default) or when the user lets go.
 * @attr {boolean} gestures - `off` turns drag and scroll off (setting). A tap and the keys still work.
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 * @attr {string} motion-drag - Motion override of the wheel after a release (setting).
 * @attr {string} motion-state - Motion override of the wheel after a key, a tap or a new value (setting).
 * @attr {string} motion-scroll - Motion override of the wheel coming to rest after a scroll (setting).
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Glass method of `variant="glass"` (setting).
 * @attr {string} glass-level - Glass level of `variant="glass"` (setting).
 *
 * @fires input - The user chose another value (drag, tap, scroll or key). Native event, composed.
 * @fires change - The user chose another value. Native event, right after `input`.
 */
export abstract class GlassWheelBase extends FormAssociatedMixin(GlassElement) {
  /** @internal The elements the template uses. `define()` registers them first (G26-e). */
  static dependencies = [GlassSurface];

  static override styles = [wheelBaseStyles];

  /**
   * `drag` is the turn after a release, `scroll` the stop after the mouse wheel, `state` the turn after a key, a tap or a new value. No bounce:
   * a wheel does not turn past the row it stops on. `spring.smooth` starts as fast as the finger left it and slows down at almost the
   * rate of `WHEEL_DECELERATION`, so a flick needs no curve of its own.
   */
  static motion: MotionMap = {
    drag: { token: 'spring.smooth', movement: [POSITION] },
    scroll: { token: 'spring.smooth', interruptible: true, movement: [POSITION] },
    state: { token: 'spring.smooth', interruptible: true, movement: [POSITION] },
  };

  /** The look of the band over the chosen row. */
  @property({ reflect: true })
  accessor variant: GlassWheelVariant = 'flat';

  /** When a turned wheel changes the value: when it stops (`settle`) or when the user lets go (`release`). */
  @property({ reflect: true })
  accessor commit: GlassWheelCommit = 'settle';

  /** True while the base itself writes the value. */
  #choosing = false;
  /** The value the user's last choice gave. An app that writes it back (a controlled value) changes nothing. */
  #chosen: string | null = null;

  readonly #motion = new MotionController(this);
  readonly #preferences = new GlassPreferencesController(this);
  readonly #typeahead = new Typeahead();
  readonly #states = new Map<string, WheelState>();
  /** The wheels of the last update. */
  #wheels: readonly GlassWheel[] = [];
  /** True until the first frame after a connect: a value set by then belongs to the start and does not turn the wheel. */
  #fresh = true;
  #frame: number | undefined;
  #renderedDisabled = false;

  /** The wheel under the finger, and where it stood at the start of the drag. */
  #pressed: { readonly id: string; start: number; caught: boolean } | null = null;
  #dragging = false;
  /** The press stopped a turning wheel, so the click that follows chooses nothing. */
  #swallowClick = false;

  #stream: ScrollStream | null = null;
  /** The time of the last `wheel` event that was not ours: the page is scrolling. */
  #pageScroll = Number.NEGATIVE_INFINITY;

  #digits = { id: '', text: '', time: Number.NEGATIVE_INFINITY };

  /** Private: a public `gestures` member would shadow the setting of that name. */
  readonly #drag = new DragTracker(this, {
    target: () => this.#base,
    axis: 'y',
    shouldStart: (event) => this.#onPress(event),
    onStart: () => this.#onDragStart(),
    onMove: (state) => this.#onDragMove(state),
    onEnd: (state) => this.#onDragEnd(state),
    onCancel: () => this.#onDragCancel(),
  });

  constructor() {
    super();
    new GlassLabelController(this, () => (this.#wheels.length > 1 ? this.#base : this.#wheelElements()[0]), {
      fallbackName: () => (this.#wheels.length === 1 ? (this.#wheels[0]!.label ?? null) : null),
    });
    new FocusRingController(this, { onChange: (style) => this.setCustomState('focus-ring-apple', style === 'apple') });
  }

  /** The wheels, from the current value. Called at every update. */
  protected abstract wheels(): readonly GlassWheel[];

  /** Writes the value for a row the user chose (`this.value = ...`). The base fires the events. */
  protected abstract selectRow(id: string, row: number): void;

  // --- life cycle ---

  override connectedCallback(): void {
    this.#fresh = true;
    super.connectedCallback();
    this.ownerDocument.addEventListener('wheel', this.#onPageWheel, { capture: true, passive: true });
    requestAnimationFrame(() => (this.#fresh = false));
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.ownerDocument.removeEventListener('wheel', this.#onPageWheel, { capture: true });
    this.#listenForRelease(false);
    if (this.#frame !== undefined) cancelAnimationFrame(this.#frame);
    this.#frame = undefined;
    clearTimeout(this.#stream?.timer);
    this.#stream = null;
    this.#pressed = null;
    this.#dragging = false;
    this.setCustomState('dragging', false);
    // A wheel cut off half way stands on its value when it comes back.
    this.#states.clear();
  }

  /** Called by the browser when the disabled state of the control or its fieldset changes. */
  override formDisabledCallback(disabled: boolean): void {
    super.formDisabledCallback(disabled);
    if (disabled) this.#drag.cancel();
  }

  /** Called by the browser on `form.reset()`. A choice that still waits for its wheel to stop is dropped. */
  override formResetCallback(): void {
    this.#chosen = null;
    super.formResetCallback();
  }

  /**
   * A value from code replaces a choice that still waits for its wheel to stop, also when the value stays the same. Except the value the
   * user's last choice gave: an app with a controlled value writes that back while another wheel may still turn.
   */
  override requestUpdate(name?: PropertyKey, oldValue?: unknown, options?: PropertyDeclaration): void {
    // Not before the first render: the private fields do not exist yet.
    if (name === 'value' && this.hasUpdated && !this.#choosing && this.value !== this.#chosen) {
      this.#chosen = null;
      for (const state of this.#states.values()) state.pending = false;
    }
    super.requestUpdate(name, oldValue, options);
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
    if (changed.has('variant') && !VARIANTS.includes(this.variant)) {
      devWarn(`Invalid variant "${this.variant}" on <${this.localName}>. It is drawn as "flat".`);
    }
    if (changed.has('commit') && !COMMITS.includes(this.commit)) {
      devWarn(`Invalid commit "${this.commit}" on <${this.localName}>. It is used as "settle".`);
    }
    this.syncGlassLevelStates();
    if (this.variant !== 'glass') this.setCustomState('glass-dimmed', false);
    if (this.formDisabled) {
      this.#drag.cancel();
      for (const state of this.#states.values()) state.pending = false;
    }

    this.#wheels = this.wheels();
    for (const id of [...this.#states.keys()]) if (!this.#wheels.some((wheel) => wheel.id === id)) this.#states.delete(id);
    for (const wheel of this.#wheels) {
      const state = this.#states.get(wheel.id);
      if (!state) {
        const at = wheel.selected;
        this.#states.set(wheel.id, { origin: at, target: at, centre: at, moving: false, pending: false, run: 0, element: null, sizerKey: '', sizer: [] });
      } else if (!state.moving) {
        // At rest the numbers count from the row in the middle again. `updated()` writes the position that belongs to it.
        if (this.#rowOf(wheel, state.target) !== wheel.selected && (this.#fresh || this.#motion.modeFor('state') === 'none')) state.target = wheel.selected;
        state.origin = state.centre = state.target;
      }
    }
  }

  protected override render(): TemplateResult {
    const wheels = this.#wheels;
    // Wheels that keep their left-to-right order sit in one box.
    const runs: { ltr: boolean; wheels: GlassWheel[] }[] = [];
    for (const wheel of wheels) {
      const run = runs.at(-1);
      if (run && run.ltr === !!wheel.ltr) run.wheels.push(wheel);
      else runs.push({ ltr: !!wheel.ltr, wheels: [wheel] });
    }
    const column = (list: readonly GlassWheel[]) => repeat(list, (wheel) => wheel.id, (wheel) => this.#renderWheel(wheel));
    this.#renderedDisabled = this.formDisabled;
    return html`<div
      class="base"
      part="base"
      role=${ifDefined(wheels.length > 1 ? 'group' : undefined)}
      aria-disabled=${ifDefined(wheels.length > 1 && this.formDisabled ? 'true' : undefined)}
      @click=${this.#onClick}
      @keydown=${this.#onKeyDown}
    >
      ${this.variant === 'glass' && !this.#preferences.value.forcedColors
        ? html`<glass-surface class="band" part="band" radius="small" ${ref(this.#optOut)}></glass-surface>`
        : html`<span class="band fill" part="band"></span>`}
      ${runs.map((run) => (run.ltr ? html`<div class="run" dir="ltr">${column(run.wheels)}</div>` : column(run.wheels)))}
    </div>`;
  }

  #renderWheel(wheel: GlassWheel): TemplateResult {
    const state = this.#states.get(wheel.id)!;
    const count = wheel.last - wheel.first + 1;
    const rows: number[] = [];
    for (let at = state.centre - DRAWN_ROWS; at <= state.centre + DRAWN_ROWS; at++) {
      if (this.#wraps(wheel) || (at >= wheel.first && at <= wheel.last)) rows.push(at);
    }
    // The chosen row is named by `aria-activedescendant`, so it is there while the wheel is still on its way to it.
    if (count > 0 && !rows.includes(state.target)) rows.push(state.target);
    const single = this.#wheels.length === 1;
    return html`<div class="column ${wheel.align ?? 'center'}">
      <div
        class="wheel"
        part="wheel"
        role="listbox"
        data-wheel=${wheel.id}
        tabindex=${ifDefined(this.formDisabled ? undefined : '0')}
        aria-label=${ifDefined(single ? undefined : wheel.label)}
        aria-disabled=${ifDefined(this.formDisabled ? 'true' : undefined)}
        aria-activedescendant=${ifDefined(count > 0 ? `${wheel.id}-${state.target}` : undefined)}
      >
        <div class="rows" role="presentation">
          ${repeat(
            rows,
            (at) => at,
            (at) => {
              const row = this.#rowOf(wheel, at);
              const off = !!wheel.disabled?.(row);
              return html`<div
                class="row${at === state.centre ? ' centre' : ''}${off ? ' off' : ''}"
                part="row"
                role="option"
                id="${wheel.id}-${at}"
                data-at=${at}
                aria-selected=${at === state.target ? 'true' : 'false'}
                aria-setsize=${count}
                aria-posinset=${row - wheel.first + 1}
                aria-label=${ifDefined(wheel.name?.(row))}
                aria-disabled=${ifDefined(off || this.formDisabled ? 'true' : undefined)}
                aria-hidden=${ifDefined(Math.abs(at - state.centre) > VISIBLE_ROWS && at !== state.target ? 'true' : undefined)}
              >
                ${wheel.text(row)}
              </div>`;
            },
          )}
        </div>
        <span class="sizer" aria-hidden="true">${this.#sizer(wheel, state).map((text) => html`<span>${text}</span>`)}</span>
      </div>
      ${wheel.unit === undefined
        ? nothing
        : html`<span class="unit" part="unit" aria-hidden="true"
            ><span>${wheel.unit}</span><span class="sizer">${(wheel.unitSizer ?? []).map((text) => html`<span>${text}</span>`)}</span></span
          >`}
    </div>`;
  }

  /** The longest texts of a wheel. Kept until its rows or their language change. */
  #sizer(wheel: GlassWheel, state: WheelState): readonly string[] {
    if (wheel.sizer) return wheel.sizer;
    if (wheel.last < wheel.first) return [];
    const texts = Array.from({ length: wheel.last - wheel.first + 1 }, (_, index) => wheel.text(wheel.first + index));
    const key = texts.join('\n');
    if (key !== state.sizerKey) {
      state.sizerKey = key;
      state.sizer = [...new Set(texts)].sort((a, b) => b.length - a.length).slice(0, SIZER_TEXTS);
    }
    return state.sizer;
  }

  /** Opts the band out of any glass-effect-group: it lies under the text of this control and is never a group shape (S01). */
  readonly #optOut = (surface: Element | undefined): void => {
    if (surface) (surface as GlassSurface)[GROUP_OPT_OUT] = true;
  };

  protected override firstUpdated(changed: PropertyValues): void {
    super.firstUpdated(changed);
    // Not in the template: Lit adds listeners as they are, and this one must be able to stop the page from scrolling.
    this.#base?.addEventListener('wheel', this.#onWheel, { passive: false });
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // `formDisabledCallback` can run inside the first update, whose request for another one is then lost (conventions 40).
    if (this.#renderedDisabled !== this.formDisabled) this.requestUpdate();
    const elements = this.#wheelElements();
    this.#wheels.forEach((wheel, index) => {
      const state = this.#states.get(wheel.id)!;
      const element = elements[index];
      if (!element) return;
      // Written here and not in the template: a strict content security policy blocks `style` attributes.
      for (const row of element.querySelectorAll<HTMLElement>('.row')) row.style.setProperty('--_i', String(Number(row.dataset.at) - state.origin));
      if (!state.moving || state.element !== element) this.#motion.track({ [POSITION]: state.target - state.origin }, { target: element });
      state.element = element;
    });
    // After this update, not in it: a turn asks for the next one. Nothing is painted in between.
    if (this.#wheels.some((wheel) => this.#strayed(wheel))) queueMicrotask(this.#catchUp);
  }

  /**
   * True when the value changed without this wheel (code, a reset, another wheel), also when it is half way to somewhere else. Not under the
   * finger, and not while the user's own choice is on its way.
   */
  #strayed(wheel: GlassWheel): boolean {
    const state = this.#states.get(wheel.id);
    if (!state || state.pending || this.#stream?.id === wheel.id) return false;
    if (this.#pressed?.id === wheel.id && (this.#dragging || this.#pressed.caught)) return false;
    return this.#rowOf(wheel, state.target) !== wheel.selected;
  }

  /** Turns the wheels that do not stand on the value to it. */
  readonly #catchUp = (): void => {
    // A newer value is on its way: the update that brings it comes back here.
    if (this.isUpdatePending) return;
    for (const wheel of this.#wheels) {
      const state = this.#states.get(wheel.id);
      if (state && this.#strayed(wheel)) this.#turn(wheel, state, this.#nearest(wheel, wheel.selected, state.target), 'state');
    }
  };

  // --- wheels and rows ---

  /** The box of the wheels. Not guarded by `hasUpdated`: Lit calls `hostUpdated` of the controllers before it sets that flag. */
  get #base(): HTMLElement | null {
    return (this.renderRoot as ParentNode | undefined)?.querySelector<HTMLElement>('.base') ?? null;
  }

  #wheelElements(): HTMLElement[] {
    return Array.from((this.renderRoot as ParentNode | undefined)?.querySelectorAll<HTMLElement>('.wheel') ?? []);
  }

  #wheelById(id: string): GlassWheel | undefined {
    return this.#wheels.find((wheel) => wheel.id === id);
  }

  /** A wheel only goes round when it has more rows than you can see at once: no row is in view twice. */
  #wraps(wheel: GlassWheel): boolean {
    return !!wheel.wrap && wheel.last - wheel.first + 1 > VISIBLE_ROWS * 2 + 1;
  }

  /** The row at a place of the wheel. A wheel that goes round has places past its ends. */
  #rowOf(wheel: GlassWheel, at: number): number {
    return this.#wraps(wheel) ? wheel.first + modulo(at - wheel.first, wheel.last - wheel.first + 1) : at;
  }

  /** The place of a row that is nearest to another place. */
  #nearest(wheel: GlassWheel, row: number, near: number): number {
    if (!this.#wraps(wheel)) return row;
    const count = wheel.last - wheel.first + 1;
    return row + Math.round((near - row) / count) * count;
  }

  /** The row to stop on for a row: itself, or the nearest one that can be chosen (the 28th for the 31st of February). */
  #allowed(wheel: GlassWheel, row: number): number {
    if (!wheel.disabled?.(row)) return row;
    for (let step = 1; step <= wheel.last - wheel.first; step++) {
      if (row - step >= wheel.first && !wheel.disabled(row - step)) return row - step;
      if (row + step <= wheel.last && !wheel.disabled(row + step)) return row + step;
    }
    return wheel.selected;
  }

  /** The height of one row on the screen, in the px of the pointer events. */
  #rowHeight(): number {
    const band = (this.renderRoot as ParentNode).querySelector('.band');
    return Math.max(1, band?.getBoundingClientRect().height ?? 1);
  }

  /** Where a wheel is now. It can be between two rows. */
  #position(state: WheelState): number {
    const offset = state.element ? this.#motion.current(POSITION, state.element) : undefined;
    return state.origin + (offset ?? state.target - state.origin);
  }

  // --- movement ---

  /** Puts a wheel somewhere at once: under the finger, or by the scroll wheel. */
  #place(state: WheelState, position: number): void {
    if (!state.element) return;
    state.run++;
    state.moving = true;
    state.pending = false;
    this.#motion.track({ [POSITION]: position - state.origin }, { target: state.element });
    this.#follow();
  }

  /** Turns a wheel to a place. It stops there, unless something else moves it first. `pending`: the row there is chosen when it stops. */
  #turn(wheel: GlassWheel, state: WheelState, target: number, key: MotionKey, velocity = 0, pending = false): void {
    const element = state.element;
    state.target = target;
    state.pending = pending;
    if (!element) return void this.requestUpdate();
    const run = ++state.run;
    state.moving = true;
    // A long way: start closer, so the wheel does not race through thousands of rows.
    const from = this.#position(state);
    if (key === 'state' && Math.abs(target - from) > LONGEST_TURN) {
      state.origin = target;
      state.centre = target - Math.sign(target - from) * LONGEST_TURN;
      this.#motion.track({ [POSITION]: state.centre - target }, { target: element });
    }
    if (key === 'state' && this.#motion.modeFor('state') === 'reduced') {
      // The wheel jumps (the controller does that), so the rows fade in to show that something changed.
      const rows = element.querySelector<HTMLElement>('.rows');
      if (rows) void this.#motion.run('state', { opacity: 1 }, { target: rows, from: { opacity: 0.4 } });
    }
    const to = { [POSITION]: target - state.origin };
    const done =
      key === 'drag' ? this.#motion.release(to, { [POSITION]: velocity }, { target: element }) : this.#motion.run(key, to, { target: element });
    void done.then(() => {
      if (state.run !== run) return;
      state.moving = false;
      if (state.pending) {
        state.pending = false;
        // Read again: another wheel or the app may have changed what can be chosen since the release.
        const now = this.formDisabled ? undefined : this.wheels().find((candidate) => candidate.id === wheel.id);
        const row = now && this.#rowOf(now, state.target);
        if (now && row !== undefined && row >= now.first && row <= now.last) this.#choose(now, this.#allowed(now, row));
      }
      this.requestUpdate();
    });
    this.requestUpdate();
    this.#follow();
  }

  /** Follows the moving wheels, frame by frame: draws the rows that come into view and ticks for each row (the `haptics` setting). */
  #follow(): void {
    if (this.#frame !== undefined) return;
    this.#frame = requestAnimationFrame(() => {
      this.#frame = undefined;
      let moving = false;
      for (const wheel of this.#wheels) {
        const state = this.#states.get(wheel.id);
        if (!state?.moving) continue;
        moving = true;
        const position = Math.round(this.#position(state));
        // Past an end the wheel only stretches.
        const centre = this.#wraps(wheel) ? position : Math.min(wheel.last, Math.max(wheel.first, position));
        if (centre === state.centre) continue;
        state.centre = centre;
        if (resolveSetting(this, 'haptics')) navigator.vibrate?.(5);
        this.requestUpdate();
      }
      if (moving) this.#follow();
    });
  }

  /** The user chose a place: turn the wheel there, and choose its row now or, for a `turned` wheel that commits on settle, when it stops. */
  #commit(wheel: GlassWheel, at: number, key: MotionKey, turned = false, velocity = 0): void {
    const state = this.#states.get(wheel.id);
    if (!state || wheel.last < wheel.first) return;
    const clamped = this.#wraps(wheel) ? at : Math.min(wheel.last, Math.max(wheel.first, at));
    const row = this.#allowed(wheel, this.#rowOf(wheel, clamped));
    const pending = turned && this.commit !== 'release' && row !== wheel.selected;
    this.#turn(wheel, state, this.#nearest(wheel, row, clamped), key, velocity, pending);
    if (!pending) this.#choose(wheel, row);
  }

  /** Writes the value for a row and, when it changed, fires the events. */
  #choose(wheel: GlassWheel, row: number): void {
    if (row === wheel.selected) return;
    const before = this.value;
    this.#choosing = true;
    try {
      this.selectRow(wheel.id, row);
    } finally {
      this.#choosing = false;
    }
    this.#chosen = this.value;
    if (this.value === before) return;
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    this.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // --- pointer ---

  /** The wheel at a point of the screen: the one it is over, else the nearest. */
  #wheelAt(x: number): GlassWheel | undefined {
    let best: GlassWheel | undefined;
    let distance = Number.POSITIVE_INFINITY;
    this.#wheelElements().forEach((element, index) => {
      const box = (element.parentElement ?? element).getBoundingClientRect();
      const away = Math.max(box.left - x, x - box.right, 0);
      if (away < distance) [best, distance] = [this.#wheels[index], away];
    });
    return best;
  }

  /** A press: a turning wheel stops under the finger. Returns false for a press that cannot turn into a drag. */
  #onPress(event: PointerEvent): boolean {
    this.#swallowClick = false;
    const wheel = this.formDisabled ? undefined : this.#wheelAt(event.clientX);
    const state = wheel && this.#states.get(wheel.id);
    if (!wheel || !state) return false;
    this.#endStream();
    const start = this.#position(state);
    // Half a row from its end the wheel is as good as still.
    const caught = state.moving && Math.abs(start - state.target) > 0.5;
    this.#pressed = { id: wheel.id, start, caught };
    if (caught) {
      this.#swallowClick = true;
      this.#place(state, start);
      this.#listenForRelease(true);
    }
    return true;
  }

  /** Watches for the end of a press that stopped a wheel and does not become a drag. */
  #listenForRelease(on: boolean): void {
    const view = this.ownerDocument.defaultView;
    for (const type of ['pointerup', 'pointercancel'] as const) {
      if (on) view?.addEventListener(type, this.#onRelease);
      else view?.removeEventListener(type, this.#onRelease);
    }
  }

  readonly #onRelease = (event: PointerEvent): void => {
    if (!event.isPrimary) return;
    this.#listenForRelease(false);
    const pressed = this.#pressed;
    this.#pressed = null;
    if (!pressed?.caught) return;
    if (event.type === 'pointercancel') this.#restore(pressed.id);
    else this.#settle(pressed.id);
  };

  /** Nothing was chosen: turns a wheel back to the value. */
  #restore(id: string | undefined, key: MotionKey = 'drag'): void {
    const wheel = id === undefined ? undefined : this.#wheelById(id);
    const state = wheel && this.#states.get(wheel.id);
    if (wheel && state) this.#turn(wheel, state, this.#nearest(wheel, wheel.selected, state.target), key);
  }

  /** Turns a wheel that was left between two rows to the nearest one. */
  #settle(id: string, key: MotionKey = 'drag'): void {
    const wheel = this.#wheelById(id);
    const state = this.#states.get(id);
    if (!wheel || !state) return;
    // Disabled in the meantime: nothing is chosen.
    if (this.formDisabled) this.#restore(id, key);
    else this.#commit(wheel, Math.round(this.#position(state)), key, true);
  }

  #onDragStart(): void {
    this.#listenForRelease(false);
    this.#dragging = true;
    this.setCustomState('dragging', true);
  }

  #onDragMove(drag: DragState): void {
    const pressed = this.#pressed;
    const wheel = pressed && this.#wheelById(pressed.id);
    const state = pressed && this.#states.get(pressed.id);
    if (!pressed || !wheel || !state) return;
    const position = pressed.start - drag.dy / this.#rowHeight();
    this.#place(state, this.#wraps(wheel) ? position : rubberBandClamp(position, wheel.first, wheel.last, VISIBLE_ROWS));
  }

  #onDragEnd(drag: DragState): void {
    const pressed = this.#pressed;
    this.#dropDrag();
    const wheel = pressed && this.#wheelById(pressed.id);
    const state = pressed && this.#states.get(pressed.id);
    if (!wheel || !state) return;
    const height = this.#rowHeight();
    const velocity = -drag.vy / height;
    this.#commit(wheel, Math.round(project(this.#position(state), velocity, WHEEL_DECELERATION)), 'drag', true, velocity);
  }

  #onDragCancel(): void {
    const pressed = this.#pressed;
    this.#dropDrag();
    this.#restore(pressed?.id);
  }

  #dropDrag(): void {
    this.#pressed = null;
    this.#dragging = false;
    this.setCustomState('dragging', false);
  }

  /** A tap, or a click from assistive technology, on a row turns it to the middle. */
  readonly #onClick = (event: MouseEvent): void => {
    if (this.#swallowClick) {
      this.#swallowClick = false;
      return;
    }
    if (this.formDisabled) return;
    const row = event.composedPath().find((node): node is HTMLElement => node instanceof HTMLElement && node.classList.contains('row'));
    const id = row?.closest<HTMLElement>('.wheel')?.dataset.wheel;
    const wheel = id === undefined ? (event.detail > 0 ? this.#wheelAt(event.clientX) : undefined) : this.#wheelById(id);
    const state = wheel && this.#states.get(wheel.id);
    if (!wheel || !state) return;
    let at = Number(row?.dataset.at);
    if (!row) {
      // Beside the wheels, or between two rows: from the height of the click on the cylinder.
      const box = this.#base!.getBoundingClientRect();
      const y = Math.min(1, Math.max(-1, (event.clientY - box.top - box.height / 2) / (box.height / 2)));
      at = Math.round(this.#position(state) + Math.asin(y) / ROW_ANGLE);
    }
    this.#commit(wheel, at, 'state', event.detail > 0);
  };

  // --- mouse wheel and trackpad ---

  /** Remembers that the page (or another control) is being scrolled: that scroll does not turn a wheel it passes over. */
  readonly #onPageWheel = (event: WheelEvent): void => {
    if (!event.composedPath().includes(this)) this.#pageScroll = event.timeStamp;
  };

  readonly #onWheel = (event: WheelEvent): void => {
    if (event.ctrlKey || event.defaultPrevented || this.formDisabled || this.#dragging || !resolveSetting(this, 'gestures')) return;
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY) || event.deltaY === 0) return;
    const height = this.#rowHeight();
    const unit = event.deltaMode === 1 ? WHEEL_LINE_PX : event.deltaMode === 2 ? height * VISIBLE_ROWS : 1;
    const rows = (event.deltaY * unit) / height;
    if (!this.#stream) {
      const wheel = this.#wheelAt(event.clientX);
      const state = wheel && this.#states.get(wheel.id);
      if (!wheel || !state) return;
      const position = this.#position(state);
      const atEnd = !this.#wraps(wheel) && (rows < 0 ? position <= wheel.first : position >= wheel.last);
      // The page was already scrolling, or the wheel is at its end: the page keeps the scroll.
      if (atEnd || event.timeStamp - this.#pageScroll < WHEEL_IDLE_MS) {
        this.#pageScroll = event.timeStamp;
        return;
      }
      this.#stream = { id: wheel.id, position, timer: undefined };
    }
    event.preventDefault();
    const stream = this.#stream;
    const wheel = this.#wheelById(stream.id);
    const state = this.#states.get(stream.id);
    clearTimeout(stream.timer);
    if (!wheel || !state) {
      this.#stream = null;
      return;
    }
    const position = stream.position + rows;
    stream.position = this.#wraps(wheel) ? position : Math.min(wheel.last, Math.max(wheel.first, position));
    this.#place(state, stream.position);
    stream.timer = setTimeout(() => this.#endStream(), WHEEL_IDLE_MS);
  };

  /** The scroll came to rest: stop on the nearest row. */
  #endStream(): void {
    const stream = this.#stream;
    if (!stream) return;
    clearTimeout(stream.timer);
    this.#stream = null;
    this.#settle(stream.id, 'scroll');
  }

  // --- keyboard ---

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || this.formDisabled || isComposing(event) || event.altKey || event.ctrlKey || event.metaKey) return;
    const element = event.composedPath().find((node): node is HTMLElement => node instanceof HTMLElement && node.classList.contains('wheel'));
    const wheel = element && this.#wheelById(element.dataset.wheel!);
    const state = wheel && this.#states.get(wheel.id);
    if (!element || !wheel || !state || wheel.last < wheel.first) return;

    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const next = this.#beside(element, event.key === 'ArrowLeft' ? -1 : 1);
      if (!next) return;
      event.preventDefault();
      next.focus();
      return;
    }
    const action = navigationAction(event, 'vertical', 'ltr');
    if (action) {
      event.preventDefault();
      this.#endStream();
      if (action === 'first' || action === 'last') {
        if (wheel.ends !== false) this.#commit(wheel, this.#nearest(wheel, wheel[action], state.target), 'state');
      } else if (action === 'previous' || action === 'next') {
        this.#commit(wheel, this.#step(wheel, state.target, action === 'next' ? 1 : -1), 'state');
      } else {
        this.#commit(wheel, state.target + (action === 'pageDown' ? VISIBLE_ROWS : -VISIBLE_ROWS), 'state');
      }
      return;
    }
    if (!isTypeaheadKey(event)) return;
    const digit = this.#digitOf(event.key);
    if (wheel.digits && digit !== null) {
      event.preventDefault();
      this.#typeDigit(wheel, state, digit, event.timeStamp);
      return;
    }
    // A space only continues a search ("New York"); on its own it does nothing, and does not scroll the page.
    if (event.key === ' ' && !this.#typeahead.active) return event.preventDefault();
    event.preventDefault();
    const count = wheel.last - wheel.first + 1;
    const row = this.#rowOf(wheel, state.target);
    // A wheel with very many rows is searched from the current row on.
    const base = count > TYPEAHEAD_ROWS ? row : wheel.first;
    const size = Math.min(TYPEAHEAD_ROWS, wheel.last - base + 1);
    const hit = this.#typeahead.matchIndex(event.key, event.timeStamp, size, row - base, (i) => wheel.text(base + i), (i) => !!wheel.disabled?.(base + i));
    if (hit >= 0) this.#commit(wheel, this.#nearest(wheel, base + hit, state.target), 'state');
  };

  /** The next place in a direction whose row can be chosen, or the same place when there is none. */
  #step(wheel: GlassWheel, from: number, direction: 1 | -1): number {
    const count = wheel.last - wheel.first + 1;
    for (let step = 1; step <= count; step++) {
      const at = from + step * direction;
      if (!this.#wraps(wheel) && (at < wheel.first || at > wheel.last)) break;
      if (!wheel.disabled?.(this.#rowOf(wheel, at))) return at;
    }
    return from;
  }

  /** The wheel to the left (-1) or right (1) on the screen, whatever the text direction. */
  #beside(element: HTMLElement, side: 1 | -1): HTMLElement | undefined {
    const left = (candidate: HTMLElement) => candidate.getBoundingClientRect().left;
    const row = this.#wheelElements().sort((a, b) => left(a) - left(b));
    return row[row.indexOf(element) + side];
  }

  /** The digit a key stands for: 0 to 9, or a digit of the element's language. */
  #digitOf(key: string): number | null {
    if (/^[0-9]$/.test(key)) return Number(key);
    if (!/^\p{Nd}$/u.test(key)) return null;
    const locale = resolveLocale(this);
    for (let digit = 0; digit <= 9; digit++) if (formatNumber(digit, locale) === key) return digit;
    return null;
  }

  /** Digits build up a number, like in the fields of a native date input: `2` then `4` is 24. A digit that does not fit starts a new number. */
  #typeDigit(wheel: GlassWheel, state: WheelState, digit: number, time: number): void {
    const { length, exact, row } = wheel.digits!;
    const typed = this.#digits;
    const goesOn = typed.id === wheel.id && typed.text.length < length && time - typed.time <= TYPEAHEAD_TIMEOUT_MS;
    const usable = (text: string): number | undefined => {
      const found = row(Number(text));
      return found === undefined || found < wheel.first || found > wheel.last || wheel.disabled?.(found) ? undefined : found;
    };
    let text = goesOn ? typed.text + digit : String(digit);
    if (exact && text.length < length) {
      this.#digits = { id: wheel.id, text, time };
      return;
    }
    if (usable(text) === undefined && text.length > 1 && !exact) text = String(digit);
    this.#digits = { id: wheel.id, text, time };
    const found = usable(text);
    if (found !== undefined) this.#commit(wheel, this.#nearest(wheel, found, state.target), 'state');
  }
}
