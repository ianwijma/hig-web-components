/**
 * Navigation stack: a push/pop stack of screens that reports navigation and leaves the rendering to the app (G18).
 *
 * Events only, no router (D: Q20): the stack says "went from A to B, pushing" through `onNavigate`, and the app decides
 * what to show. There is no route table.
 *
 * ```ts
 * class GlassApp extends GlassElement {
 *   readonly nav = new NavigationStack(this, {
 *     root: { key: 'home', title: 'Home' },
 *     onNavigate: (change) => this.show(change.to.key),
 *   });
 * }
 * await app.nav.push({ key: 'detail', title: 'Detail', url: '/detail' });
 * await app.nav.pop();
 * ```
 *
 * Two paths. With the Navigation API (`navigation` exists when the host connects) a push is `navigation.navigate()`
 * and a pop is `navigation.back()`. The stack intercepts its own navigations, so no document loads, and a browser back
 * button or Alt+Left pops it too (trigger `browser`). Without the API (D: P17) it keeps the stack in memory and uses
 * `history.pushState` and `popstate`, and fires `glass-push` and `glass-pop` after each change.
 *
 * Gestures (D: P11): a back swipe from the leading edge (left in LTR, right in RTL), on by default, off with the
 * `backSwipe` option or the `gestures` setting; keyboard back with Alt+ArrowLeft or Meta+[ (always on). The swipe
 * is tracked by a `DragTracker` on the host, which sets `touch-action` on it. Dragging follows the finger also in
 * Reduce Motion (D: Q12); the host draws it through `onBackSwipe`.
 *
 * Transition (D: Q12): from the `motion-enter` and `motion` settings, `slide` (full), `fade` (reduced) or `none`.
 * With `document.startViewTransition`, `onNavigate` runs inside a view transition and `data-glass-nav="<direction>-<transition>"`
 * (for example `push-slide`) is set on `<html>` until it finishes, so the app can style `::view-transition-*`. No CSS ships here.
 *
 * Push and pop that arrive while a transition runs wait their turn. Push after the host has connected.
 * Nothing here runs at load (D: Q24): listeners are added when the host connects.
 */
import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { REDUCED_MOTION_QUERY } from '../a11y/preferences';
import { resolveSetting } from '../config/resolve';
import { DragTracker, type DragState } from '../gestures/drag-tracker';
import { DEFAULT_COMMIT_VELOCITY, passesThreshold } from '../gestures/thresholds';
import type { RestoreRegistry, RestoreSnapshot } from './restore-state';

/** One screen of the stack. The app decides what the key means. */
export interface NavigationEntry<S = unknown> {
  /** Identifies the screen, for example `detail`. */
  key: string;
  /** Title of the screen, for a title bar or the back label. */
  title?: string;
  /** The URL that belongs to the screen. The current URL when left out. Must be same-origin. */
  url?: string;
  /** App data for the screen. */
  state?: S;
}

/** Whether the stack grew or shrank. */
export type NavigationDirection = 'push' | 'pop';

/** The transition the settings allow: movement, a fade, or none. */
export type NavigationTransition = 'slide' | 'fade' | 'none';

/** What `onNavigate` and the `glass-push` and `glass-pop` events carry. */
export interface NavigationChange<S = unknown> {
  /** `push` or `pop`. */
  direction: NavigationDirection;
  /** The entry that was current before. */
  from: NavigationEntry<S>;
  /** The entry that is current now. After a pop of several entries this is the one that is left. */
  to: NavigationEntry<S>;
  /** The number of entries after the change. */
  depth: number;
  /** The transition to run. */
  transition: NavigationTransition;
  /** What started it: the API, a back swipe, a key, or the browser (back or forward button). */
  trigger: 'api' | 'swipe' | 'keyboard' | 'browser';
}

/** Options of `NavigationStack`. */
export interface NavigationStackOptions<S = unknown> {
  /** The first entry. It cannot be popped. */
  root: NavigationEntry<S>;
  /** The app renders here. It runs inside the view transition when there is one. */
  onNavigate?: (change: NavigationChange<S>) => void | Promise<void>;
  /** Saved before a push and restored after the pop back to that entry. */
  restore?: RestoreRegistry;
  /** Back swipe from the leading edge. Default true. It also needs the `gestures` setting on. */
  backSwipe?: boolean;
  /** Width in px of the strip at the leading edge where a back swipe may start. Default 20. The HIG value is unverified. */
  edgeWidth?: number;
  /** Lets the host draw the interactive swipe. `progress` is 0 to 1 of the host width; `end` commits the pop, `cancel` returns. */
  onBackSwipe?: (progress: number, phase: 'move' | 'end' | 'cancel') => void;
}

