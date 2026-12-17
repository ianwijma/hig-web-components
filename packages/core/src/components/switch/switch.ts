import { html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { ref } from 'lit/directives/ref.js';
import { GlassToggleInputBase } from '../../bases/toggle-input-base';
import { GROUP_OPT_OUT } from '../../glass/group-link';
import { DragTracker, type DragState } from '../../gestures/drag-tracker';
import { DEFAULT_COMMIT_VELOCITY } from '../../gestures/thresholds';
import { focusRingStyles } from '../../interaction/focus-ring';
import { resolveDirection } from '../../locale/resolve';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { GlassSurface } from '../surface/surface';
import { switchStyles } from './switch.styles';

/** Where the thumb is between off (0) and on (1), along the inline axis. A motion channel on `.base`. */
const PROGRESS = '--glass-switch-progress';

/** How far the thumb has grown from its rest size to its pressed size (0 to 1). A motion channel on `.base`. */
const GROW = '--glass-switch-grow';

/**
 * An on/off switch that works in a plain `<form>`, like a native checkbox (G24b).
 *
 * It wraps `<input type="checkbox" switch role="switch">`: the `switch` attribute gives the native switch semantics where
 * a browser has them, and `role="switch"` gives them in Chromium and Firefox, which treat it as a checkbox (decision Q19).
 * The state, the form value (`value`, default `"on"`, left out while off), reset, restore, `required` and the label
 * wiring come from {@link GlassToggleInputBase}. The switch has no label of its own (G24b-m): use a `<label for>`, a wrapping
 * `<label>` or `aria-label`.
 *
 * The user can tap it, press Space, or drag the thumb along the inline axis (flipped in right-to-left text). The thumb follows the
 * finger, lets go with a spring and commits by the midpoint or by a fling; the commit fires the native `input` and `change`.
 * A drag swallows the click that follows it. The `gestures` setting turns the drag off, a tap and Space still work.
 * Under Reduce Motion the thumb jumps; a drag still follows the finger.
 *
 * The thumb is solid white at rest. While it is pressed or dragged it grows into a glass lens (G24b-l): the embedded
 * `glass-surface` follows the `renderer` and `glass-level` of the switch; with `webgl` the lens is given the track as its `under`, so the track colour shows through. Define `GlassSurface` too: `define(GlassSwitch, GlassSurface)`.
 * On is the accent colour (G24b-k). The I and O marks show only under Increase Contrast (G24b-n).
 *
 * @example
 * // <label>Wi-Fi <glass-switch name="wifi" checked></glass-switch></label>
 *
 * @tagname glass-switch
 *
 * @csspart base - The box that holds the track, the thumb and the input.
 * @csspart track - The track behind the thumb.
 * @csspart thumb - The thumb. It grows while pressed or dragged.
 * @csspart surface - The glass lens inside the thumb. It exists only while the thumb is pressed or dragged.
 * @csspart control - The wrapped native input. It is transparent and covers the whole switch.
 * @cssstate dragging - The thumb is being dragged.
 * @cssstate disabled - The switch is disabled, by its own attribute or by a disabled `<fieldset>`.
 * @cssstate platform-ios - The resolved platform is iOS. The track is 44x20 / 64x28 / 80x36.
 * @cssstate platform-macos - The resolved platform is macOS. The track is 44x20 / 54x24 / 64x28.
 * @cssstate control-size-small - The resolved control size is small.
 * @cssstate control-size-medium - The resolved control size is medium.
 * @cssstate control-size-large - The resolved control size is large.
 *
 * @attr {string} name - Name of the switch in the form data.
 * @attr {boolean} disabled - Disables the switch and leaves it out of the form data.
 * @attr {string} value - Value sent with the form while the switch is on. Default `on`.
 * @attr {'auto' | 'full' | 'reduced' | 'none'} motion - Motion level (setting). `reduced` and `none`: the thumb jumps.
 * @attr {string} motion-state - Motion override of the toggle animation (setting).
 * @attr {string} motion-drag - Motion override of the drag release (setting).
 * @attr {string} motion-press - Motion override of the thumb growing while pressed (setting).
 * @attr {boolean} gestures - `off` turns the drag off (setting). Tap and Space still work.
 * @attr {'css' | 'svg' | 'webgl' | 'auto'} renderer - Glass method of the lens (setting).
 *
 * @cssprop [--glass-color-accent] - Track colour while on.
 */
export class GlassSwitch extends GlassToggleInputBase {
  static tagName = 'glass-switch';

  /** @internal The elements the template uses. `define(GlassSwitch)` registers them first (G26-e). */
  static dependencies = [GlassSurface];

  static override styles = [focusRingStyles, switchStyles];

  /** `press` grows the thumb, `state` moves it after a tap or key, `drag` is the release of a drag. Both channels are movement: Reduce Motion makes them jump. */
  static motion: MotionMap = {
    press: { token: 'spring.snappy', interruptible: true, movement: [GROW] },
    state: { token: 'spring.snappy', interruptible: true, movement: [PROGRESS] },
    drag: { token: 'spring.bouncy', movement: [PROGRESS] },
  };

  readonly #motion = new MotionController(this);

  /** Private: a public `gestures` member would shadow the setting of that name. */
  readonly #drag = new DragTracker(this, {
    target: () => this.nativeControl,
    axis: 'x',
    // A disabled switch (own or fieldset) is not dragged.
    shouldStart: () => !this.formDisabled,
    onStart: (state) => this.#onDragStart(state),
    onMove: (state) => this.#onDragMove(state),
    onEnd: (state) => this.#onDragEnd(state),
    onCancel: () => this.#onDragCancel(),
  });

  /** The end the thumb is heading for or resting at (0 off, 1 on). `undefined` until the first render. */
  #target: 0 | 1 | undefined;
  /** True from the first render to the end of that task: a `checked` change in it jumps instead of animating. */
  #fresh = false;
  #dragging = false;
  #dragStart = 0;
  #travel = 1;
  /** True while the thumb is grown (pressed or dragged), so the grow animation runs only when that changes. */
  #grown = false;
  /** True while the glass lens is rendered: from the start of the grow until the thumb is back at rest size. */
  #lens = false;

  /** The element that carries the two motion channels: `.base`, so the track, the thumb and the marks all read them. */
  get #thumb(): HTMLElement | null {
    return this.hasUpdated ? (this.renderRoot.querySelector('.base') as HTMLElement | null) : null;
  }

  /** The track behind the lens. The WebGL renderer cannot see it, so the lens is told about it (`GlassSurface.under`). */
  get #track(): Element | null {
    return this.hasUpdated ? this.renderRoot.querySelector('.track') : null;
  }

  /** Opts the thumb lens out of any glass-effect-group: a lens over its own track is never a group shape (S01). */
  readonly #optOutLens = (surface: Element | undefined): void => {
    if (surface) (surface as GlassSurface)[GROUP_OPT_OUT] = true;
  };

  protected override render(): TemplateResult {
    return html`<span class="base" part="base">
      <span class="track" part="track"><span class="mark mark-on"></span><span class="mark mark-off"></span></span>
      <span class="thumb" part="thumb"
        ><span class="fill"></span
        >${this.#lens
          ? html`<glass-surface class="lens" part="surface" radius="capsule" .under=${this.#track} ${ref(this.#optOutLens)}></glass-surface>`
          : nothing}</span
      >
      <span class="ruler"></span>
      ${this.renderInput({ switch: true, role: 'switch' })}
    </span>`;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // First render: the thumb goes to its end without animation. It is set before the first paint.
    if (this.#target === undefined) {
      this.#moveTo(this.checked ? 1 : 0, false);
      // `append(); el.checked = true` in the same task is part of the initial state too (a connected element renders at once).
      this.#fresh = true;
      queueMicrotask(() => (this.#fresh = false));
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    // The tracker and the press controller end without a callback that reaches us in time.
    this.#dragging = false;
    this.setCustomState('dragging', false);
    this.#grown = false;
    this.#lens = false;
    const thumb = this.#thumb;
    if (thumb) {
      this.#motion.track({ [GROW]: 0 }, { target: thumb });
      // A drag cut off half way must not leave the thumb there: back to the end `checked` stands for.
      const end: 0 | 1 = this.checked ? 1 : 0;
      this.#target = end;
      this.#motion.track({ [PROGRESS]: end }, { target: thumb });
    }
  }

  override formDisabledCallback(disabled: boolean): void {
    super.formDisabledCallback(disabled);
    if (disabled) this.#drag.cancel();
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    // The own `disabled` attribute: a drag in progress ends and the thumb goes back.
    if (this.formDisabled) this.#drag.cancel();
  }

  protected override checkedChanged(checked: boolean): void {
    this.#moveTo(checked ? 1 : 0, true);
  }

  protected override pressChanged(): void {
    this.#syncGrow();
  }

  /** Moves the thumb to an end. A tap, a key or a property: the `state` animation (the controller jumps under Reduce Motion); the first render: a jump. */
  #moveTo(end: 0 | 1, animate: boolean): void {
    const thumb = this.#thumb;
    // No thumb yet (`checked` set before the first render): `updated()` places it from `checked`, without animation.
    if (!thumb) return;
    if (end === this.#target) return;
    this.#target = end;
    // Still in the task of the first render: that is the initial state, not a change the user should see move.
    if (animate && !this.#fresh) void this.#motion.run('state', { [PROGRESS]: end }, { target: thumb });
    else this.#motion.track({ [PROGRESS]: end }, { target: thumb });
  }

  /** Grows the thumb while it is pressed or dragged, and shrinks it back. The glass lens lives as long as the thumb is grown. */
  #syncGrow(): void {
    const grown = this.pressed || this.#dragging;
    if (grown === this.#grown) return;
    this.#grown = grown;
    if (grown) {
      this.#lens = true;
      this.requestUpdate();
    }
    const thumb = this.#thumb;
    if (!thumb) return;
    const run = this.#motion.run('press', { [GROW]: grown ? 1 : 0 }, { target: thumb });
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

  /** `1` in left-to-right text, `-1` in right-to-left: the thumb moves toward inline-end. */
  get #sign(): 1 | -1 {
    return resolveDirection(this) === 'rtl' ? -1 : 1;
  }

  #progress(): number {
    const thumb = this.#thumb;
    return (thumb && this.#motion.current(PROGRESS, thumb)) ?? this.#target ?? 0;
  }

  #onDragStart(_state: DragState): void {
    const ruler = this.renderRoot.querySelector('.ruler');
    // The length the thumb travels, from the layout (tokens per platform and size).
    this.#travel = Math.max(1, ruler?.getBoundingClientRect().width ?? 1);
    this.#dragStart = this.#progress();
    this.#dragging = true;
    this.setCustomState('dragging', true);
    this.#syncGrow();
  }

  #onDragMove(state: DragState): void {
    const thumb = this.#thumb;
    if (!thumb) return;
    const progress = this.#dragStart + (state.dx * this.#sign) / this.#travel;
    // 1:1 with the finger, also under Reduce Motion.
    this.#motion.track({ [PROGRESS]: Math.min(1, Math.max(0, progress)) }, { target: thumb });
  }

  #onDragEnd(state: DragState): void {
    // Disabled in the same task as the release: no commit.
    if (this.formDisabled) return this.#onDragCancel();
    const thumb = this.#thumb;
    const velocity = state.vx * this.#sign;
    // A fling past the commit velocity decides the end; a slower release goes to the nearest end.
    const end: 0 | 1 = Math.abs(velocity) >= DEFAULT_COMMIT_VELOCITY ? (velocity > 0 ? 1 : 0) : this.#progress() >= 0.5 ? 1 : 0;
    this.#dragging = false;
    this.setCustomState('dragging', false);
    this.#target = end;
    if (thumb) void this.#motion.release({ [PROGRESS]: end }, { [PROGRESS]: velocity / this.#travel }, { target: thumb });
    this.#syncGrow();
    // The commit fires `input` and `change` itself. It is no click, so the click the tracker swallows does not matter.
    this.setChecked(end === 1);
    // No commit happened, or the app put `checked` back in a listener: the thumb goes where `checked` is.
    const now: 0 | 1 = this.checked ? 1 : 0;
    if (thumb && now !== end) {
      this.#target = now;
      void this.#motion.release({ [PROGRESS]: now }, undefined, { target: thumb });
    }
  }

  #onDragCancel(): void {
    this.#dragging = false;
    this.setCustomState('dragging', false);
    const end: 0 | 1 = this.checked ? 1 : 0;
    this.#target = end;
    const thumb = this.#thumb;
    if (thumb) void this.#motion.release({ [PROGRESS]: end }, undefined, { target: thumb });
    this.#syncGrow();
  }
}
