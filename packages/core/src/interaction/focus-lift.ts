/**
 * Focus lift and parallax tilt for TV tiles (G28).
 *
 * The focused tile rises towards the viewer. While the pointer moves over it, the tile tilts a little. The
 * controller writes only a data attribute and CSS custom properties on the tile, never a style such as
 * `transform`: the component CSS reads them. On the focused tile it sets
 *
 * - `data-glass-lifted`: present while the tile is lifted (and while it settles back),
 * - `--glass-lift`: progress from 0 to 1, for shadow and highlight opacity,
 * - `--glass-lift-scale`: the scale, 1 up to `scale`,
 * - `--glass-tilt-x` and `--glass-tilt-y`: the tilt as plain numbers of degrees (use `calc(var(--glass-tilt-x) * 1deg)`).
 *
 * The host lists the motion keys `state` (lift) and `drag` (tilt) in its `static motion` map; the
 * {@link MotionController} that runs them reads the `motion` setting and `prefers-reduced-motion`. The mode is
 * read at each focus change, so a live setting change applies at once. Reduce Motion (D: Q12): the scale stays 1,
 * the tile never tilts, and the lift becomes a fade of `--glass-lift` with no bounce. With motion `none` every
 * value jumps to its end.
 *
 * Nothing here runs at load (D: Q24): listeners are added when the host connects.
 */
import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { REDUCED_MOTION_QUERY } from '../a11y/preferences';
import { onConfigChange } from '../config/store';
import { MotionController } from '../motion/motion-controller';

/** The lift scale used when the options give none. */
export const FOCUS_LIFT_SCALE = 1.1;

/** The largest tilt in degrees used when the options give none. */
export const FOCUS_LIFT_MAX_TILT = 8;

/** Options of {@link FocusLiftController}. */
export interface FocusLiftControllerOptions {
  /** The current items. Called fresh each time. */
  items: () => HTMLElement[];
  /** The scale of a lifted tile. 1.1 by default. */
  scale?: number;
  /** The largest tilt in degrees, reached at the edge of the tile. 8 by default. */
  maxTilt?: number;
}

const LIFT = '--glass-lift';
const SCALE = '--glass-lift-scale';
const TILT_X = '--glass-tilt-x';
const TILT_Y = '--glass-tilt-y';

let restRegistered = false;

/**
 * Registers the scale with a rest value of 1. The motion runner registers every property it animates with the
 * initial value 0, and a registered property ignores the `var()` fallback, so without this every tile that was
 * never focused would sit at scale 0 as soon as one tile has been lifted. The first registration of a name wins,
 * so a page that registered it already keeps its own.
 */
function registerRestValues(): void {
  if (restRegistered || typeof CSS === 'undefined' || !CSS.registerProperty) return;
  restRegistered = true;
  try {
    CSS.registerProperty({ name: SCALE, syntax: '<number>', inherits: true, initialValue: '1' });
  } catch {
    // Already registered by the page.
  }
}

/**
 * Lift and tilt for the focused tile of a group.
 * Create it in the component constructor: `readonly lift = new FocusLiftController(this, { items })`, and give the
 * host `static motion = { state: { token: ... }, drag: { token: ... } }`.
 */
export class FocusLiftController implements ReactiveController {
  readonly #host: ReactiveControllerHost & HTMLElement;
  readonly #options: FocusLiftControllerOptions;
  readonly #motion: MotionController;
  #lifted: HTMLElement | null = null;
  #lastLeave: Event | null = null;
  #query: MediaQueryList | undefined;
  #unsubscribe: (() => void) | undefined;

  constructor(host: ReactiveControllerHost & HTMLElement, options: FocusLiftControllerOptions) {
    this.#host = host;
    this.#options = options;
    this.#motion = new MotionController(host);
    host.addController(this);
  }

  /** The tile that is lifted now, or null. */
  get lifted(): HTMLElement | null {
    return this.#lifted;
  }

