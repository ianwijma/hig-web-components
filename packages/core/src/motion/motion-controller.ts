/**
 * Motion controller: runs the animations a component declares in its motion map (registry A3).
 *
 * A component creates one in its constructor and lists its animations as `static motion`:
 *
 * ```ts
 * class GlassThing extends GlassElement {
 *   static motion: MotionMap = { enter: { token: 'spring.snappy' }, drag: { token: 'spring.bouncy' } };
 *   readonly #motion = new MotionController(this); // `#`: a public `motion` field would shadow the `motion` setting
 * }
 * ```
 * Keep the controller private and call `this.#motion.run(...)`. React 19 and Vue 3 set a property when the element
 * has one, so a public field named like a setting (`motion`, `focusRing`, ...) would swallow the app's value.
 * The `member/setting-name` convention check (docs/conventions.md) reports it.
 *
 * Driver rule (docs/hig/02-motion.md 3.4): a gesture (`drag`) or an interruptible entry is a JS spring,
 * everything else is a CSS `linear()` easing played with the Web Animations API over the settle time.
 * Reduce Motion (D: Q12): movement (`x`, `y`, `scale`) jumps (on `exit` it stays put while the element fades),
 * other channels fade and never cross their target, a drag still follows the finger 1:1 and its release
 * spring has no overshoot. G3 settings `motion` and
 * `motion-<key>` are read live, on every run and when they change.
 *
 * Nothing here runs at load (D: Q24): listeners and frames start only when a host connects or `run` is called.
 */
import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { REDUCED_MOTION_QUERY } from '../a11y/preferences';
import { devWarn } from '../config/dev';
import { resolveSetting } from '../config/resolve';
import { onConfigChange } from '../config/store';
import type { MotionTokenName } from '../tokens/motion';
import { MOTION_TOKEN_DATA } from '../tokens/motion.generated';
import { MOTION_KEY_SETTINGS, type MotionEntry, type MotionKey, type MotionMap } from './motion-map';
import { Spring, springValue, withoutBounce, type SpringPhysical, type SpringState, type SpringToken } from './spring';

/**
 * An animated number. `x` and `y` are pixels, `scale` and `opacity` are plain numbers.
 * A name that starts with `--` is a custom property written as a unitless number.
 */
export type MotionChannelName = 'x' | 'y' | 'scale' | 'opacity' | `--${string}`;

/** A value for some channels. */
export type MotionValues = Partial<Record<MotionChannelName, number>>;

/** What the motion settings resolve to for one key. */
export type MotionMode = 'full' | 'reduced' | 'none';

/** Options of `run`, `track` and `release`. */
export interface MotionRunOptions {
  /** Element that is animated. The host by default. */
  target?: HTMLElement;
  /** Values to jump to before the run starts, for example the off-screen start of an `enter`. */
  from?: MotionValues;
  /** Start velocity per channel, in units per second. Used by the JS spring. */
  velocity?: MotionValues;
}

/** Movement channels. Reduce Motion makes them jump (D: Q12). */
function isMovement(name: MotionChannelName): boolean {
  return name === 'x' || name === 'y' || name === 'scale';
}

interface CssRun {
  readonly anim: Animation;
  readonly from: number;
  readonly to: number;
  readonly physical: SpringPhysical;
}

interface Channel {
  readonly target: HTMLElement;
  readonly name: MotionChannelName;
  key: MotionKey;
  /** The last value written. While a CSS run plays, this is already the end value. */
  value: number;
  spring?: Spring;
  css?: CssRun;
  /** Resolvers of the runs waiting on this channel: `true` when the run reached its end, `false` when it was cut short. */
  waiters: ((completed: boolean) => void)[];
}

interface CssBinding {
  readonly property: string;
  readonly syntax: string;
  readonly initial: string;
  /** `x`, `y` and `scale` do not inherit: a nested target must not move with its host. Custom channels do, so descendants can read them. */
  readonly inherits: boolean;
  format(value: number): string;
}

