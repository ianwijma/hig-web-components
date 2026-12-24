import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import { GlassLabelController } from '../../a11y/label';
import { GlassPreferencesController } from '../../a11y/preferences';
import { BLACK, formatHex, GRID_COLUMNS, GRID_ROWS, gridColors, hslToRgb, parseHex, rgbToHsl, type HslColor, type RgbaColor } from '../../color/color-value';
import { resolveSetting } from '../../config/resolve';
import { GlassElement } from '../../glass-element';
import { tablerColorPicker } from '../../icons/tabler.generated';
import { FocusRingController, focusRingStyles } from '../../interaction/focus-ring';
import { GridFocusController } from '../../interaction/grid-focus';
import { DEFAULT_COLOR_STRINGS } from '../../locale/strings';
import { FormAssociatedMixin } from '../../mixins/form-associated';
import { upgradeProperties } from '../../mixins/upgrade-properties';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { GlassIconButton } from '../icon-button/icon-button';
import { GlassNumberField } from '../number-field/number-field';
import { GlassSegment } from '../segment/segment';
import { GlassSegmentedControl } from '../segmented-control/segmented-control';
import { GlassSlider } from '../slider/slider';
import { GlassTextField } from '../text-field/text-field';
import { colorPickerStyles } from './color-picker.styles';

const VIEWS = ['grid', 'spectrum', 'sliders'] as const;

/** The three ways to pick a colour in `glass-color-picker`. */
export type GlassColorPickerView = (typeof VIEWS)[number];

/** When the hex field of the colour picker shows. */
export type GlassColorHexField = 'always' | 'sliders';

/** The texts of the colour picker and the colour well. Each one that is left out is the English default. */
export interface GlassColorStrings {
  /** Name of the panel that the colour well opens. */
  title?: string;
  /** Name of the control that switches between the views. */
  view?: string;
  /** Name of the grid view. */
  grid?: string;
  /** Name of the spectrum view. */
  spectrum?: string;
  /** Name of the sliders view. */
  sliders?: string;
  /** Name of the hue of the spectrum. */
  hue?: string;
  /** Name of the lightness of the spectrum. */
  lightness?: string;
  /** Name of the red slider and field. */
  red?: string;
  /** Name of the green slider and field. */
  green?: string;
  /** Name of the blue slider and field. */
  blue?: string;
  /** Name of the opacity slider and field. */
  opacity?: string;
  /** Name of the hex field. */
  hex?: string;
  /** Name of the button that picks a colour from the screen. */
  eyedropper?: string;
  /** The spoken name of a colour in the grid, from its `#rrggbb`. Default: the hex text itself. */
  colorName?: (hex: string) => string;
}

type Channel = 'r' | 'g' | 'b';
type ValueElement = HTMLElement & { value: string };
type EyeDropperConstructor = new () => { open(): Promise<{ sRGBHex: string }> };

/** How much the spectrum thumb grows while it is dragged. */
const PRESSED_SCALE = 1.2;

/** Arrow keys in the spectrum move the hue by this many degrees and the lightness by this many percent; with Shift, and for the page keys, by ten times as much. */
const KEY_STEP = 1;