  /** Lit lifecycle: starts listening on the host. */
  hostConnected(): void {
    registerRestValues();
    const host = this.#host;
    // Focus that moves between two tiles inside one shadow root does not leave the root (the event is not
    // sent past it when both ends retarget to the host), so the shadow root listens too. Both handlers are idempotent.
    for (const root of [host, host.shadowRoot]) {
      root?.addEventListener('focusin', this.#onFocusIn as EventListener);
      root?.addEventListener('focusout', this.#onFocusOut as EventListener);
    }
    host.addEventListener('pointermove', this.#onPointerMove);
    // pointerleave does not bubble, but a capturing listener on the host still sees it for every tile.
    // The shadow root listens too: a pointer that moves from a tile to the host itself is not sent past the root.
    host.shadowRoot?.addEventListener('pointerleave', this.#onPointerLeave as EventListener, true);
    host.addEventListener('pointerleave', this.#onPointerLeave, true);
    // Reduce Motion may turn on while a tile is tilted (the OS setting or the `motion` setting): the tilt goes at once.
    this.#query = globalThis.matchMedia?.(REDUCED_MOTION_QUERY);
    this.#query?.addEventListener('change', this.#onModeChange);
    this.#unsubscribe = onConfigChange(this.#onModeChange);
  }

  /** Lit lifecycle: the `motion` property or attribute of the host may have changed. */
  hostUpdated(): void {
    this.#onModeChange();
  }

  /** Lit lifecycle: removes every listener and ends the lift. */
  hostDisconnected(): void {
    const host = this.#host;
    this.#query?.removeEventListener('change', this.#onModeChange);
    this.#query = undefined;
    this.#unsubscribe?.();
    this.#unsubscribe = undefined;
    for (const root of [host, host.shadowRoot]) {
      root?.removeEventListener('focusin', this.#onFocusIn as EventListener);
      root?.removeEventListener('focusout', this.#onFocusOut as EventListener);
    }
    host.removeEventListener('pointermove', this.#onPointerMove);
    host.shadowRoot?.removeEventListener('pointerleave', this.#onPointerLeave as EventListener, true);
    host.removeEventListener('pointerleave', this.#onPointerLeave, true);
    this.#lifted = null;
    // The motion controller has already stopped every run (it is the first controller of the host). Every tile
    // that is marked, also one that was still settling, goes back to rest, runner state included, so a
    // reconnected tile is not still lifted.
    for (const item of this.#options.items()) {
      if (!item.hasAttribute('data-glass-lifted')) continue;
      item.removeAttribute('data-glass-lifted');
      this.#motion.track({ [LIFT]: 0, [SCALE]: 1, [TILT_X]: 0, [TILT_Y]: 0 }, { target: item });
    }
  }

  /** The item an event came from, found through the composed path. */
  #itemFromEvent(event: Event): HTMLElement | null {
    const items = this.#options.items();
    for (const target of event.composedPath()) {
      if (target === this.#host) break;
      if (target instanceof HTMLElement && items.includes(target)) return target;
    }
    return null;
  }

  /** The tile starts at rest values, so the first run does not start from an unset property. */
  #prepare(item: HTMLElement): void {
    for (const [name, value] of [[LIFT, '0'], [SCALE, '1'], [TILT_X, '0'], [TILT_Y, '0']] as const) {
      if (!item.style.getPropertyValue(name)) item.style.setProperty(name, value);
    }
  }

  #raise(item: HTMLElement): void {
    this.#prepare(item);
    item.setAttribute('data-glass-lifted', '');
    const mode = this.#motion.modeFor('state');
    const scale = this.#options.scale ?? FOCUS_LIFT_SCALE;
    if (mode === 'reduced') {
      // Q12: no movement. Only the progress runs, as a fade.
      // `track` writes the value and tells the runner, so a later full-motion lift starts from 1, not from a stale 1.1.
      this.#motion.track({ [SCALE]: 1 }, { target: item });
      void this.#motion.run('state', { [LIFT]: 1 }, { target: item });
    } else {
      void this.#motion.run('state', { [LIFT]: 1, [SCALE]: scale }, { target: item });
    }
  }

  #lower(item: HTMLElement): void {
    this.#prepare(item);
    const mode = this.#motion.modeFor('state');
    const values = mode === 'reduced' ? { [LIFT]: 0 } : { [LIFT]: 0, [SCALE]: 1 };
    if (mode === 'reduced') this.#motion.track({ [SCALE]: 1 }, { target: item });
    void this.#motion.run('state', values, { target: item }).then((done) => {
      // Take the mark away once the tile has settled, unless it was lifted again meanwhile.
      if (done && this.#lifted !== item) item.removeAttribute('data-glass-lifted');
    });
    void this.#motion.release({ [TILT_X]: 0, [TILT_Y]: 0 }, undefined, { target: item });
  }

  readonly #onFocusIn = (event: FocusEvent): void => {
    const item = this.#itemFromEvent(event);
    if (!item || item === this.#lifted) return;
    const previous = this.#lifted;
    this.#lifted = item;
    if (previous) this.#lower(previous);
    this.#raise(item);
  };

  readonly #onFocusOut = (event: FocusEvent): void => {
    const item = this.#itemFromEvent(event);
    if (!item || item !== this.#lifted) return;
    // Focus that stays inside the tile (a nested button) keeps it lifted.
    if (event.relatedTarget instanceof Node && item.contains(event.relatedTarget)) return;
    this.#lifted = null;
    this.#lower(item);
  };

  /** Reduce Motion (D: Q12): a tilted tile goes back to flat as soon as the mode becomes reduced, not on the next pointer move. */
  readonly #onModeChange = (): void => {
    const item = this.#lifted;
    if (!item || (this.#motion.modeFor('drag') !== 'reduced' && this.#motion.modeFor('state') !== 'reduced')) return;
    if (this.#motion.current(TILT_X, item) === 0 && this.#motion.current(TILT_Y, item) === 0) return;
    void this.#motion.release({ [TILT_X]: 0, [TILT_Y]: 0 }, undefined, { target: item });
  };

  readonly #onPointerMove =(event: PointerEvent): void => {
    const item = this.#itemFromEvent(event);
    if (!item || item !== this.#lifted) return;
    // Q12: under Reduce Motion a tile never tilts.
    if (this.#motion.modeFor('drag') === 'reduced' || this.#motion.modeFor('state') === 'reduced') return;
    const rect = item.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const max = this.#options.maxTilt ?? FOCUS_LIFT_MAX_TILT;
    const across = Math.max(-1, Math.min(1, (event.clientX - (rect.left + rect.width / 2)) / (rect.width / 2)));
    const down = Math.max(-1, Math.min(1, (event.clientY - (rect.top + rect.height / 2)) / (rect.height / 2)));
    // The pointer right of the centre turns the right edge away (positive rotateY); below the centre turns the bottom away (negative rotateX).
    this.#motion.track({ [TILT_X]: -down * max, [TILT_Y]: across * max }, { target: item });
  };

  readonly #onPointerLeave = (event: PointerEvent): void => {
    const item = this.#lifted;
    if (!item || event.target !== item || event === this.#lastLeave) return;
    this.#lastLeave = event;
    void this.#motion.release({ [TILT_X]: 0, [TILT_Y]: 0 }, undefined, { target: item });
  };
}