const PX = (value: number) => `${value}px`;
const PLAIN = (value: number) => String(value);

/** How a channel is stored in CSS. `x`, `y` and `scale` are registered custom properties read by `translate` and `scale`. */
function bindingOf(name: MotionChannelName): CssBinding {
  switch (name) {
    case 'x':
      return { property: '--glass-motion-x', syntax: '<length>', initial: '0px', inherits: false, format: PX };
    case 'y':
      return { property: '--glass-motion-y', syntax: '<length>', initial: '0px', inherits: false, format: PX };
    case 'scale':
      return { property: '--glass-motion-scale', syntax: '<number>', initial: '1', inherits: false, format: PLAIN };
    case 'opacity':
      return { property: 'opacity', syntax: '', initial: '', inherits: false, format: PLAIN };
    default:
      return { property: name, syntax: '<number>', initial: '0', inherits: true, format: PLAIN };
  }
}

let registered: Set<string> | undefined;

/** Registers a custom property so the browser can interpolate it. Once per name, on first use. */
function register(binding: CssBinding): void {
  if (!binding.syntax || registered?.has(binding.property)) return;
  (registered ??= new Set()).add(binding.property);
  try {
    CSS.registerProperty({ name: binding.property, syntax: binding.syntax, inherits: binding.inherits, initialValue: binding.initial });
  } catch {
    // Already registered by the page. Its syntax stays.
  }
}

function initialValue(target: HTMLElement, name: MotionChannelName): number {
  if (name === 'x' || name === 'y') return 0;
  if (name === 'scale') return 1;
  const style = getComputedStyle(target);
  const read = parseFloat(name === 'opacity' ? style.opacity : style.getPropertyValue(name));
  if (Number.isFinite(read)) return read;
  return name === 'opacity' ? 1 : 0;
}

/** The motion controller. See the file comment. */
export class MotionController implements ReactiveController {
  /** The element this controller animates by default. */
  readonly host: ReactiveControllerHost & HTMLElement;
  readonly #channels = new WeakMap<HTMLElement, Map<string, Channel>>();
  readonly #active = new Set<Channel>();
  #query: MediaQueryList | undefined;
  #unsubscribe: (() => void) | undefined;
  #frame: number | undefined;
  #last: number | undefined;
  #warned = false;

  constructor(host: ReactiveControllerHost & HTMLElement) {
    this.host = host;
    host.addController(this);
  }

  /** Lit lifecycle: starts listening to the Reduce Motion query and to config changes. */
  hostConnected(): void {
    this.#query = globalThis.matchMedia?.(REDUCED_MOTION_QUERY);
    this.#query?.addEventListener('change', this.#onChange);
    this.#unsubscribe = onConfigChange(this.#onChange);
  }