// The parts of the Navigation API and View Transitions that this file uses. The DOM lib may not have them yet.
interface NavEntryLike {
  readonly index: number;
  getState(): unknown;
}
interface NavigateEventLike extends Event {
  readonly canIntercept: boolean;
  readonly navigationType: string;
  readonly destination: { getState(): unknown };
  readonly info: unknown;
  intercept(options: { handler: () => Promise<void>; scroll?: 'manual'; focusReset?: 'manual' }): void;
}
interface NavigationLike extends EventTarget {
  readonly currentEntry: NavEntryLike | null;
  entries(): NavEntryLike[];
  navigate(url: string, options: { state: unknown; history: 'push'; info: unknown }): { finished: Promise<unknown> };
  back(options: { info: unknown }): { finished: Promise<unknown> };
  updateCurrentEntry(options: { state: unknown }): void;
}
interface ViewTransitionLike {
  readonly finished: Promise<void>;
  readonly updateCallbackDone: Promise<void>;
}

/** The marks the stack writes into history state, to tell its own entries from the app's. */
interface NavState {
  glassNavId?: number;
  glassNavKey?: string;
  glassNavDepth?: number;
  glassNavSnapshot?: RestoreSnapshot;
}

type Trigger = NavigationChange['trigger'];

interface Pending {
  direction: NavigationDirection;
  entry?: NavigationEntry<any>;
  index?: number;
  trigger: Trigger;
  /** Fallback pop: resolves the wait for `popstate`. */
  settle?: () => void;
}

let nextId = 0;

/**
 * The navigation stack. See the file comment.
 *
 * @example
 * const nav = new NavigationStack(this, { root: { key: 'home' }, onNavigate: (change) => this.show(change.to.key) });
 * await nav.push({ key: 'detail', url: '/detail' });
 *
 * @fires glass-push - The Navigation API `navigate` event is the native event for this. It does not exist in this browser, so the stack fires this after a push. It never fires where the API exists (D: P17).
 * @fires glass-pop - The Navigation API `navigate` event is the native event for this. It does not exist in this browser, so the stack fires this after a pop. It never fires where the API exists (D: P17).
 */
export class NavigationStack<S = unknown> implements ReactiveController {
  /** The element the stack lives on. Events fire here and gestures are tracked here. */
  readonly host: ReactiveControllerHost & HTMLElement;
  readonly #options: NavigationStackOptions<S>;
  readonly #id = nextId++;
  #entries: NavigationEntry<S>[];
  #snapshots: (RestoreSnapshot | undefined)[] = [];
  #forward: NavigationEntry<S>[] = [];
  #chain: Promise<unknown> = Promise.resolve();
  #pending: Pending | undefined;
  #api: NavigationLike | undefined;
  #stamped = false;
  #swiping = false;
  #swipeWidth = 1;
  #rtl = false;
  readonly #drag: DragTracker | undefined;