const eyeDropper = (): EyeDropperConstructor | undefined => (globalThis as { EyeDropper?: EyeDropperConstructor }).EyeDropper;

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/**
 * A colour picker panel (C2-13) with three views, like Apple's: a grid of colours, a spectrum, and sliders for red, green and
 * blue. Below them sit a preview of the colour and a field for its hex value, and with `alpha` a slider for the opacity.
 * `glass-color-well` opens it in a popover; it also works on its own in a page or a sidebar.
 *
 * It is custom because a native `<input type="color">` has no panel that a page can place or style (Q18). It works in a plain
 * `<form>`: `value` is `#rrggbb` in lower case, like the native input, and black when it is empty or not a hex colour. With
 * `alpha` it is `#rrggbbaa`. `#rgb` and `#rgba` are read too. Because there is always a colour, `required` has no meaning.
 *
 * Pointer: press or drag over the grid or the spectrum. Keys: in the grid the arrow keys move the focus and Space or Enter
 * picks. In the spectrum Left and Right change the hue, Up and Down the lightness (with Shift ten times as much; Page Up and
 * Page Down change the lightness by the same large step). The sliders and fields have their own keys. The spectrum is not mirrored in
 * right-to-left text; the grid and the sliders are.
 *
 * Where the browser has the EyeDropper API there is a button that picks a colour from the screen, unless the `systemApis` setting is off.
 *
 * Name it with `aria-label`, `aria-labelledby` or a `<label for>`. Its own texts are English; replace them with `strings`.
 *
 * @example
 * // <glass-color-picker name="tint" value="#0088ff" aria-label="Tint"></glass-color-picker>
 *
 * @tagname glass-color-picker
 *
 * @csspart base - The box that holds everything.
 * @csspart views - The segmented control that switches between the views.
 * @csspart eyedropper - The button that picks a colour from the screen.
 * @csspart panel - The box of the current view.
 * @csspart grid - The grid of colours.
 * @csspart cell - One colour of the grid.
 * @csspart spectrum - The spectrum field.
 * @csspart thumb - The thumb of the spectrum.
 * @csspart channel - One colour slider (a `glass-slider`).
 * @csspart field - One number field of a slider.
 * @csspart preview - The preview of the current colour.
 * @csspart hex - The hex field.
 *
 * @cssstate disabled - The picker is disabled, by its own attribute or by a disabled `<fieldset>`.
 * @cssstate dragging - The pointer is down on the grid or the spectrum.
 * @cssstate more-contrast - Increase Contrast is on.
 * @cssstate focus-ring-apple - The Apple focus ring is on (the `focusRing` setting).
 *
 * @attr {'auto' | 'ios' | 'macos'} platform - Platform look (setting).
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Glass method of the thumbs inside (setting).
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting).
 * @attr {string} motion-press - Motion override of the spectrum thumb growing (setting).
 * @attr {string} motion-state - Motion override of the fade between the views (setting).
 *
 * @fires input - The user changed the colour. While dragging it fires for each new colour. Native event, composed.
 * @fires change - The user committed the change: the end of a drag, a key press, a click, or leaving a field. Native event.
 */
export class GlassColorPicker extends FormAssociatedMixin(GlassElement) {
  static tagName = 'glass-color-picker';

  /** @internal The elements the template uses. `define(GlassColorPicker)` registers them first (G26-e). */
  static dependencies = [GlassSegmentedControl, GlassSegment, GlassSlider, GlassNumberField, GlassTextField, GlassIconButton];

  static override styles = [focusRingStyles, colorPickerStyles];

  /** `press` grows the spectrum thumb, `state` fades a new view in. A drag follows the pointer with no animation. */
  static motion: MotionMap = {
    press: { token: 'spring.snappy', interruptible: true },
    state: { token: 'fade' },
  };

  /** The view that shows: `grid`, `spectrum` or `sliders`. It changes when the user switches. An invalid value is `grid`. */
  @property()
  accessor view: GlassColorPickerView = 'grid';

  /** Lets the user set the opacity. `value` is then `#rrggbbaa`. */
  @property({ type: Boolean, reflect: true })
  accessor alpha = false;

  /** Where the hex field shows: `always` (default), or `sliders`, only with the sliders, as Apple does. */
  @property({ attribute: 'hex-field' })
  accessor hexField: GlassColorHexField = 'always';

  /** The texts of the picker, all or some. Property only. The defaults are English. */
  @property({ attribute: false })
  accessor strings: GlassColorStrings | null = null;

  readonly #motion = new MotionController(this);
  readonly #preferences = new GlassPreferencesController(this);
  readonly #grid = new GridFocusController(this, { items: () => this.#cells });

  /** The hue, saturation and lightness of the value. Kept apart, because a hex value forgets the hue of black, white and grey. */
  #hsl: HslColor = { h: 0, s: 1, l: 0 };
  /** The colours of the grid, made on first use. */
  #colors: string[][] | undefined;
  /** True after an `input` that has had no `change` yet. */
  #uncommitted = false;
  /** Ends the drag in progress. */
  #endDrag: (() => void) | undefined;
  /** Which of the two spectrum inputs is the Tab stop. */
  #axis: 'hue' | 'lightness' = 'hue';