  /** Lit lifecycle: stops all motion and removes every listener. */
  hostDisconnected(): void {
    if (this.#frame !== undefined) cancelAnimationFrame(this.#frame);
    this.#frame = undefined;
    this.#last = undefined;
    this.#query?.removeEventListener('change', this.#onChange);
    this.#query = undefined;
    this.#unsubscribe?.();
    this.#unsubscribe = undefined;
    this.stop();
  }

  /** Lit lifecycle: re-reads the motion settings, because a `motion-*` attribute may have changed. */
  hostUpdate(): void {
    // A `motion-*` attribute on the host may have changed.
    this.#reevaluate();
  }

  /** The level that applies to a key: its setting, then `motion`, then (for `auto`) the media query. */
  modeFor(key: MotionKey): MotionMode {
    if (resolveSetting(this.host, MOTION_KEY_SETTINGS[key]) === 'none') return 'none';
    const motion = resolveSetting(this.host, 'motion');
    if (motion === 'none') return 'none';
    if (motion === 'reduced') return 'reduced';
    if (motion === 'full') return 'full';
    const query = this.#query ?? globalThis.matchMedia?.(REDUCED_MOTION_QUERY);
    return query?.matches ? 'reduced' : 'full';
  }

  /** The token a key uses before Reduce Motion: the `motion-<key>` preset if set, else the map's token. */
  tokenFor(key: MotionKey): MotionTokenName {
    const override = resolveSetting(this.host, MOTION_KEY_SETTINGS[key]);
    if (override === 'smooth' || override === 'snappy' || override === 'bouncy') return `spring.${override}`;
    return this.#entry(key).token;
  }

  /**
   * Moves channels to new values with the key's animation. A running channel is interrupted without a jump:
   * the JS spring keeps value and velocity, the CSS path restarts from the current value (no velocity).
   *
   * Returns a promise that resolves, and never rejects, when the run is over: with `true` when every channel
   * ran to its end, with `false` when the run was interrupted (a newer run took over a channel, `stop()` was
   * called, the animation was cancelled from outside, or the host disconnected). Check it before work that
   * only belongs after a finished run: `if (await run('exit')) el.remove()`.
   * A non-finite target value is ignored with a dev warning.
   */
  run(key: MotionKey, to: MotionValues, options: MotionRunOptions = {}): Promise<boolean> {
    const target = options.target ?? this.host;
    const entry = this.#entry(key);
    const mode = this.modeFor(key);
    const useSpring = key === 'drag' || entry.interruptible === true;
    const token = this.tokenFor(key);
    const values: MotionValues = { ...to };
    const from: MotionValues = { ...options.from };
    if (mode === 'reduced' && (key === 'enter' || key === 'exit') && values.opacity === undefined) {
      // Appear and disappear become a fade (D: Q12). An enter that interrupts a running fade continues from where it is.
      const running = this.#channels.get(target)?.get('opacity');
      if (key === 'enter' && !(running && this.#active.has(running))) from.opacity ??= 0;
      values.opacity = key === 'enter' ? 1 : 0;
    }
    const waits: Promise<boolean>[] = [];
    for (const name of Object.keys(values) as MotionChannelName[]) {
      const end = values[name]!;
      if (!Number.isFinite(end)) {
        devWarn(`<${this.host.localName}> ignores the non-finite target ${end} for "${name}".`);
        continue;
      }
      const given = options.velocity?.[name];
      const velocity = given !== undefined && Number.isFinite(given) ? given : undefined;
      const channel = this.#channel(target, name, key);
      const start = from[name];
      if (start !== undefined && Number.isFinite(start)) this.#jump(channel, start);
      const instant = mode === 'none' || (mode === 'reduced' && key !== 'drag' && isMovement(name));
      if (instant) {
        // A reduced exit fades in place (D: Q12): its movement is not applied, so the element does not
        // jump away while it is still visible. It ends invisible at its last position.
        if (mode === 'reduced' && key === 'exit') continue;
        this.#jump(channel, end);
        continue;
      }
      // Reduced: a fade, or for a drag release the token without bounce.
      const id: MotionTokenName = mode === 'reduced' && key !== 'drag' ? 'fade' : token;
      const physical = MOTION_TOKEN_DATA[id]!.physical;
      const spring: SpringToken = mode === 'reduced' ? withoutBounce(physical) : physical;
      this.#start(channel, end, useSpring ? { spring } : { id }, velocity, mode === 'reduced');
      // A run that was already at its target finished inside #start; waiting for it would never end.
      if (this.#active.has(channel)) waits.push(new Promise<boolean>((resolve) => channel.waiters.push(resolve)));
    }
    return Promise.all(waits).then((results) => results.every(Boolean));
  }

  /** Drag: sets values at once (1:1 with the finger) and stops any animation on those channels. A non-finite value is ignored with a dev warning. */
  track(values: MotionValues, options: Pick<MotionRunOptions, 'target'> = {}): void {
    const target = options.target ?? this.host;
    for (const name of Object.keys(values) as MotionChannelName[]) {
      const value = values[name]!;
      if (!Number.isFinite(value)) {
        devWarn(`<${this.host.localName}> ignores the non-finite target ${value} for "${name}".`);
        continue;
      }
      this.#jump(this.#channel(target, name, 'drag'), value);
    }
  }

  /** Drag release: springs to `to` with the velocity the finger had (units per second, per channel). Resolves like `run`: `true` at rest, `false` when interrupted. */
  release(to: MotionValues, velocity?: MotionValues, options: Pick<MotionRunOptions, 'target'> = {}): Promise<boolean> {
    return this.run('drag', to, { ...options, velocity });
  }

  /** The value of a channel now. While a CSS run plays it is read from the solver at the elapsed time. */
  current(name: MotionChannelName, target: HTMLElement = this.host): number | undefined {
    const channel = this.#channels.get(target)?.get(name);
    if (!channel) return undefined;
    return this.#sample(channel);
  }

  /** The velocity of a channel now, in units per second. 0 unless a JS spring runs. */
  velocity(name: MotionChannelName, target: HTMLElement = this.host): number {
    return this.#channels.get(target)?.get(name)?.spring?.velocity ?? 0;
  }

  /** True while something runs: on one key, or on any. */
  isRunning(key?: MotionKey): boolean {
    for (const channel of this.#active) if (key === undefined || channel.key === key) return true;
    return false;
  }

  /** Jumps every running channel to its target. The promises of the stopped runs resolve with `false`. */
  stop(): void {
    for (const channel of [...this.#active]) this.#jump(channel, this.#targetOf(channel));
  }

  readonly #onChange = (): void => {
    this.#reevaluate();
  };

  /** A key that became `none` finishes at once. */
  #reevaluate(): void {
    for (const channel of [...this.#active]) {
      if (this.modeFor(channel.key) === 'none') this.#jump(channel, this.#targetOf(channel));
    }
  }

  #entry(key: MotionKey): MotionEntry {
    const entry = (this.host.constructor as { motion?: MotionMap }).motion?.[key];
    if (entry) return entry;
    if (!this.#warned) {
      this.#warned = true;
      devWarn(`<${this.host.localName}> runs "${key}" but its static motion map has no such key. spring.smooth is used.`);
    }
    return { token: 'spring.smooth' };
  }

  #channel(target: HTMLElement, name: MotionChannelName, key: MotionKey): Channel {
    let map = this.#channels.get(target);
    if (!map) this.#channels.set(target, (map = new Map()));
    let channel = map.get(name);
    if (!channel) {
      register(bindingOf(name));
      if (name === 'x' || name === 'y') {
        register(bindingOf('x'));
        register(bindingOf('y'));
        target.style.translate = 'var(--glass-motion-x) var(--glass-motion-y)';
      } else if (name === 'scale') {
        target.style.scale = 'var(--glass-motion-scale)';
      }
      channel = { target, name, key, value: initialValue(target, name), waiters: [] };
      map.set(name, channel);
    }
    channel.key = key;
    return channel;
  }

  #write(channel: Channel, value: number): void {
    channel.value = value;
    const binding = bindingOf(channel.name);
    channel.target.style.setProperty(binding.property, binding.format(value));
  }

  /** Value and velocity of a running CSS run, solved at the animation's elapsed time. */
  #solve(run: CssRun): SpringState {
    const seconds = Number(run.anim.currentTime ?? 0) / 1000;
    return springValue(run.physical, seconds, run.from, run.to);
  }

  #sample(channel: Channel): number {
    return channel.css ? this.#solve(channel.css).value : channel.value;
  }

  #targetOf(channel: Channel): number {
    return channel.spring?.target ?? channel.css?.to ?? channel.value;
  }