  constructor(host: ReactiveControllerHost & HTMLElement, options: NavigationStackOptions<S>) {
    this.host = host;
    this.#options = options;
    this.#entries = [options.root];
    if (options.backSwipe !== false) {
      this.#drag = new DragTracker(host, {
        axis: 'x',
        onStart: (state) => this.#onSwipeStart(state),
        onMove: (state) => this.#onSwipeMove(state),
        onEnd: (state) => this.#onSwipeEnd(state),
        onCancel: () => this.#onSwipeCancel(),
      });
    }
    host.addController(this);
  }

  /** The entries from the root to the current one. */
  get entries(): readonly NavigationEntry<S>[] {
    return this.#entries.slice();
  }

  /** The entry on top. */
  get current(): NavigationEntry<S> {
    return this.#entries[this.#entries.length - 1]!;
  }

  /** The number of entries. 1 at the root. */
  get depth(): number {
    return this.#entries.length;
  }

  /** Whether `pop` can do something: there is more than the root. */
  get canGoBack(): boolean {
    return this.#entries.length > 1;
  }

  /** True when `globalThis.navigation` existed when the host connected. False before the host connects. */
  get usesNavigationApi(): boolean {
    return this.#api !== undefined;
  }

  /** Lit lifecycle: picks the Navigation API or the history fallback, and starts listening. */
  hostConnected(): void {
    const nav = (globalThis as { navigation?: NavigationLike | null }).navigation ?? undefined;
    this.#api = nav;
    this.host.addEventListener('keydown', this.#onKeyDown);
    if (nav) nav.addEventListener('navigate', this.#onNavigateEvent as EventListener);
    else globalThis.addEventListener?.('popstate', this.#onPopState);
    this.#stamp();
  }

  /** Lit lifecycle: removes the listeners. A pop that waits for the browser ends. */
  hostDisconnected(): void {
    this.host.removeEventListener('keydown', this.#onKeyDown);
    this.#api?.removeEventListener('navigate', this.#onNavigateEvent as EventListener);
    globalThis.removeEventListener?.('popstate', this.#onPopState);
    this.#api = undefined;
    this.#swiping = false;
    const pending = this.#pending;
    this.#pending = undefined;
    pending?.settle?.();
  }

  /**
   * Pushes an entry and reports it. Resolves when `onNavigate` and the transition are done.
   * A push that comes while another change runs waits for it.
   */
  push(entry: NavigationEntry<S>): Promise<void> {
    return this.#enqueue(async () => {
      this.#saveSnapshot();
      this.#forward = [];
      const nav = this.#api;
      if (nav) await this.#pushWithApi(nav, entry);
      else {
        const state: NavState = { glassNavId: this.#id, glassNavKey: entry.key, glassNavDepth: this.#entries.length + 1 };
        history.pushState(state, '', entry.url);
        await this.#commitPush(entry, 'api');
      }
    });
  }

  /**
   * Pops the top entry and reports it.
   *
   * @returns `false` at the root, `true` when an entry was popped.
   */
  pop(): Promise<boolean> {
    return this.#pop('api');
  }

  #pop(trigger: Trigger): Promise<boolean> {
    return this.#enqueue(async () => {
      if (!this.canGoBack) return false;
      const index = this.#entries.length - 2;
      const nav = this.#api;
      if (nav) await this.#popWithApi(nav, index, trigger);
      else await this.#popWithHistory(index, trigger);
      return true;
    });
  }

  /** Runs tasks one after the other, also when one fails. */
  #enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.#chain.then(task, task);
    this.#chain = run.catch(() => undefined);
    return run;
  }

  // --- Navigation API path --------------------------------------------------------------------------------

  async #pushWithApi(nav: NavigationLike, entry: NavigationEntry<S>): Promise<void> {
    const pending: Pending = { direction: 'push', entry, trigger: 'api' };
    this.#pending = pending;
    const state: NavState = { glassNavId: this.#id, glassNavKey: entry.key, glassNavDepth: this.#entries.length + 1 };
    try {
      await nav.navigate(entry.url ?? location.href, { state, history: 'push', info: { glassNav: this.#id } }).finished;
    } finally {
      if (this.#pending === pending) this.#pending = undefined;
    }
  }

  async #popWithApi(nav: NavigationLike, index: number, trigger: Trigger): Promise<void> {
    const at = nav.currentEntry?.index ?? -1;
    const previous = at > 0 ? (nav.entries()[at - 1]?.getState() as NavState | undefined) : undefined;
    if (previous?.glassNavId !== this.#id || previous.glassNavKey !== this.#entries[index]!.key) {
      // The history entry before is not ours (for example after a reload): pop the stack alone.
      await this.#commitPop(index, trigger);
      return;
    }
    const pending: Pending = { direction: 'pop', index, trigger };
    this.#pending = pending;
    try {
      await nav.back({ info: { glassNav: this.#id } }).finished;
    } finally {
      if (this.#pending === pending) this.#pending = undefined;
    }
  }

  readonly #onNavigateEvent = (event: NavigateEventLike): void => {
    if (!event.canIntercept) return;
    const info = event.info as { glassNav?: number } | undefined;
    const pending = this.#pending;
    if (info?.glassNav === this.#id && pending) {
      // Our own navigation: no document load, and the stack changes here. The queue is waiting on this, so no queueing.
      this.#pending = undefined;
      event.intercept({
        scroll: 'manual',
        focusReset: 'manual',
        handler: () =>
          pending.direction === 'push'
            ? this.#commitPush(pending.entry as NavigationEntry<S>, pending.trigger)
            : this.#commitPop(pending.index!, pending.trigger),
      });
      return;
    }
    if (event.navigationType !== 'traverse') return;
    const state = event.destination.getState() as NavState | undefined;
    const target = this.#browserTarget(state);
    if (target) {
      event.intercept({ scroll: 'manual', focusReset: 'manual', handler: () => this.#enqueue(target) });
    }
  };

  // --- History fallback path ------------------------------------------------------------------------------

  async #popWithHistory(index: number, trigger: Trigger): Promise<void> {
    const state = history.state as NavState | null;
    if (state?.glassNavId !== this.#id || state.glassNavDepth !== this.#entries.length || history.length < 2) {
      await this.#commitPop(index, trigger);
      return;
    }
    const pending: Pending = { direction: 'pop', index, trigger };
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 1000);
      pending.settle = () => {
        clearTimeout(timer);
        resolve();
      };
      this.#pending = pending;
      history.back();
    });
    // The browser did not report the traversal in time: pop the stack alone.
    if (this.#pending === pending) {
      this.#pending = undefined;
      await this.#commitPop(index, trigger);
    }
  }

  readonly #onPopState = (event: PopStateEvent): void => {
    const pending = this.#pending;
    if (pending?.direction === 'pop') {
      this.#pending = undefined;
      void this.#commitPop(pending.index!, pending.trigger).finally(() => pending.settle?.());
      return;
    }
    const target = this.#browserTarget(event.state as NavState | null);
    if (target) void this.#enqueue(target);
  };

  // --- Shared ---------------------------------------------------------------------------------------------

  /**
   * A history entry of ours that the browser moved to: back to an entry that is in the stack, or forward to one that
   * was popped before. Returns the work to queue, or nothing for an entry that is not ours.
   */
  #browserTarget(state: NavState | null | undefined): (() => Promise<void>) | undefined {
    if (state?.glassNavId !== this.#id) return undefined;
    const index = this.#entries.findIndex((entry) => entry.key === state.glassNavKey);
    if (index >= 0) {
      if (index === this.#entries.length - 1) return undefined;
      return () => this.#commitPop(index, 'browser');
    }
    const ahead = this.#forward.map((entry) => entry.key).lastIndexOf(state.glassNavKey ?? '');
    if (ahead < 0) return undefined;
    return async () => {
      const taken = this.#forward.splice(ahead).reverse();
      const last = taken.pop();
      if (!last) return;
      this.#entries.push(...taken);
      await this.#commitPush(last, 'browser');
    };
  }

  async #commitPush(entry: NavigationEntry<S>, trigger: Trigger): Promise<void> {
    const from = this.current;
    this.#entries.push(entry);
    await this.#finish('push', from, entry, trigger);
  }

  async #commitPop(index: number, trigger: Trigger): Promise<void> {
    const from = this.current;
    const popped = this.#entries.splice(index + 1);
    this.#forward.push(...popped.reverse());
    await this.#finish('pop', from, this.current, trigger);
    this.#snapshots.length = this.#entries.length;
  }

  async #finish(direction: NavigationDirection, from: NavigationEntry<S>, to: NavigationEntry<S>, trigger: Trigger): Promise<void> {
    const change: NavigationChange<S> = {
      direction,
      from,
      to,
      depth: this.#entries.length,
      transition: this.#transition(),
      trigger,
    };
    await this.#render(change);
    if (direction === 'pop') {
      try {
        this.#options.restore?.restore(this.#snapshots[this.#entries.length - 1]);
      } catch (error) {
        globalThis.reportError?.(error);
      }
    }
    if (!this.#api) {
      // No Navigation API: there is no native event, so these report the change (D: P17).
      if (direction === 'push') {
        this.host.dispatchEvent(new CustomEvent('glass-push', { bubbles: true, composed: true, detail: change }));
      } else {
        this.host.dispatchEvent(new CustomEvent('glass-pop', { bubbles: true, composed: true, detail: change }));
      }
    }
  }

  /** Saves the restore state on the current entry, in memory and (when it can be cloned) in the history entry. */
  #saveSnapshot(): void {
    const registry = this.#options.restore;
    if (!registry) return;
    const snapshot = registry.save();
    this.#snapshots[this.#entries.length - 1] = snapshot;
    try {
      const nav = this.#api;
      const own: NavState = { glassNavId: this.#id, glassNavKey: this.current.key, glassNavDepth: this.#entries.length, glassNavSnapshot: snapshot };
      if (nav) nav.updateCurrentEntry({ state: { ...(nav.currentEntry?.getState() as object | undefined), ...own } });
      else history.replaceState({ ...(history.state as object | null), ...own }, '');
    } catch {
      // The snapshot cannot be cloned or the document is not fully active. It stays in memory.
    }
  }

  /** Marks the history entry the page starts on as the root, once, so a traversal back to it is recognised. */
  #stamp(): void {
    if (this.#stamped) return;
    this.#stamped = true;
    const own: NavState = { glassNavId: this.#id, glassNavKey: this.#entries[0]!.key, glassNavDepth: 1 };
    try {
      const nav = this.#api;
      if (nav) nav.updateCurrentEntry({ state: { ...(nav.currentEntry?.getState() as object | undefined), ...own } });
      else history.replaceState({ ...(history.state as object | null), ...own }, '');
    } catch {
      // No history to mark (for example a sandboxed or detached document).
    }
  }

  /** `slide` for full motion, `fade` for Reduce Motion, `none` when motion or `motion-enter` is none (D: Q12). */
  #transition(): NavigationTransition {
    if (resolveSetting(this.host, 'motionEnter') === 'none') return 'none';
    const motion = resolveSetting(this.host, 'motion');
    if (motion === 'none') return 'none';
    if (motion === 'reduced') return 'fade';
    if (motion === 'full') return 'slide';
    return globalThis.matchMedia?.(REDUCED_MOTION_QUERY).matches ? 'fade' : 'slide';
  }

  /** Runs `onNavigate`, inside a view transition when there is one. Resolves when the transition has finished. */
  async #render(change: NavigationChange<S>): Promise<void> {
    const run = async (): Promise<void> => {
      await this.#options.onNavigate?.(change);
    };
    const doc = this.host.ownerDocument;
    const start = (doc as { startViewTransition?: (callback: () => Promise<void>) => ViewTransitionLike }).startViewTransition;
    if (change.transition === 'none' || typeof start !== 'function') {
      await run();
      return;
    }
    const root = doc.documentElement;
    const mark = `${change.direction}-${change.transition}`;
    root.dataset.glassNav = mark;
    const transition = start.call(doc, run);
    const finished = transition.finished.then(
      () => undefined,
      () => undefined,
    );
    void finished.then(() => {
      if (root.dataset.glassNav === mark) delete root.dataset.glassNav;
    });
    try {
      await transition.updateCallbackDone;
    } finally {
      await finished;
    }
  }

  // --- Gestures -------------------------------------------------------------------------------------------

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || !this.canGoBack) return;
    const alt = event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && event.key === 'ArrowLeft';
    const meta = event.metaKey && !event.altKey && !event.ctrlKey && event.key === '[';
    if (!alt && !meta) return;
    event.preventDefault();
    void this.#pop('keyboard');
  };

  #onSwipeStart(state: DragState): void {
    this.#swiping = false;
    if (!this.canGoBack) return this.#drag?.cancel();
    const rect = this.host.getBoundingClientRect();
    const rtl = getComputedStyle(this.host).direction === 'rtl';
    const startX = state.event.clientX - state.dx;
    const fromEdge = rtl ? rect.right - startX : startX - rect.left;
    if (fromEdge < 0 || fromEdge > (this.#options.edgeWidth ?? 20)) return this.#drag?.cancel();
    this.#rtl = rtl;
    this.#swipeWidth = Math.max(rect.width, 1);
    this.#swiping = true;
  }

  #onSwipeMove(state: DragState): void {
    if (!this.#swiping) return;
    const signed = this.#rtl ? -state.dx : state.dx;
    this.#options.onBackSwipe?.(Math.min(Math.max(signed / this.#swipeWidth, 0), 1), 'move');
  }

  #onSwipeEnd(state: DragState): void {
    if (!this.#swiping) return;
    this.#swiping = false;
    const sign = this.#rtl ? -1 : 1;
    const distance = state.dx * sign;
    const commit = distance > 0 && passesThreshold(distance, state.vx * sign, { distance: this.#swipeWidth / 2, velocity: DEFAULT_COMMIT_VELOCITY });
    if (commit) {
      this.#options.onBackSwipe?.(1, 'end');
      void this.#pop('swipe');
    } else {
      this.#options.onBackSwipe?.(0, 'cancel');
    }
  }

  #onSwipeCancel(): void {
    if (!this.#swiping) return;
    this.#swiping = false;
    this.#options.onBackSwipe?.(0, 'cancel');
  }
}
