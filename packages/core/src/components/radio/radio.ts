import { html, type PropertyDeclaration, type PropertyValues, type TemplateResult } from 'lit';
import { GlassToggleInputBase } from '../../bases/toggle-input-base';
import { toggleLayoutStyles } from '../../bases/toggle-layout-styles';
import { focusRingStyles } from '../../interaction/focus-ring';
import { isComposing, navigationAction } from '../../interaction/key-map';
import { resolveDirection } from '../../locale/resolve';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import type { GlassRadioGroup } from '../radio-group/radio-group';
import { radioStyles } from './radio.styles';

/** How far the fill and the dot are faded in, 0 (off) to 1 (on). A motion channel on `.base`. */
const FILL = '--glass-radio-fill';

/** How far the pressed shade is faded in, 0 to 1. A motion channel on `.base`. */
const PRESS = '--glass-radio-press';

/** The tag of the group a radio can sit in. A string, so this file does not import the group (the group imports this file). */
const GROUP_TAG = 'glass-radio-group';

/**
 * A radio button that works in a plain `<form>`, like a native `<input type="radio">` (S07, C1-08).
 *
 * It wraps `<input type="radio">`. Each native input sits in its own shadow root, so the browser cannot group them: the radio
 * does it in script, like native radios do:
 *
 * - The group is the radios of the same `glass-radio-group`, else the radios with the same `name` in the same form (or the same
 *   tree when there is no form). A radio with no `name` and no group stands alone.
 * - Checking a radio unchecks the others of its group, without events. A click on a checked radio does nothing (native).
 * - Each radio submits its own `value` (default `"on"`) while it is checked (S07-d).
 * - `required` on any radio of a group makes the group invalid while none is checked (native).
 * - Outside a `glass-radio-group`, same-name radios behave like native ones: the arrow keys move and select, and the
 *   checked radio (else the first) is the one Tab stop. Inside a `glass-radio-group` the group does this.
 *
 * It carries its own label (S07-g): the default slot is the trailing text, and a click on it selects the radio. On both platforms
 * it has the macOS look (S07-a): a circle with an accent fill and a white dot, at the platform size.
 *
 * @example
 * // <glass-radio name="size" value="s">Small</glass-radio> <glass-radio name="size" value="m" checked>Medium</glass-radio>
 *
 * @tagname glass-radio
 *
 * @slot - The label, trailing the circle. Clicking it selects the radio.
 *
 * @csspart base - The box that holds the drawn circle and the input.
 * @csspart box - The drawn circle with its fill and dot.
 * @csspart dot - The dot in the middle.
 * @csspart control - The wrapped native input. It is transparent and covers the circle.
 * @csspart label - The trailing label.
 * @cssstate disabled - The radio is disabled, by its own attribute, by its group or by a disabled `<fieldset>`.
 * @cssstate platform-ios - The resolved platform is iOS. The circle is 22 px.
 * @cssstate platform-macos - The resolved platform is macOS. The circle is 16 px.
 *
 * @attr {string} name - Name of the radio group in the form data.
 * @attr {boolean} disabled - Disables the radio and leaves it out of the form data.
 * @attr {string} value - Value sent with the form while the radio is checked. Default `on`.
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting). `reduced`: fades. `none`: no animation.
 * @attr {string} motion-state - Motion override of the fill and dot fade (setting).
 * @attr {string} motion-press - Motion override of the pressed shade (setting).
 *
 * @cssprop [--glass-color-accent] - Fill colour while checked.
 */
export class GlassRadio extends GlassToggleInputBase {
  static tagName = 'glass-radio';

  static override styles = [focusRingStyles, toggleLayoutStyles, radioStyles];

  /** `state` fades the fill and the dot, `press` fades the pressed shade. Both channels are fades. */
  static motion: MotionMap = {
    press: { token: 'spring.snappy', interruptible: true },
    state: { token: 'fade' },
  };

  readonly #motion = new MotionController(this);

  /** The end the fill is heading for or resting at (0 off, 1 on). `undefined` until the first render. */
  #target: 0 | 1 | undefined;