  #resolveWaiters(channel: Channel, completed: boolean): void {
    const waiters = channel.waiters;
    channel.waiters = [];
    for (const resolve of waiters) resolve(completed);
  }

  /** Stops a CSS run where it is and keeps that value. */
  #stopCss(channel: Channel): void {
    const run = channel.css;
    if (!run) return;
    const now = this.#sample(channel);
    channel.css = undefined;
    run.anim.cancel();
    this.#write(channel, now);
  }

  /** Ends the run on a channel. `completed` is what its waiters get: false when the run was cut short. */
  #finish(channel: Channel, completed: boolean): void {
    channel.spring = undefined;
    channel.css = undefined;
    this.#active.delete(channel);
    this.#resolveWaiters(channel, completed);
  }

  /** Sets a value at once and stops whatever ran on the channel. Its waiters get `false`. */
  #jump(channel: Channel, value: number): void {
    channel.css?.anim.cancel();
    this.#write(channel, value);
    this.#finish(channel, false);
  }

  #start(
    channel: Channel,
    to: number,
    driver: { spring: SpringToken } | { id: MotionTokenName },
    velocity?: number,
    reduced = false,
  ): void {
    this.#resolveWaiters(channel, false); // the previous run is superseded: it did not reach its end
    if ('spring' in driver) {
      // A CSS run that this spring interrupts hands over its velocity, so the motion does not stall.
      const carried = channel.css ? this.#solve(channel.css).velocity : undefined;
      this.#stopCss(channel);
      velocity ??= carried;
      if (channel.spring) {
        channel.spring.retarget(to, driver.spring, velocity);
      } else {
        if (channel.value === to && !velocity) {
          this.#finish(channel, true);
          return;
        }
        channel.spring = new Spring(channel.value, driver.spring, to);
        if (velocity !== undefined) channel.spring.velocity = velocity;
      }
      // Reduce Motion: the value never crosses its target (D: Q12).
      channel.spring.clamp = reduced;
      this.#active.add(channel);
      this.#schedule();
      return;
    }
    if (channel.spring) {
      channel.value = channel.spring.value;
      channel.spring = undefined;
    }
    this.#stopCss(channel);
    const from = channel.value;
    if (from === to) {
      this.#finish(channel, true);
      return;
    }
    const data = MOTION_TOKEN_DATA[driver.id]!;
    const binding = bindingOf(channel.name);
    // The inline value is the end value. The animation plays on top of it and leaves it behind.
    this.#write(channel, to);
    if (typeof channel.target.animate !== 'function') {
      // No Web Animations API (for example jsdom): the end state is all there is.
      this.#finish(channel, true);
      return;
    }
    const anim = channel.target.animate(
      [{ [binding.property]: binding.format(from) }, { [binding.property]: binding.format(to) }],
      { duration: data.settle * 1000, easing: data.easing },
    );
    channel.css = { anim, from, to, physical: data.physical };
    this.#active.add(channel);
    anim.onfinish = () => {
      if (channel.css?.anim === anim) this.#finish(channel, true);
    };
    // Cancelled from outside (for example `getAnimations()[0].cancel()`): the inline end value stays, the run is over but did not play out.
    anim.oncancel = () => {
      if (channel.css?.anim === anim) this.#finish(channel, false);
    };
  }

  #schedule(): void {
    if (this.#frame !== undefined) return;
    this.#last ??= performance.now();
    this.#frame = requestAnimationFrame(this.#tick);
  }

  readonly #tick = (now: number): void => {
    this.#frame = undefined;
    const dt = (now - (this.#last ?? now)) / 1000;
    this.#last = now;
    let moving = false;
    for (const channel of this.#active) {
      const spring = channel.spring;
      if (!spring) continue;
      const alive = spring.advance(dt);
      this.#write(channel, spring.value);
      if (alive) moving = true;
      else this.#finish(channel, true);
    }
    if (moving) this.#schedule();
    else this.#last = undefined;
  };
}