  constructor() {
    super();
    new GlassLabelController(this, () => this.#query('.base'));
    new FocusRingController(this, { onChange: (style) => this.setCustomState('focus-ring-apple', style === 'apple') });
  }

  override connectedCallback(): void {
    upgradeProperties(this, ['view', 'alpha', 'hexField', 'strings']);
    super.connectedCallback();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#endDrag?.();
  }

  override formDisabledCallback(disabled: boolean): void {
    super.formDisabledCallback(disabled);
    if (disabled) this.#endDrag?.();
  }

  /** A hex colour as the native input writes it; black for anything else. */
  protected override sanitizeValue(raw: string): string {
    return formatHex(parseHex(raw) ?? BLACK, this.alpha);
  }

  #query<T extends HTMLElement>(selector: string): T | null {
    return (this.renderRoot as ParentNode | undefined)?.querySelector<T>(selector) ?? null;
  }

  get #cells(): HTMLElement[] {
    return [...((this.renderRoot as ParentNode | undefined)?.querySelectorAll<HTMLElement>('.cell') ?? [])];
  }

  get #color(): RgbaColor {
    return parseHex(this.value) ?? BLACK;
  }

  get #view(): GlassColorPickerView {
    return VIEWS.includes(this.view) ? this.view : 'grid';
  }

  #text(key: keyof typeof DEFAULT_COLOR_STRINGS): string {
    return this.strings?.[key] || DEFAULT_COLOR_STRINGS[key];
  }

  /** Takes a colour from the user: sets the value and fires `input` when it is a new one. */
  #pick(color: RgbaColor, hsl?: HslColor): void {
    if (this.formDisabled) return;
    if (hsl) this.#hsl = hsl;
    const next = formatHex(color, this.alpha);
    // The hue of black or white can move without a new value: the thumb still has to follow.
    if (next === this.value) return this.requestUpdate();
    this.value = next;
    this.#uncommitted = true;
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  }

  /** Fires `change` when the user changed the colour since the last one. */
  #commit(): void {
    if (!this.#uncommitted) return;
    this.#uncommitted = false;
    this.dispatchEvent(new Event('change', { bubbles: true }));
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
    const color = this.#color;
    if (formatHex(hslToRgb(this.#hsl)) !== formatHex(color)) {
      const hsl = rgbToHsl(color);
      this.#hsl = hsl.s === 0 ? { ...hsl, h: this.#hsl.h } : hsl;
    }
  }

  protected override render(): TemplateResult {
    const view = this.#view;
    const disabled = this.formDisabled;
    // The parts inside fire their own `input` and `change` (a switch of the view, a half typed number). None of them is an event of
    // the picker, so they stop here; the picker fires its own.
    return html`<div class="base" part="base" role="group" @input=${this.#stop} @change=${this.#stop}>
      <div class="header">
        <glass-segmented-control
          class="views"
          part="views"
          aria-label=${this.#text('view')}
          .value=${live(view)}
          ?disabled=${disabled}
          @change=${this.#onView}
          >${VIEWS.map((name) => html`<glass-segment value=${name}>${this.#text(name)}</glass-segment>`)}</glass-segmented-control
        >
        ${eyeDropper() && resolveSetting(this, 'systemApis')
          ? html`<glass-icon-button
              part="eyedropper"
              type="button"
              variant="borderless"
              .icon=${tablerColorPicker}
              label=${this.#text('eyedropper')}
              ?disabled=${disabled}
              @click=${this.#onEyeDropper}
            ></glass-icon-button>`
          : nothing}
      </div>
      <div class="panel" part="panel">
        ${view === 'grid' ? this.#renderGrid() : view === 'spectrum' ? this.#renderSpectrum() : this.#renderSliders()}
      </div>
      ${this.alpha ? this.#renderSlider('a', this.#text('opacity'), 100, Math.round(this.#color.a * 100)) : nothing}
      <div class="footer">
        <span class="preview" part="preview"></span>
        ${this.hexField === 'sliders' && view !== 'sliders'
          ? nothing
          : html`<glass-text-field
              class="hex"
              part="hex"
              dir="ltr"
              aria-label=${this.#text('hex')}
              autocomplete="off"
              spellcheck="false"
              clear-button="never"
              .value=${live(this.value)}
              ?disabled=${disabled}
              @change=${this.#onHex}
            ></glass-text-field>`}
      </div>
    </div>`;
  }

  #renderGrid(): TemplateResult {
    const colors = (this.#colors ??= gridColors());
    const current = formatHex(this.#color);
    const name = this.strings?.colorName ?? ((hex: string) => hex);
    return html`<div
      class="grid"
      part="grid"
      role="grid"
      aria-label=${this.#text('grid')}
      @pointerdown=${this.#onGridDown}
      @click=${this.#onGridClick}
      @keydown=${this.#onGridKey}
    >
      ${colors.map(
        (row) =>
          html`<div class="row" role="row">
            ${row.map(
              (hex) =>
                html`<span
                  class="cell"
                  part="cell"
                  role="gridcell"
                  data-color=${hex}
                  aria-label=${name(hex)}
                  aria-selected=${hex === current ? 'true' : 'false'}
                  aria-disabled=${this.formDisabled ? 'true' : nothing}
                ></span>`,
            )}
          </div>`,
      )}
    </div>`;
  }

  #renderSpectrum(): TemplateResult {
    const hue = Math.round(this.#hsl.h);
    const lightness = Math.round(this.#hsl.l * 100);
    // Two native ranges carry the roles, the values and the focus; they lie invisible over the field and the pointer goes past them.
    return html`<div class="spectrum" part="spectrum" @pointerdown=${this.#onSpectrumDown} @mousedown=${this.#onSpectrumMouse}>
      <span class="thumb" part="thumb"></span>
      <input
        class="axis hue"
        type="range"
        min="0"
        max="360"
        aria-label=${this.#text('hue')}
        aria-valuetext=${`${hue}°`}
        tabindex=${this.#axis === 'hue' ? '0' : '-1'}
        .value=${live(String(hue))}
        ?disabled=${this.formDisabled}
        @input=${this.#onAxis}
        @change=${this.#onAxisChange}
        @keydown=${this.#onSpectrumKey}
      />
      <input
        class="axis lightness"
        type="range"
        min="0"
        max="100"
        aria-label=${this.#text('lightness')}
        aria-orientation="vertical"
        aria-valuetext=${`${lightness}%`}
        tabindex=${this.#axis === 'lightness' ? '0' : '-1'}
        .value=${live(String(lightness))}
        ?disabled=${this.formDisabled}
        @input=${this.#onAxis}
        @change=${this.#onAxisChange}
        @keydown=${this.#onSpectrumKey}
      />
    </div>`;
  }

  #renderSliders(): TemplateResult {
    const { r, g, b } = this.#color;
    return html`<div class="sliders">
      ${this.#renderSlider('r', this.#text('red'), 255, r)} ${this.#renderSlider('g', this.#text('green'), 255, g)}
      ${this.#renderSlider('b', this.#text('blue'), 255, b)}
    </div>`;
  }

  /** One slider with its caption and number field. `a` is the opacity in percent. */
  #renderSlider(channel: Channel | 'a', label: string, max: number, value: number): TemplateResult {
    return html`<div class="slider" data-channel=${channel}>
      <span class="caption" aria-hidden="true" aria-disabled=${this.formDisabled ? 'true' : nothing}>${label}</span>
      <glass-slider
        class="channel"
        part="channel"
        aria-label=${label}
        max=${max}
        .value=${live(String(value))}
        ?disabled=${this.formDisabled}
        @input=${this.#onChannel}
        @change=${this.#onChannelChange}
      ></glass-slider>
      <glass-number-field
        class="number"
        part="field"
        aria-label=${label}
        min="0"
        max=${max}
        step="1"
        .value=${live(String(value))}
        ?disabled=${this.formDisabled}
        @input=${this.#onChannel}
        @change=${this.#onChannelChange}
      ></glass-number-field>
    </div>`;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // Colours and positions go through the CSSOM: a strict `style-src` CSP blocks a style attribute.
    const color = this.#color;
    const opaque = formatHex(color);
    const base = this.#query('.base')!;
    base.style.setProperty('--_color', formatHex(color, true));
    base.style.setProperty('--_opaque', opaque);
    base.style.setProperty('--_x', String(this.#hsl.h / 360));
    base.style.setProperty('--_y', String(1 - this.#hsl.l));
    for (const row of this.renderRoot.querySelectorAll<HTMLElement>('.slider')) {
      const channel = row.dataset.channel as Channel | 'a';
      const end = (value: number): string => (channel === 'a' ? formatHex({ ...color, a: value }, true) : formatHex({ ...color, [channel]: value * 255 }));
      row.style.setProperty('--_from', end(0));
      row.style.setProperty('--_to', end(1));
    }
    this.#syncGrid();
    if (changed.has('view') && changed.get('view') !== undefined) {
      const panel = this.#query('.panel');
      if (panel) void this.#motion.run('state', { opacity: 1 }, { target: panel, from: { opacity: 0 } });
    }
  }

  /** Colours new cells, and makes the picked one the Tab stop of the grid unless the user is moving through it. */
  #syncGrid(): void {
    const cells = this.#cells;
    if (cells.length === 0) return;
    if (!cells[0]!.style.backgroundColor) for (const cell of cells) cell.style.backgroundColor = cell.dataset.color!;
    this.#grid.sync();
    const focused = (this.renderRoot as ShadowRoot).activeElement;
    if (focused?.classList.contains('cell')) return;
    const selected = cells.find((cell) => cell.getAttribute('aria-selected') === 'true');
    if (selected) this.#grid.setActive(selected);
  }

  readonly #stop = (event: Event): void => event.stopPropagation();

  readonly #onView = (event: Event): void => {
    this.view = (event.currentTarget as ValueElement).value as GlassColorPickerView;
  };

  readonly #onEyeDropper = async (): Promise<void> => {
    const Dropper = eyeDropper();
    if (!Dropper) return;
    try {
      const picked = parseHex((await new Dropper().open()).sRGBHex);
      if (!picked) return;
      this.#pick({ ...picked, a: this.#color.a });
      this.#commit();
    } catch {
      // The user pressed Escape: nothing was picked.
    }
  };

  // Pointer: the grid and the spectrum follow it the same way.

  /** Calls `move` for the press and every move until the pointer is released, then commits. */
  #track(event: PointerEvent, move: (event: PointerEvent) => void, done?: () => void): void {
    if (!event.isPrimary || event.button !== 0 || this.formDisabled || this.#endDrag) return;
    const target = event.currentTarget as HTMLElement;
    const id = event.pointerId;
    const onMove = (next: PointerEvent): void => {
      if (next.pointerId === id) move(next);
    };
    const onEnd = (next: PointerEvent): void => {
      if (next.pointerId === id) end();
    };
    const end = (): void => {
      this.#endDrag = undefined;
      target.removeEventListener('pointermove', onMove);
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) target.removeEventListener(type, onEnd);
      this.setCustomState('dragging', false);
      done?.();
      this.#commit();
    };
    this.#endDrag = end;
    this.setCustomState('dragging', true);
    target.addEventListener('pointermove', onMove);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) target.addEventListener(type, onEnd);
    try {
      target.setPointerCapture(id);
    } catch {
      // A synthetic event has no active pointer. The moves over the target still arrive.
    }
    move(event);
  }

  readonly #onGridDown = (event: PointerEvent): void => {
    const grid = event.currentTarget as HTMLElement;
    this.#track(
      event,
      (at) => {
        const box = grid.getBoundingClientRect();
        const along = (at.clientX - box.left) / box.width;
        const x = getComputedStyle(grid).direction === 'rtl' ? 1 - along : along;
        const column = clamp(Math.floor(x * GRID_COLUMNS), 0, GRID_COLUMNS - 1);
        const row = clamp(Math.floor(((at.clientY - box.top) / box.height) * GRID_ROWS), 0, GRID_ROWS - 1);
        this.#pickHex(this.#colors![row]![column]!);
      },
      () => {
        // The focus went to the pressed cell; a drag ended on another one.
        const selected = this.#query('.cell[aria-selected="true"]');
        if (selected && (this.renderRoot as ShadowRoot).activeElement?.classList.contains('cell')) this.#grid.focusItem(selected);
      },
    );
  };

  /** A click with no pointer (a screen reader). After a pointer press the colour is picked already, so this changes nothing. */
  readonly #onGridClick = (event: Event): void => {
    const cell = (event.target as HTMLElement).closest<HTMLElement>('.cell');
    if (!cell) return;
    this.#pickHex(cell.dataset.color!);
    this.#commit();
  };

  readonly #onGridKey = (event: KeyboardEvent): void => {
    if ((event.key !== 'Enter' && event.key !== ' ') || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    this.#onGridClick(event);
  };

  /** Picks an opaque colour and keeps the opacity. */
  #pickHex(hex: string): void {
    this.#pick({ ...parseHex(hex)!, a: this.#color.a });
  }

  #pickHsl(hsl: HslColor): void {
    this.#pick({ ...hslToRgb(hsl), a: this.#color.a }, hsl);
  }

  readonly #onSpectrumDown = (event: PointerEvent): void => {
    const field = event.currentTarget as HTMLElement;
    const thumb = this.#query('.thumb')!;
    this.#track(
      event,
      (at) => {
        const box = field.getBoundingClientRect();
        this.#pickHsl({ h: clamp((at.clientX - box.left) / box.width, 0, 1) * 360, s: 1, l: 1 - clamp((at.clientY - box.top) / box.height, 0, 1) });
      },
      () => void this.#motion.run('press', { scale: 1 }, { target: thumb }),
    );
    if (this.#endDrag) void this.#motion.run('press', { scale: PRESSED_SCALE }, { target: thumb });
  };

  /** The field itself takes no focus: a press gives it to the Tab stop, so the arrow keys go on from there. */
  readonly #onSpectrumMouse = (event: MouseEvent): void => {
    event.preventDefault();
    this.#query(`.${this.#axis}`)?.focus();
  };

  /**
   * Moves one axis and keeps the saturation, so a muted colour stays muted. A grey has no saturation and so no hue to move: a step
   * of its hue makes it a full colour, else the keys could never leave the greys.
   */
  #moveAxis(axis: 'hue' | 'lightness', value: number): void {
    const { h, s, l } = this.#hsl;
    this.#pickHsl(axis === 'hue' ? { h: clamp(value, 0, 360), s: s || 1, l } : { h, s, l: clamp(value, 0, 100) / 100 });
  }

  /** Assistive technology moved one of the two ranges, or a native Home or End did. */
  readonly #onAxis = (event: Event): void => {
    const input = event.currentTarget as HTMLInputElement;
    this.#moveAxis(input.classList.contains('hue') ? 'hue' : 'lightness', Number(input.value));
  };

  readonly #onAxisChange = (): void => this.#commit();

  readonly #onSpectrumKey = (event: KeyboardEvent): void => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const step = event.shiftKey ? KEY_STEP * 10 : KEY_STEP;
    const page = KEY_STEP * 10;
    const move = (
      { ArrowRight: ['hue', step], ArrowLeft: ['hue', -step], ArrowUp: ['lightness', step], ArrowDown: ['lightness', -step], PageUp: ['lightness', page], PageDown: ['lightness', -page] } as Record<
        string,
        ['hue' | 'lightness', number]
      >
    )[event.key];
    // Home and End are the native ones: the ends of the axis that has the focus.
    if (!move) return;
    event.preventDefault();
    const [axis, by] = move;
    this.#moveAxis(axis, Math.round(axis === 'hue' ? this.#hsl.h : this.#hsl.l * 100) + by);
    this.#commit();
    // The focus goes to the axis that changed, so a screen reader speaks its new value.
    if (axis !== this.#axis) {
      this.#axis = axis;
      this.requestUpdate();
      this.#query(`.${axis}`)?.focus();
    }
  };

  // The sliders and fields.

  readonly #onChannel = (event: Event): void => {
    const control = event.currentTarget as ValueElement & { max: string };
    const value = Number(control.value);
    // A half typed number: wait for a usable one, or for `change`.
    if (control.value === '' || value < 0 || value > Number(control.max)) return;
    this.#setChannel(control, value);
  };

  readonly #onChannelChange = (event: Event): void => {
    const control = event.currentTarget as ValueElement & { max: string };
    if (control.value !== '') this.#setChannel(control, clamp(Number(control.value), 0, Number(control.max)));
    // Show the value that counts again after a number out of range or an empty field.
    this.requestUpdate();
    this.#commit();
  };

  #setChannel(control: HTMLElement, value: number): void {
    const channel = control.closest<HTMLElement>('.slider')!.dataset.channel as Channel | 'a';
    this.#pick({ ...this.#color, [channel]: channel === 'a' ? value / 100 : Math.round(value) });
  }

  readonly #onHex = (event: Event): void => {
    const text = (event.currentTarget as ValueElement).value;
    const color = parseHex(text);
    // Only 4 and 8 digits hold an opacity: without one the current one stays. A text that is no colour goes back to the value.
    const digits = text.trim().replace('#', '').length;
    if (color) this.#pick({ ...color, a: digits === 4 || digits === 8 ? color.a : this.#color.a });
    this.requestUpdate();
    this.#commit();
  };
}
