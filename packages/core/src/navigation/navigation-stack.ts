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
 * A host can keep a step out of the history (`push(entry, { history: false })`, popped alone later) and can switch the
 * fallback events off (`events: false`).
 *
 * Push and pop that arrive while a transition runs wait their turn. Push after the host has connected: before that, or
 * after it disconnects, a push or pop changes the stack alone (no history entry, no event) where the Navigation API exists.
 * Nothing here runs at load (D: Q24): listeners are added when the host connects.
 */
import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { REDUCED_MOTION_QUERY } from '../a11y/preferences';
import { resolveSetting } from '../config/resolve';
import { DragTracker, type DragState } from '../gestures/drag-tracker';
import { ownsSidewaysDrag } from '../gestures/own-drag';
import { TOUCH_DECISION_MIN } from '../gestures/scroll-handoff';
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
  /** What started it: the API, a back swipe, a key, the browser (back or forward button), or a back button of the app. */
  trigger: 'api' | 'swipe' | 'keyboard' | 'browser' | 'button';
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
  /**
   * Where a touch or pen may start a back swipe: `edge` (default), or `content`, anywhere in the host except on something with a
   * sideways drag of its own (`gestures/own-drag.ts`). Read at each press. A mouse always starts at the edge.
   */
  swipeFrom?: () => 'edge' | 'content';
  /**
   * Lets the host draw the interactive swipe. `progress` is 0 to 1 of the host width; `end` commits the pop, `cancel` returns.
   * `velocity` is the horizontal speed of the finger at the release in px per second (0 while it moves), to hand to a spring.
   */
  onBackSwipe?: (progress: number, phase: 'move' | 'end' | 'cancel', velocity: number) => void;
  /**
   * Whether a change runs inside `document.startViewTransition` where the browser has it. Default true. A host that moves its
   * screens itself (it follows a finger, or it is only a part of the page) returns false.
   */
  viewTransition?: (change: NavigationChange<S>) => boolean;
  /**
   * Names the stack in the history entries it writes. Give one when a page has several stacks and must keep working across reloads.
   * Default: a number by creation order, which is stable as long as the stacks are created in the same order.
   */
  id?: string;
  /**
   * Whether the stack fires `glass-push` and `glass-pop` where the Navigation API is missing. Default true. A host that
   * declares no event of its own (a component whose task allows none) sets `false`: it learns of changes through `onNavigate`.
   */
  events?: boolean;
}

/** Options of one `push` or `pop`. */
export interface NavigationStepOptions {
  /**
   * Whether the step writes to the browser history. Default true. With `false` the stack changes alone (no history entry,
   * no traversal), like a stack that is not connected: for steps the user did not ask for, such as setting up the starting
   * screen. An entry pushed this way is also popped alone, whatever the trigger.
   */
  history?: boolean;
  /** What started the step, as the change reports it. Default `api`; a back button of the host passes `button`. */
  trigger?: 'api' | 'button';
}

// The parts of the Navigation API and View Transitions that this file uses. The DOM lib may not have them yet.
interface NavEntryLike {
  readonly index: number;
  getState(): unknown;
}
interface NavigateEventLike extends Event {
  readonly canIntercept: boolean;
  readonly navigationType: string;
  readonly destination: { readonly index: number; getState(): unknown };
  readonly info: unknown;
  /** The browser already drew a transition for this traversal (the edge swipe of iOS Safari). */
  readonly hasUAVisualTransition?: boolean;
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

/** What one stack writes on a history entry: which screen it is and how deep. */
interface StackMark {
  key: string;
  depth: number;
  snapshot?: RestoreSnapshot;
}

/** The marks the stacks write into history state, to tell their own entries from the app's. One slot per stack id, so several stacks coexist. */
interface NavState {
  glassNavStacks?: Record<string, StackMark>;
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
  readonly #id: string;
  #entries: NavigationEntry<S>[];
  #snapshots: (RestoreSnapshot | undefined)[] = [];
  #forward: NavigationEntry<S>[] = [];
  #chain: Promise<unknown> = Promise.resolve();
  #pending: Pending | undefined;
  #api: NavigationLike | undefined;
  #stamped = false;
  #swiping = false;
  #swipeWidth = 1;
  /** Where a touch in the edge strip started, while it may still become a swipe. */
  #edgeTouch: { x: number; y: number } | undefined;
  #rtl = false;
  /** The entries pushed without a history entry: they are popped without one too. */
  readonly #memoryOnly = new WeakSet<NavigationEntry<S>>();
  readonly #drag: DragTracker | undefined;

