import { html, nothing, type PropertyDeclaration, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { live } from 'lit/directives/live.js';
import { ref } from 'lit/directives/ref.js';
import { repeat } from 'lit/directives/repeat.js';
import { GlassLabelController } from '../a11y/label';
import { GlassPreferencesController } from '../a11y/preferences';
import { GlassSegment } from '../components/segment/segment';
import { GlassSurface } from '../components/surface/surface';
import { GROUP_OPT_OUT } from '../glass/group-link';
import { DragTracker, type DragState } from '../gestures/drag-tracker';
import { DEFAULT_COMMIT_VELOCITY } from '../gestures/thresholds';
import { GlassElement } from '../glass-element';
import { FocusRingController } from '../interaction/focus-ring';
import { PressController, type PressOrigin } from '../interaction/press';
import { resolveDirection } from '../locale/resolve';
import { MotionController } from '../motion/motion-controller';
import type { MotionMap } from '../motion/motion-map';
import { FormAssociatedMixin, type GlassFormValue } from '../mixins/form-associated';
import { segmentedBaseStyles } from './segmented-base.styles';

/** Where the thumb is: the index of the segment it covers (0 for the first). A motion channel on `.base`. */
const POSITION = '--glass-segmented-position';

/** How far the thumb has grown from its rest size to its pressed size (0 to 1). A motion channel on `.base`. */
const GROW = '--glass-segmented-grow';

/** The name every inner radio gets, so the browser groups them (one shadow root, one group). */
const RADIO_NAME = 'segment';

/** A segment as the base sees it: the element, its key and what the radio needs from it. */
interface SegmentItem {
  readonly element: HTMLElement;
  /** Index among all `glass-segment` children, hidden ones included, so hiding a segment does not change another one's key. */
  readonly index: number;
  /** The `value` attribute, else the index as a string. */
  readonly key: string;
  /** The `label` attribute (an icon-only segment), trimmed, or `null`. */
  readonly label: string | null;
  readonly disabled: boolean;
}

/**
 * Base class of the segmented controls (B5): `glass-segmented-control` now, the scope bar (S38) and the tab view (S35) later.
 * It is abstract and has no tag. A subclass only gives it a tag name (and may add styles).
 *
 * The segments are the `glass-segment` children of the host. The base renders one native `<input type="radio">` per
 * visible segment in its own shadow root, all with one inner name, so the browser groups them: one Tab stop on the
 * checked radio (the first one while none is checked), all four arrow keys move and select (and wrap, and follow
 * right-to-left text), Space checks the focused one, and `required` counts natively (D: Q18). Each segment is placed in
 * its `<label part="segment">` with manual slot assignment (`slot.assign()`), so the radio and the slotted text or icon
 * sit in one label and the text names the radio. A segment with a `label` attribute (an icon-only one) names the radio
 * with `aria-label`. Hidden segments (`hidden`) get no radio. The box of the radios has the role `radiogroup` and takes
 * the name of the host (`aria-label`, `aria-labelledby`, a `<label>`), see `GlassLabelController`.
 *
 * Form: `FormAssociatedMixin`. The `value` attribute is the default, the `value` property is the current value, and a
 * form reset goes back to the default. The value of a segment is its `value` attribute, else its index as a string
 * (among all `glass-segment` children). The form data holds the value of the selected segment, and nothing while no segment is
 * selected. `required` and no selection make it invalid (`valueMissing`). A `value` that matches no segment is kept and
 * selects nothing; it selects its segment when that one arrives. None selected is allowed (native radios, UIKit `noSegment`):
 * the thumb is not drawn then.
 *
 * The thumb is one element over the selected segment. A change of the selection, by the user or by `value`, slides it with
 * the `state` animation; under Reduce Motion it jumps. While it is pressed or dragged it becomes a glass lens (like the
 * switch thumb): the embedded `glass-surface` follows the `renderer` and `glass-level` settings, and with `webgl` it is
 * given the track as its `under`. Define `GlassSurface` too: the base lists it (and `GlassSegment`) in `dependencies`.
 * Dragging the thumb (or the track) along the inline axis, flipped in right-to-left text, follows the finger 1:1 and settles
 * on the nearest enabled segment, or the next one for a fling. The commit fires the native `input` then `change`, once, and
 * only if the value changed. A drag swallows the click that follows it. The `gestures` setting turns the drag off; a tap and
 * the arrow keys still work. Under Reduce Motion the thumb jumps; a drag still follows the finger.
 *
 * For a subclass: set `static tagName`. The segment list is read from the light DOM children; nothing else is needed.
 * Protected: `segmentValues` (the keys of the visible segments in order), `selectedPosition` (the position of the selected
 * one among them, or -1), `thumbMoved(position)` (hook, the thumb heads for a new position).
 *
 * @csspart base - The track: the box of the radios and the thumb (`role="radiogroup"`).
 * @csspart thumb - The thumb. It grows while pressed or dragged.
 * @csspart surface - The glass lens inside the thumb. It exists only while the thumb is pressed or dragged.
 * @csspart segment - The label of one segment: the radio and the slotted text or icon.
 * @csspart control - The wrapped native radio. It is transparent and covers its segment.
 *
 * @slot - The `glass-segment` elements. They are assigned by hand to the label of their radio; a hidden one is not shown.
 *
 * @cssstate dragging - The thumb is being dragged.
 * @cssstate pressed - The thumb is pressed (pointer).
 * @cssstate invalid - The user touched the control (a change, a failed check or a submit) and it is not valid. Draws the red ring.
 * @cssstate disabled - The control is disabled, by its own attribute or by a disabled `<fieldset>`.
 * @cssstate more-contrast - Increase Contrast is on.
 * @cssstate selected-disabled - The selected segment is disabled.
 * @cssstate focus-ring-apple - The Apple focus ring is on (the `focusRing` setting).
 * @cssstate platform-ios - The resolved platform is iOS. Capsule track, height 32 / 28 / 50.
 * @cssstate platform-macos - The resolved platform is macOS. Radius 6, height 24 / 20 / 32, separators between the segments.
 * @cssstate control-size-small - The resolved control size is small.
 * @cssstate control-size-medium - The resolved control size is medium.
 * @cssstate control-size-large - The resolved control size is large.
 *
 * @attr {string} value - Default value: the `value` of the segment that is selected at first. The `value` property is the current value.
 * @attr {string} name - Name of the control in the form data.
 * @attr {boolean} disabled - Disables the control and leaves it out of the form data.
 * @attr {boolean} required - A segment must be selected for the form to be valid.
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting). `reduced` and `none`: the thumb jumps.
 * @attr {string} motion-state - Motion override of the thumb sliding to another segment (setting).
 * @attr {string} motion-drag - Motion override of the drag release (setting).
 * @attr {string} motion-press - Motion override of the thumb growing while pressed (setting).
 * @attr {string} motion-morph - Motion override of the thumb following added or removed segments (setting).
 * @attr {boolean} gestures - `off` turns the drag off (setting). A tap and the keys still work.
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Glass method of the lens (setting).
 *
 * @fires input - The user selected another segment (tap, key or drag). Native event, composed.
 * @fires change - The user selected another segment. Native event, dispatched again on the host because the inner one is not composed.
 */
export abstract class GlassSegmentedBase extends FormAssociatedMixin(GlassElement) {
  /** @internal The elements the template uses. `define()` registers them first (G26-e). */
  static dependencies = [GlassSurface, GlassSegment];

  /**
   * The segments are assigned to their labels by hand: a radio and its slotted segment sit in one `<label>`. Focus is
   * delegated, so `focus()` goes to the first radio.
   */
  static override shadowRootOptions: ShadowRootInit = {
    ...GlassElement.shadowRootOptions,
    slotAssignment: 'manual',
  };

  static override styles = [segmentedBaseStyles];

  /**
   * `press` grows the thumb, `state` slides it after a tap, a key or a `value`, `drag` is the release of a drag, `morph` is
   * the thumb following segments that were added or removed. All the channels are movement: Reduce Motion makes them jump.
   */
  static motion: MotionMap = {
    press: { token: 'spring.snappy', interruptible: true, movement: [GROW] },
    state: { token: 'spring.snappy', interruptible: true, movement: [POSITION] },
    drag: { token: 'spring.bouncy', movement: [POSITION] },
    morph: { token: 'spring.smooth', interruptible: true, movement: [POSITION] },
  };

  readonly #motion = new MotionController(this);
  readonly #preferences = new GlassPreferencesController(this);

  /** The pointer press (the thumb grows only when the press starts on it). */
  readonly #press = new PressController(this, {
    onChange: (pressed, origin) => this.#onPress(pressed, origin),
    disabled: () => this.formDisabled,
    // A key press is the native radio's: no lens for it.
    keys: [],
  });

  /** Private: a public `gestures` member would shadow the setting of that name. */
  readonly #drag = new DragTracker(this, {
    target: () => this.#base,
    axis: 'x',
    // A disabled control, no thumb, or fewer than two enabled segments: nothing to drag.
    shouldStart: () => !this.formDisabled && this.#target !== undefined && this.#target >= 0 && this.#enabledCount() > 1,
    onStart: (state) => this.#onDragStart(state),
    onMove: (state) => this.#onDragMove(state),
    onEnd: (state) => this.#onDragEnd(state),
    onCancel: () => this.#onDragCancel(),
  });

  #observer: MutationObserver | undefined;
  #customMessage = '';
  /** The position the thumb is heading for or resting at. `undefined` until the first render, -1 while nothing is selected. */
  #target: number | undefined;
  /** The keys of the segments at the last render, to tell a structure change from a selection change. */
  #signature = '';
  /** True from the first render to the end of that task: a change in it jumps instead of animating. */
  #fresh = false;
  #dragging = false;
  #dragStart = 0;
  #dragStartCell = 1;
  #pressOnThumb = false;
  /** True while the thumb is grown (pressed on it, or dragged), so the grow animation runs only when that changes. */
  #grown = false;
  /** True while the glass lens is rendered: from the start of the grow until the thumb is back at rest size. */
  #lens = false;

  /** A segment must be selected for the form to be valid. */
  @property({ type: Boolean, reflect: true })
  accessor required = false;

  constructor() {
    super();
    // Names the box of the radios from `aria-label`, `aria-labelledby` and the labels of the host, like the tab bar does for its tablist.
    new GlassLabelController(this, () => this.#base);
    new FocusRingController(this, { onChange: (style) => this.setCustomState('focus-ring-apple', style === 'apple') });
    // A failed check or a submit fires `invalid` on the host, a user change fires `change`: from then on the control shows its validity, like `:user-invalid`.
    this.addEventListener('invalid', this.#touch);
    this.addEventListener('change', this.#touch);
    this.addEventListener('keydown', this.#onKeyDown);
  }

  /**
   * The four arrow keys move and select, wrap, skip disabled segments, and flip in right-to-left text. Done here for every engine:
   * WebKit's native radio group neither wraps nor follows the text direction.
   */
  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const step =
      event.key === 'ArrowRight' ? this.#sign : event.key === 'ArrowLeft' ? -this.#sign : event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (step === 0) return;
    const radios = this.#radios();
    const from = radios.indexOf(event.composedPath()[0] as HTMLInputElement);
    if (from < 0) return;
    event.preventDefault();
    for (let i = 1; i < radios.length; i++) {
      const radio = radios[(from + step * i + radios.length * i) % radios.length]!;
      if (radio.disabled) continue;
      radio.focus();
      const item = this.#items().find((candidate) => this.#radioOf(candidate.element) === radio);
      if (item) this.#commit(item);
      return;
    }
  };

  /** The radio that takes the focus from outside: the checked enabled one, else the first enabled one (delegated focus alone would pick the first radio). */
  override focus(options?: FocusOptions): void {
    const radios = this.#radios();
    const target = radios.find((radio) => radio.checked && !radio.disabled) ?? radios.find((radio) => !radio.disabled);
    if (target) target.focus(options);
    else super.focus(options);
  }

  #touched = false;

  /** Called by the browser on `form.reset()`: back to the default value, and the control is untouched again (no invalid ring). */
  override formResetCallback(): void {
    this.#touched = false;
    super.formResetCallback();
    this.#syncInvalid();
  }

  readonly #touch = (): void => {
    this.#touched = true;
    this.#syncInvalid();
  };

  /** The `invalid` state: the user touched the control and it is not valid. */
  #syncInvalid(): void {
    const control = this.nativeControl;
    this.setCustomState('invalid', this.#touched && !!control && control.willValidate && !control.validity.valid);
  }

  /** `setCustomValidity()` changes validity outside an update: show or clear the invalid look at once. */
  protected override validityChanged(): void {
    this.#syncInvalid();
  }

  /** The keys of the visible segments, in order: what `value` is while that segment is selected. */
  protected get segmentValues(): readonly string[] {
    return this.#items().map((item) => item.key);
  }

  /** The position of the selected segment among the visible ones, or -1 while none is selected. */
  protected get selectedPosition(): number {
    return this.#selectedPosition(this.#items());
  }

  /** Hook: the thumb heads for another position (0 for the first visible segment). Not called for the first render or while no segment is selected. Default: nothing. */
  protected thumbMoved(_position: number): void {}

  // --- the form: the group of radios stands in for one native control ---

  /** The checked radio, else the first enabled one (for the validity), else the first one. `null` before the first render. */
  protected override get nativeControl(): HTMLInputElement | null {
    const root = this.renderRoot as ParentNode | undefined;
    if (!root) return null;
    return (
      root.querySelector<HTMLInputElement>('input.control:checked') ??
      root.querySelector<HTMLInputElement>('input.control:not(:disabled)') ??
      root.querySelector<HTMLInputElement>('input.control')
    );
  }

  /** The value of the selected segment, nothing while none is selected. */
  protected override formValue(): GlassFormValue {
    return this.#selectedItem(this.#items())?.key ?? null;
  }

  protected override formState(): GlassFormValue {
    return this.formValue();
  }

  /** Called by the browser when it restores the value (history navigation, autofill). */
  override formStateRestoreCallback(state: string | File | FormData | null, _mode: 'restore' | 'autocomplete'): void {
    // No saved state means nothing was selected (like the rating): null is the empty value.
    this.value = typeof state === 'string' ? state : '';
  }

  /** Called by the browser when the disabled state of the control or its fieldset changes. */
  override formDisabledCallback(disabled: boolean): void {
    super.formDisabledCallback(disabled);
    if (disabled) this.#drag.cancel();
    this.#applyRadios();
  }

  /** Sets a custom error message on every radio, so the validity is the same whichever radio stands in for the group. */
  override setCustomValidity(message: string): void {
    this.#customMessage = message;
    super.setCustomValidity(message);
    for (const radio of this.#radios()) radio.setCustomValidity(message);
  }

  /** `required` and `disabled` set from code reach every radio and the validity in the same task, like a native control. */
  override requestUpdate(name?: PropertyKey, oldValue?: unknown, options?: PropertyDeclaration): void {
    super.requestUpdate(name, oldValue, options);
    // Not before the first render: there is no radio yet, and `render()` reads both.
    // `value` too: validity follows a `value` set from code, a reset and a restore in the same task, not at the next render.
    if ((name === 'required' || name === 'disabled' || name === 'value') && this.hasUpdated) this.#applyRadios();
  }

  // --- the segments ---

  /** The visible segments in order. Read from the attributes, so a segment that is not upgraded yet counts too. */
  #items(): SegmentItem[] {
    const all = Array.from(this.children).filter((child): child is HTMLElement => child.localName === 'glass-segment');
    const items: SegmentItem[] = [];
    all.forEach((element, index) => {
      if (element.hasAttribute('hidden')) return;
      const value = element.getAttribute('value');
      const label = element.getAttribute('label')?.trim();
      items.push({
        element,
        index,
        key: value ? value : String(index),
        label: label ? label : null,
        disabled: element.hasAttribute('disabled'),
      });
    });
    return items;
  }

  #selectedItem(items: readonly SegmentItem[]): SegmentItem | undefined {
    const value = this.value;
    return value === '' ? undefined : items.find((item) => item.key === value);
  }

  #selectedPosition(items: readonly SegmentItem[]): number {
    const selected = this.#selectedItem(items);
    return selected ? items.indexOf(selected) : -1;
  }

  #enabledCount(): number {
    return this.#items().filter((item) => !item.disabled).length;
  }

  /** The track. Not guarded by `hasUpdated`: Lit calls `hostUpdated` (the label controller, the drag tracker) before it sets that flag. */
  get #base(): HTMLElement | null {
    return (this.renderRoot as ParentNode | undefined)?.querySelector<HTMLElement>('.base') ?? null;
  }

  #radios(): HTMLInputElement[] {
    return Array.from((this.renderRoot as ParentNode | undefined)?.querySelectorAll<HTMLInputElement>('input.control') ?? []);
  }

  /** The radio of a segment, found through the slot that holds it (the radios come in render order, which may be one update behind). */
  #radioOf(element: Element): HTMLInputElement | undefined {
    return this.#radios().find((radio) => (radio.nextElementSibling as HTMLSlotElement | null)?.assignedNodes()[0] === element);
  }

  /** Puts value, disabled, required and the custom message on every radio, then sends the form value and validity. */
  #applyRadios(): void {
    const items = this.#items();
    const selected = this.#selectedItem(items);
    for (const radio of this.#radios()) {
      const slot = radio.nextElementSibling as HTMLSlotElement | null;
      const item = items.find((candidate) => candidate.element === slot?.assignedNodes()[0]);
      if (!item) continue;
      // The mixin writes the value, `disabled` and the message to the one radio it knows; the others stay right here.
      if (radio.value !== item.key) radio.value = item.key;
      radio.disabled = this.formDisabled || item.disabled;
      // The checked radio follows `value` at once, so the validity does too (not at the next render).
      radio.checked = item === selected && !item.disabled;
      radio.required = this.required && !selected?.disabled;
      radio.setCustomValidity(this.#customMessage);
    }
    this.syncFormState();
  }

  // --- life cycle ---

  override connectedCallback(): void {
    // Before `super`: it renders at once (form association), and the segments that arrive later are seen from here on.
    this.#observe();
    super.connectedCallback();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#observer?.disconnect();
    this.#observer = undefined;
    // The tracker and the press controller end without a callback that reaches us in time.
    this.#dragging = false;
    this.#pressOnThumb = false;
    this.setCustomState('dragging', false);
    this.#grown = false;
    this.#lens = false;
    const base = this.#base;
    if (base) {
      this.#motion.track({ [GROW]: 0 }, { target: base });
      // A drag cut off half way must not leave the thumb there: back to the segment `value` stands for.
      const position = this.#selectedPosition(this.#items());
      this.#target = position;
      if (position >= 0) this.#motion.track({ [POSITION]: position }, { target: base });
    }
  }

  /** Watches the child list and the attributes of the segments. A change draws again. */
  #observe(): void {
    this.#observer?.disconnect();
    this.#observer = new MutationObserver((records) => {
      // A text change inside a segment (the text node's parent is the segment) redraws the hidden copy that sizes the column.
      const relevant = records.some((record) => record.target === this || record.target.parentNode === this || record.target.parentNode?.parentNode === this);
      if (relevant) this.requestUpdate();
    });
    this.#observer.observe(this, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['value', 'disabled', 'label', 'hidden'] });
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.setCustomState('more-contrast', this.#preferences.value.moreContrast);
    // A disabled control (own or fieldset): a drag in progress ends and the thumb goes back.
    if (this.formDisabled) this.#drag.cancel();
    const selected = this.#selectedItem(this.#items());
    this.setCustomState('selected-disabled', !!selected?.disabled);
  }

  protected override render(): TemplateResult {
    const items = this.#items();
    const selected = this.#selectedItem(items);
    // No radio is checked (nothing selected, or the selected one is disabled): only the first enabled radio is a Tab stop, so Shift+Tab does not land on the last one.
    const tabStop = selected && !selected.disabled ? undefined : items.find((candidate) => !candidate.disabled);
    const selectedPosition = selected ? items.indexOf(selected) : -1;
    return html`<div
      class="base"
      part="base"
      role="radiogroup"
      aria-required=${ifDefined(this.required ? 'true' : undefined)}
    >
      ${selected
        ? html`<span class="thumb" part="thumb"
            ><span class="fill"></span
            >${this.#lens
              ? html`<glass-surface class="lens" part="surface" radius="control" .under=${this.#base} ${ref(this.#optOutLens)}></glass-surface>`
              : nothing}</span
          >`
        : nothing}
      ${repeat(
        items,
        (item) => item.element,
        (item, position) => html`<label class=${this.#segmentClass(items, position, selectedPosition)} part="segment"
          ><input
            class="control"
            part="control"
            type="radio"
            name=${RADIO_NAME}
            .value=${live(item.key)}
            .checked=${live(item === selected && !item.disabled)}
            .disabled=${live(this.formDisabled || item.disabled)}
            ?required=${this.required && !selected?.disabled}
            tabindex=${ifDefined(!(selected && !selected.disabled) && item !== tabStop ? '-1' : undefined)}
            aria-label=${ifDefined(item.label ?? undefined)}
          /><slot ${ref((slot) => this.#assign(slot, item.element))}></slot
          ><span class="sizer" aria-hidden="true">${item.element.textContent?.trim() ?? ''}</span></label
        >`,
      )}
    </div>`;
  }

  /** `separator` on a segment that has an unselected neighbour before it (macOS draws a line there; CSS shows it on macOS only). */
  #segmentClass(_items: readonly SegmentItem[], position: number, selectedPosition: number): string {
    const separator = position > 0 && position !== selectedPosition && position - 1 !== selectedPosition;
    // `selected` comes from the state, not from `:checked`: a selected segment that is disabled has no checked radio.
    return `segment${position === selectedPosition ? ' selected' : ''}${separator ? ' separator' : ''}`;
  }

  #assign(slot: Element | undefined, element: HTMLElement): void {
    const target = slot as HTMLSlotElement | undefined;
    if (target && target.assignedNodes()[0] !== element) target.assign(element);
  }

  /** Opts the thumb lens out of any glass-effect-group: a lens over its own track is never a group shape (S01). */
  readonly #optOutLens = (surface: Element | undefined): void => {
    if (surface) (surface as GlassSurface)[GROUP_OPT_OUT] = true;
  };

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // The mixin wrote the value and `disabled` to the one radio it knows: put every radio right again, and the form with it.
    this.#applyRadios();
    this.#syncInvalid();
    this.#placeThumb();
  }

  // --- the thumb ---

  /** Moves the thumb to the selected segment: a jump at the first render and when it appears, a `state` or `morph` animation after that. */
  #placeThumb(): void {
    const base = this.#base;
    if (!base) return;
    const items = this.#items();
    // The number of segments, for the width of the thumb. Set here and not in the template: a `style` attribute of the template would wipe the motion channels written on the same element.
    base.style.setProperty('--_count', String(Math.max(1, items.length)));
    const position = this.#selectedPosition(items);
    const signature = items.map((item) => item.key).join('\n');
    const structure = signature !== this.#signature;
    this.#signature = signature;
    const first = this.#target === undefined;
    if (first) {
      // The thumb goes to its end without animation. A `value` set in the same task is part of the initial state too.
      this.#fresh = true;
      queueMicrotask(() => (this.#fresh = false));
    }
    if (this.#dragging || position === this.#target) return;
    const before = this.#target ?? -1;
    this.#target = position;
    if (position < 0) return;
    if (before < 0 || this.#fresh) this.#motion.track({ [POSITION]: position }, { target: base });
    else void this.#motion.run(structure ? 'morph' : 'state', { [POSITION]: position }, { target: base });
    if (!first) this.thumbMoved(position);
  }

  /** The press: it grows the thumb when it starts on it. */
  #onPress(pressed: boolean, origin: PressOrigin | null): void {
    this.setCustomState('pressed', pressed);
    this.#pressOnThumb = pressed && origin !== null && this.#hitsThumb(origin);
    this.#syncGrow();
  }

  /** True when a point (px from the host's top-left corner) is over the selected segment. */
  #hitsThumb(origin: PressOrigin): boolean {
    const items = this.#items();
    const selected = this.#selectedItem(items);
    const radio = selected ? this.#radioOf(selected.element) : undefined;
    const label = radio?.parentElement;
    if (!label) return false;
    const host = this.getBoundingClientRect();
    const rect = label.getBoundingClientRect();
    const x = host.left + origin.x;
    const y = host.top + origin.y;
    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  }

  /** Grows the thumb while it is pressed or dragged, and shrinks it back. The glass lens lives as long as the thumb is grown. */
  #syncGrow(): void {
    const grown = this.#dragging || this.#pressOnThumb;
    if (grown === this.#grown) return;
    this.#grown = grown;
    if (grown) {
      this.#lens = true;
      this.requestUpdate();
    }
    const base = this.#base;
    if (!base) return;
    const run = this.#motion.run('press', { [GROW]: grown ? 1 : 0 }, { target: base });
    // Nothing runs (Reduce Motion, `none`): the size changed at once, so the lens goes at once too.
    if (!grown && !this.#motion.isRunning('press')) return this.#dropLens();
    // Back at rest size and still at rest: the lens is not needed any more.
    void run.then((finished) => {
      if (finished && !this.#grown) this.#dropLens();
    });
  }

  #dropLens(): void {
    if (!this.#lens) return;
    this.#lens = false;
    this.requestUpdate();
  }

  // --- drag ---

  /** `1` in left-to-right text, `-1` in right-to-left: the thumb moves toward inline-end. */
  get #sign(): 1 | -1 {
    return resolveDirection(this) === 'rtl' ? -1 : 1;
  }

  /** Where the thumb is now, in segments (it may be between two). */
  #progress(): number {
    const base = this.#base;
    return (base && this.#motion.current(POSITION, base)) ?? this.#target ?? 0;
  }

  #onDragStart(_state: DragState): void {
    const label = this.#radios()[0]?.parentElement;
    // The width of one segment, from the layout (all segments are equal).
    this.#dragStartCell = Math.max(1, label?.getBoundingClientRect().width ?? 1);
    this.#dragStart = this.#progress();
    this.#dragging = true;
    this.setCustomState('dragging', true);
    this.#syncGrow();
  }

  #onDragMove(state: DragState): void {
    const base = this.#base;
    if (!base) return;
    const last = Math.max(0, this.#items().length - 1);
    const progress = this.#dragStart + (state.dx * this.#sign) / this.#dragStartCell;
    // 1:1 with the finger, also under Reduce Motion.
    this.#motion.track({ [POSITION]: Math.min(last, Math.max(0, progress)) }, { target: base });
  }

  #onDragEnd(state: DragState): void {
    // Disabled in the same task as the release: no commit.
    if (this.formDisabled) return this.#onDragCancel();
    const base = this.#base;
    const items = this.#items();
    const before = this.#selectedPosition(items);
    const velocity = (state.vx * this.#sign) / this.#dragStartCell;
    const end = this.#settleOn(items, this.#progress(), velocity);
    this.#dragging = false;
    this.setCustomState('dragging', false);
    this.#target = end;
    if (base && end >= 0) void this.#motion.release({ [POSITION]: end }, { [POSITION]: velocity }, { target: base });
    this.#syncGrow();
    // The commit fires `input` and `change` itself. It is no click, so the click the tracker swallows does not matter.
    if (end >= 0) this.#commit(items[end]!);
    // No commit happened, or the app put `value` back in a listener: the thumb goes where `value` is.
    const now = this.#selectedPosition(this.#items());
    // `#placeThumb` skips the hook here (the target is set already), so tell the subclass the thumb moved.
    if (now >= 0 && now !== before) this.thumbMoved(now);
    if (base && now !== end) {
      this.#target = now;
      if (now >= 0) void this.#motion.release({ [POSITION]: now }, undefined, { target: base });
    }
  }

  #onDragCancel(): void {
    this.#dragging = false;
    this.setCustomState('dragging', false);
    const position = this.#selectedPosition(this.#items());
    this.#target = position;
    const base = this.#base;
    if (base && position >= 0) void this.#motion.release({ [POSITION]: position }, undefined, { target: base });
    this.#syncGrow();
  }

  /**
   * The enabled segment a release settles on: the nearest to where the thumb is, or, for a fling past the commit velocity
   * (segments per second times 1, compared in px/s units by the caller's scale), the next enabled one in that direction.
   */
  #settleOn(items: readonly SegmentItem[], progress: number, velocity: number): number {
    const enabled = items.map((item, position) => (item.disabled ? -1 : position)).filter((position) => position >= 0);
    if (enabled.length === 0) return -1;
    const nearest = enabled.reduce((best, position) => (Math.abs(position - progress) < Math.abs(best - progress) ? position : best));
    // `velocity` is in segments per second; the commit velocity is in px/s, so a fling is judged on the px scale.
    if (Math.abs(velocity * this.#dragStartCell) < DEFAULT_COMMIT_VELOCITY) return nearest;
    // From where the thumb is now, not from where the drag started: the next enabled segment past it in the fling direction.
    const ahead = velocity > 0 ? enabled.filter((position) => position > progress) : enabled.filter((position) => position < progress).reverse();
    return ahead[0] ?? nearest;
  }

  /** Selects a segment the way the user would, without a click: the radio is checked, then native `input` and `change` fire. Does nothing when it is already selected or disabled. */
  #commit(item: SegmentItem): void {
    const radio = this.#radioOf(item.element);
    if (!radio || this.formDisabled || radio.disabled || radio.checked) return;
    radio.checked = true;
    radio.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
    radio.dispatchEvent(new Event('change', { bubbles: true }));
  }
}