  /** The radios of the group the last time it was computed, so a radio that left it can be brought up to date. */
  #known: GlassRadio[] = [];

  /** The `glass-radio-group` this radio was connected in, so it can hand back what that group passed when it leaves. */
  #lastGroup: GlassRadioGroup | null = null;

  /** The disabled state the group last saw. */
  #wasDisabled = false;

  /** True while this radio manages the `tabindex` of its input (a named group outside a `glass-radio-group`). */
  #tabManaged = false;

  constructor() {
    super();
    this.addEventListener('keydown', this.#onKeyDown);
  }

  /** @internal The wrapped input. The radio group uses it as the focusable item of its roving focus. */
  get inputElement(): HTMLInputElement | null {
    return this.nativeControl;
  }

  /** The element that carries the motion channels. */
  get #base(): HTMLElement | null {
    return this.hasUpdated ? (this.renderRoot.querySelector('.base') as HTMLElement | null) : null;
  }

  /** The `glass-radio-group` this radio sits in, or `null`. */
  get #group(): GlassRadioGroup | null {
    return this.closest<GlassRadioGroup>(GROUP_TAG);
  }

  protected override render(): TemplateResult {
    return html`<span class="base" part="base">
        <span class="box" part="box"><span class="dot" part="dot"></span></span>
        ${this.renderInput({ type: 'radio' })}
      </span>
      ${this.renderLabel()}`;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // The group it sits in (now) gives it its name, disabled and required; the old one took its own back when it left.
    this.#lastGroup = this.#group;
    this.#lastGroup?.adopt?.();
    // A radio that comes in checked takes the check from the others of its group (native: the last one wins).
    if (this.checked) for (const peer of this.#peers()) if (peer !== this) peer.uncheckQuietly();
    this.#syncGroup();
  }

  override disconnectedCallback(): void {
    const left = this.#known.filter((radio) => radio !== this);
    super.disconnectedCallback();
    this.#lastGroup?.release?.(this);
    this.#lastGroup = null;
    this.#known = [];
    this.#manageTab(false, false);
    for (const radio of left) if (radio.isConnected) GlassRadio.#sync(radio.#peers());
  }

  protected override firstUpdated(changed: PropertyValues): void {
    super.firstUpdated(changed);
    // A native radio with no `name` is in no group and is never "missing", so `required` would do nothing. The inner input gets a
    // fixed name: its group is only itself (it is alone in its shadow root), and the group of the host is ours (see `#peers`).
    const control = this.nativeControl;
    if (control) control.name = 'radio';
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // First render: the fill goes to its end without animation, before the first paint, and the group is brought up to date.
    if (this.#target === undefined) {
      this.#moveTo(this.checked ? 1 : 0, false);
      this.#syncGroup();
    }
    // The input follows `disabled` (own, group or fieldset) in this update: the Tab stop and the roving items follow it.
    if (this.formDisabled !== this.#wasDisabled) {
      this.#wasDisabled = this.formDisabled;
      this.#syncGroup();
    } else if (changed.has('required') && this.#target !== undefined) {
      // The render just bound the radio's own `required` onto the input again: the group puts its answer back.
      this.#syncGroup();
    }
  }

  /**
   * A change of `name`, `required`, `checked` or `disabled` changes what the group looks like: which radio is the Tab stop and
   * whether the group is still missing a value. The base sets the input's `required` from the radio's own value just before this runs,
   * so the group puts its answer back.
   */
  override requestUpdate(name?: PropertyKey, oldValue?: unknown, options?: PropertyDeclaration): void {
    super.requestUpdate(name, oldValue, options);
    if (this.hasUpdated && (name === 'name' || name === 'required' || name === 'checked' || name === 'disabled')) this.#syncGroup();
  }

  protected override checkedChanged(checked: boolean): void {
    // Checking a radio unchecks the others of its group, by script or by the user (same as native radios).
    if (checked) for (const peer of this.#peers()) if (peer !== this) peer.uncheckQuietly();
    this.#moveTo(checked ? 1 : 0, true);
    // A later choice, by the user or by script, ends a `value` the group was still waiting to apply.
    if (this.#target !== undefined) this.#group?.selectionChanged?.();
  }

  protected override pressChanged(pressed: boolean): void {
    const base = this.#base;
    if (base) void this.#motion.run('press', { [PRESS]: pressed ? 1 : 0 }, { target: base });
  }

  /** Fades the fill and the dot to an end. The first render and a missing base jump. */
  #moveTo(end: 0 | 1, animate: boolean): void {
    const base = this.#base;
    if (!base) return;
    if (end === this.#target) return;
    const first = this.#target === undefined;
    this.#target = end;
    if (animate && !first) void this.#motion.run('state', { [FILL]: end }, { target: base });
    else this.#motion.track({ [FILL]: end, [PRESS]: 0 }, { target: base });
  }

  /**
   * The radios of this radio's group, in document order, this one included: the radios of the same `glass-radio-group`, else
   * the radios with the same non-empty `name` and the same form owner in the same tree. A radio with no group and no name is its own group.
   */
  #peers(): GlassRadio[] {
    if (!this.isConnected) return [this];
    const group = this.#group;
    const scope = (group ?? this.getRootNode()) as ParentNode;
    const all = [...scope.querySelectorAll(GlassRadio.tagName)].filter((radio): radio is GlassRadio => radio instanceof GlassRadio);
    if (group) return all.filter((radio) => radio.#group === group);
    if (!this.name) return [this];
    const form = this.form;
    return all.filter((radio) => radio.#group === null && radio.name === this.name && radio.form === form);
  }

  /** Brings the validity and the Tab stop of this radio's group up to date, and tells the radio group. */
  #syncGroup(): void {
    const now = this.#peers();
    // A radio that was in the group and is not any more (its name changed) is its own group, or part of another one, now.
    for (const stale of this.#known) if (stale !== this && !now.includes(stale) && stale.isConnected) GlassRadio.#sync(stale.#peers());
    // Every member knows the group, so whichever leaves can hand it back (a radio upgraded later does not know the earlier ones).
    for (const radio of now) radio.#known = now;
    GlassRadio.#sync(now);
    this.#group?.radioChanged?.();
  }

  /** `required` on any radio makes every radio of the group invalid while none is checked (native). Outside a group element the Tab stop is the checked radio, else the first. */
  static #sync(list: GlassRadio[]): void {
    const missing = list.some((radio) => radio.required) && !list.some((radio) => radio.checked);
    const managed = list.length > 1 && list[0]!.#group === null;
    const stop = managed ? (list.find((radio) => radio.checked && !radio.formDisabled) ?? list.find((radio) => !radio.formDisabled)) : undefined;
    for (const radio of list) {
      const control = radio.nativeControl;
      if (control && control.required !== missing) {
        control.required = missing;
        radio.syncFormState();
      }
      radio.#manageTab(managed, radio === stop);
    }
  }

  /** Sets the `tabindex` of the input for a named group outside a `glass-radio-group`; gives it back when the radio leaves such a group. */
  #manageTab(managed: boolean, stop: boolean): void {
    const control = this.nativeControl;
    if (!control) return;
    if (managed) {
      this.#tabManaged = true;
      control.tabIndex = stop ? 0 : -1;
    } else if (this.#tabManaged) {
      this.#tabManaged = false;
      control.removeAttribute('tabindex');
    }
  }

  /** Same-name radios outside a `glass-radio-group`: the arrow keys move and select, and wrap (native). */
  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || isComposing(event)) return;
    if (this.#group) return;
    const action = navigationAction(event, 'both', resolveDirection(this));
    if (action !== 'previous' && action !== 'next') return;
    const peers = this.#peers().filter((radio) => !radio.formDisabled);
    if (peers.length < 2) return;
    event.preventDefault();
    const index = peers.indexOf(this);
    const target = peers[(index + (action === 'next' ? 1 : -1) + peers.length) % peers.length]!;
    const control = target.nativeControl;
    // Focus first, then the click that checks it: native input and change events fire from the click.
    control?.focus();
    control?.click();
  };
}