  constructor(host: ReactiveControllerHost & HTMLElement, options: NavigationStackOptions<S>) {
    this.host = host;
    this.#options = options;
    this.#id = options.id ?? `stack-${nextId++}`;
    this.#entries = [options.root];
    if (options.backSwipe !== false) {
      this.#drag = new DragTracker(host, {
        axis: 'x',
        shouldStart: (event) => this.#shouldStartSwipe(event),
        // Only towards the trailing side: the other way is the content's.
        shouldBegin: (state) => state.dx * (this.#rtl ? -1 : 1) > 0,
        onStart: () => this.#onSwipeStart(),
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
    this.#syncTouchGuard();
  }

  /** Lit lifecycle: removes the listeners. A pop that waits for the browser ends. */
  hostDisconnected(): void {
    this.host.removeEventListener('keydown', this.#onKeyDown);
    this.host.removeEventListener('touchmove', this.#onTouchMove);
    this.#edgeTouch = undefined;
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
  push(entry: NavigationEntry<S>, options: NavigationStepOptions = {}): Promise<void> {
    return this.#enqueue(async () => {
      // A step without history leaves an entry of the app's own router alone.
      this.#saveSnapshot(options.history !== false || this.#ownsEntry());
      this.#forward = [];
      const nav = this.#api;
      if (options.history === false) {
        this.#memoryOnly.add(entry);
        await this.#commitPush(entry, 'api');
        this.#mark();
      } else if (nav) await this.#pushWithApi(nav, entry);
      else if (this.#hasApi()) await this.#commitPush(entry, 'api'); // Not connected: nothing intercepts a navigation, so the stack changes alone.
      else {
        history.pushState(this.#state(undefined, { key: entry.key, depth: this.#entries.length + 1 }), '', entry.url);
        await this.#commitPush(entry, 'api');
      }
    });
  }

  /**
   * Pops the top entry and reports it.
   *
   * @returns `false` at the root, `true` when an entry was popped.
   */
  pop(options: NavigationStepOptions = {}): Promise<boolean> {
    return this.#pop(options.trigger ?? 'api', options.history !== false);
  }

  /** Resolves when every push and pop asked for so far is over, also when one failed (the browser refused a traversal). */
  get settled(): Promise<void> {
    return this.#chain.then(() => undefined);
  }

  #pop(trigger: Trigger, history = true): Promise<boolean> {
    return this.#enqueue(async () => {
      if (!this.canGoBack) return false;
      const index = this.#entries.length - 2;
      const nav = this.#api;
      if (!history || this.#memoryOnly.has(this.current)) {
        await this.#commitPop(index, trigger);
        this.#mark();
      } else if (nav) await this.#popWithApi(nav, index, trigger);
      else if (this.#hasApi()) await this.#commitPop(index, trigger);
      else await this.#popWithHistory(index, trigger);
      return true;
    });
  }

  /** Whether the browser has the Navigation API, connected or not. It picks the path (D: P17), so a stack that is not connected never fires the fallback events. */
  #hasApi(): boolean {
    return ((globalThis as { navigation?: NavigationLike | null }).navigation ?? undefined) !== undefined;
  }

  /** What this stack's mark says about a history state, if it wrote one. */
  #markOf(state: unknown): StackMark | undefined {
    return (state as NavState | null | undefined)?.glassNavStacks?.[this.#id];
  }

  /** Whether the current history entry has a mark of this stack. */
  #ownsEntry(): boolean {
    return this.#markOf(this.#api ? this.#api.currentEntry?.getState() : globalThis.history?.state) !== undefined;
  }

  /** A history state with this stack's mark set, and the marks of other stacks and the app's own state kept. */
  #state(existing: unknown, mark: StackMark): NavState {
    const base = (existing ?? {}) as NavState;
    return { ...base, glassNavStacks: { ...base.glassNavStacks, [this.#id]: mark } };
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
    const state = this.#state(undefined, { key: entry.key, depth: this.#entries.length + 1 });
    try {
      await nav.navigate(entry.url ?? location.href, { state, history: 'push', info: { glassNav: this.#id } }).finished;
    } finally {
      if (this.#pending === pending) this.#pending = undefined;
    }
  }

  async #popWithApi(nav: NavigationLike, index: number, trigger: Trigger): Promise<void> {
    const at = nav.currentEntry?.index ?? -1;
    const previous = at > 0 ? this.#markOf(nav.entries()[at - 1]?.getState()) : undefined;
    if (previous?.depth !== index + 1 || previous.key !== this.#entries[index]!.key) {
      // The history entry before is not ours (for example after a reload): pop the stack alone.
      await this.#commitPop(index, trigger);
      this.#mark();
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
    const info = event.info as { glassNav?: string } | undefined;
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
    // WebKit gives no state on the destination of a traversal (seen in 26.x): the entry at its index has it.
    const state = event.destination.getState() ?? this.#api?.entries()[event.destination.index]?.getState();
    const target = this.#browserTarget(this.#markOf(state), event.hasUAVisualTransition === true);
    if (target) {
      event.intercept({ scroll: 'manual', focusReset: 'manual', handler: () => this.#enqueue(target) });
    }
  };

  // --- History fallback path ------------------------------------------------------------------------------

  async #popWithHistory(index: number, trigger: Trigger): Promise<void> {
    const mark = this.#markOf(history.state);
    if (mark?.depth !== this.#entries.length || history.length < 2) {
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
    const target = this.#browserTarget(this.#markOf(event.state), (event as { hasUAVisualTransition?: boolean }).hasUAVisualTransition === true);
    if (target) void this.#enqueue(target);
  };

  // --- Shared ---------------------------------------------------------------------------------------------

  /**
   * A history entry of ours that the browser moved to: back to an entry that is in the stack, or forward to one that
   * was popped before. Returns the work to queue, or nothing for an entry that is not ours. `drawn`: the browser already
   * showed its own transition, so the change asks for none.
   */
  #browserTarget(mark: StackMark | undefined, drawn: boolean): (() => Promise<void>) | undefined {
    if (!mark) return undefined;
    // Matched on the stored depth, not the key: keys may repeat in a stack.
    const index = mark.depth - 1;
    if (index >= 0 && index < this.#entries.length) {
      if (this.#entries[index]!.key !== mark.key || index === this.#entries.length - 1) return undefined;
      return () => this.#commitPop(index, 'browser', drawn);
    }
    // `#forward` ends with the entry one deeper than the stack, so an entry at depth d sits at this index.
    const ahead = this.#forward.length - (mark.depth - this.#entries.length);
    if (ahead < 0 || ahead >= this.#forward.length || this.#forward[ahead]!.key !== mark.key) return undefined;
    return async () => {
      const taken = this.#forward.splice(ahead).reverse();
      const last = taken.pop();
      if (!last) return;
      // The traversal already happened, so only the memory copy is saved: the history entry is the target's, not the one left.
      this.#saveSnapshot(false);
      this.#entries.push(...taken);
      await this.#commitPush(last, 'browser', drawn);
    };
  }

  async #commitPush(entry: NavigationEntry<S>, trigger: Trigger, drawn = false): Promise<void> {
    const from = this.current;
    this.#entries.push(entry);
    await this.#finish('push', from, entry, trigger, drawn);
  }

  async #commitPop(index: number, trigger: Trigger, drawn = false): Promise<void> {
    const from = this.current;
    const popped = this.#entries.splice(index + 1);
    this.#forward.push(...popped.reverse());
    await this.#finish('pop', from, this.current, trigger, drawn);
    this.#snapshots.length = this.#entries.length;
  }

  async #finish(direction: NavigationDirection, from: NavigationEntry<S>, to: NavigationEntry<S>, trigger: Trigger, drawn: boolean): Promise<void> {
    const change: NavigationChange<S> = {
      direction,
      from,
      to,
      depth: this.#entries.length,
      transition: drawn ? 'none' : this.#transition(),
      trigger,
    };
    this.#syncTouchGuard();
    await this.#render(change);
    if (!this.#hasApi() && this.#options.events !== false) {
      // No Navigation API: there is no native event, so these report the change (D: P17).
      if (direction === 'push') {
        this.host.dispatchEvent(new CustomEvent('glass-push', { bubbles: true, composed: true, detail: change }));
      } else {
        this.host.dispatchEvent(new CustomEvent('glass-pop', { bubbles: true, composed: true, detail: change }));
      }
    }
  }

  /** Saves the restore state on the current entry, in memory and (with `persist`, when it can be cloned) in the history entry. */
  #saveSnapshot(persist = true): void {
    const registry = this.#options.restore;
    if (!registry) return;
    const snapshot = registry.save();
    this.#snapshots[this.#entries.length - 1] = snapshot;
    if (!persist) return;
    try {
      const nav = this.#api;
      const own: StackMark = { key: this.current.key, depth: this.#entries.length, snapshot };
      if (nav) nav.updateCurrentEntry({ state: this.#state(nav.currentEntry?.getState(), own) });
      else if (!this.#hasApi()) history.replaceState(this.#state(history.state, own), '');
    } catch {
      // The snapshot cannot be cloned or the document is not fully active. It stays in memory.
    }
  }

  /** Marks the history entry the page starts on, once, so a traversal back to it is recognised. */
  #stamp(): void {
    if (this.#stamped) return;
    this.#stamped = true;
    this.#mark(true);
  }

  /**
   * Marks the current history entry with the screen the stack is at. Also after a step that wrote no history: without it a deep link
   * (screens put in place at the start) would leave the entry marked as the root, and a traversal back to it would skip them.
   * An entry without a mark of this stack belongs to someone else (the app's router, another stack) and is left alone, unless `first`.
   */
  #mark(first = false): void {
    if (!this.host.isConnected) return;
    if (!first && !this.#ownsEntry()) return;
    const depth = this.#entries.length;
    const own: StackMark = { key: this.current.key, depth, snapshot: this.#snapshots[depth - 1] };
    try {
      const nav = this.#api;
      if (nav) nav.updateCurrentEntry({ state: this.#state(nav.currentEntry?.getState(), own) });
      else if (!this.#hasApi()) history.replaceState(this.#state(history.state, own), '');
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
      // Inside the update callback, so the scroll position is back in the new view before the transition shows it.
      if (change.direction === 'pop') {
        try {
          this.#options.restore?.restore(this.#snapshots[this.#entries.length - 1]);
        } catch (error) {
          globalThis.reportError?.(error);
        }
      }
    };
    const doc = this.host.ownerDocument;
    const start = (doc as { startViewTransition?: (callback: () => Promise<void>) => ViewTransitionLike }).startViewTransition;
    if (change.transition === 'none' || typeof start !== 'function' || this.#options.viewTransition?.(change) === false) {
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
    // Alt+Left and Meta+[ belong to a text field that has focus (word jump, and so on): the stack leaves them alone.
    const target = event.composedPath()[0] as HTMLElement | undefined;
    if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
    const alt = event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && event.key === 'ArrowLeft';
    const meta = event.metaKey && !event.altKey && !event.ctrlKey && event.key === '[';
    if (!alt && !meta) return;
    event.preventDefault();
    // The app may refuse the traversal (unsaved changes): then nothing changes.
    this.#pop('keyboard').catch(() => undefined);
  };

  /** Decided at pointerdown: a press in the leading edge strip, or one in the content that nothing there wants for itself (`swipeFrom`). */
  #shouldStartSwipe(event: PointerEvent): boolean {
    this.#edgeTouch = undefined;
    if (!this.canGoBack) return false;
    const rect = this.host.getBoundingClientRect();
    // The direction of the layout, not of the language: the movement must match what is on the screen.
    const rtl = getComputedStyle(this.host).direction === 'rtl';
    const fromEdge = rtl ? rect.right - event.clientX : event.clientX - rect.left;
    if (fromEdge < 0) return false;
    if (fromEdge > (this.#options.edgeWidth ?? 20)) {
      // A mouse drag in the content selects text, so a mouse always starts at the edge.
      if (this.#options.swipeFrom?.() !== 'content' || event.pointerType === 'mouse') return false;
      if (ownsSidewaysDrag(event.composedPath(), this.host)) return false;
    }
    this.#rtl = rtl;
    this.#swipeWidth = Math.max(rect.width, 1);
    if (event.pointerType === 'touch') this.#edgeTouch = { x: event.clientX, y: event.clientY };
    return true;
  }

  /**
   * Keeps the browser from taking a touch that swipes back. The `touch-action` on the host is not enough: a scroller inside it gives
   * sideways panning back to the browser, which then cancels the pointer. The first move decides: sideways is the swipe, and its
   * `touchmove` is prevented; anything else is the browser's scroll.
   */
  readonly #onTouchMove = (event: TouchEvent): void => {
    const start = this.#edgeTouch;
    if (!start) return;
    const touch = event.touches[0];
    if (!this.#swiping) {
      const dx = touch ? (touch.clientX - start.x) * (this.#rtl ? -1 : 1) : 0;
      const dy = touch ? Math.abs(touch.clientY - start.y) : 0;
      // Too little to tell the direction, so the browser is not held back yet.
      if (event.touches.length === 1 && Math.max(Math.abs(dx), dy) < TOUCH_DECISION_MIN) return;
      if (event.touches.length !== 1 || dx <= dy) {
        this.#edgeTouch = undefined;
        return;
      }
    }
    if (event.cancelable) event.preventDefault();
  };

  /** A listener that can prevent a touch makes the browser wait for it, so it is there only while there is a screen to go back to. */
  #syncTouchGuard(): void {
    if (this.#drag && this.canGoBack && this.host.isConnected) this.host.addEventListener('touchmove', this.#onTouchMove, { passive: false });
    else this.host.removeEventListener('touchmove', this.#onTouchMove);
  }

  #onSwipeStart(): void {
    this.#swiping = true;
  }

  #onSwipeMove(state: DragState): void {
    if (!this.#swiping) return;
    const signed = this.#rtl ? -state.dx : state.dx;
    this.#options.onBackSwipe?.(Math.min(Math.max(signed / this.#swipeWidth, 0), 1), 'move', 0);
  }

  #onSwipeEnd(state: DragState): void {
    if (!this.#swiping) return;
    this.#swiping = false;
    const sign = this.#rtl ? -1 : 1;
    const distance = state.dx * sign;
    const commit = distance > 0 && passesThreshold(distance, state.vx * sign, { distance: this.#swipeWidth / 2, velocity: DEFAULT_COMMIT_VELOCITY });
    if (commit) {
      this.#options.onBackSwipe?.(1, 'end', state.vx);
      this.#pop('swipe').catch(() => undefined);
    } else {
      this.#options.onBackSwipe?.(0, 'cancel', state.vx);
    }
  }

  #onSwipeCancel(): void {
    if (!this.#swiping) return;
    this.#swiping = false;
    this.#options.onBackSwipe?.(0, 'cancel', 0);
  }
}
