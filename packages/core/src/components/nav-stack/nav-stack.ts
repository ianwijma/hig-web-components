import { html, type PropertyValues, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { devWarn } from '../../config/dev';
import { GlassElement } from '../../glass-element';
import { composedParent } from '../../interaction/composed-tree';
import { resolveDirection } from '../../locale/resolve';
import { MotionController } from '../../motion/motion-controller';
import type { MotionMap } from '../../motion/motion-map';
import { NavigationStack, type NavigationChange } from '../../navigation/navigation-stack';
import { navStackStyles } from './nav-stack.styles';

/** Where the stack puts a screen it shows: the current one, the one below it, or one that is leaving over it. */
const PLACE = 'data-glass-screen-place';

/** How far the screen below moves, as a part of the width. Our own value (S33-h): Apple gives none. */
const PARALLAX = 0.3;

/** How strong the dim (`--glass-color-scrim`) over the screen below gets. Our own value (S33-h). */
const DIM = 0.5;

/** A path from what was set. A framework sets the property also for a value that is written like the attribute, so a string works too. */
function toPath(value: unknown): readonly string[] {
  if (typeof value === 'string') return value.split(/\s+/).filter(Boolean);
  return Array.isArray(value) ? (value as string[]) : [];
}

/** Where a back swipe may start: anywhere in the `content`, or only at the leading `edge`. */
export type GlassNavBackSwipe = 'content' | 'edge';

/** The history details of a pushed screen. */
export interface GlassNavPushOptions {
  /** The URL of the screen. Without it the current URL stays. Same origin only. */
  url?: string;
  /** Title of the screen, kept on its entry. */
  title?: string;
  /** App data, kept on its entry. */
  state?: unknown;
}

/** A bar that wants to know when the stack moves (`glass-nav-bar`). */
interface StackBar extends HTMLElement {
  _stackChanged(): void;
}

/** One running push, pop or swipe. */
interface Running {
  /** A back swipe: the finger, then the spring it handed over to, moves the screens. */
  readonly swipe: boolean;
}

/**
 * A navigation stack (C5-06): it shows one screen at a time, pushes a new one in from the side and pops it again, like
 * `UINavigationController` and SwiftUI's `NavigationStack`. Give it a height; every screen scrolls by itself.
 *
 * Screens: every child element is a screen, named by its `data-screen` attribute. `path` lists the names from the first screen to
 * the current one. The stack shows, hides and moves its children, and never adds or removes one: the app decides what is in them and
 * when they are there (Q20). A child that is not in the path is hidden.
 *
 * Moving on: `push(name)` and `pop()`, or a new `path` (one more name pushes, one less pops, so a framework can bind it). Those
 * fire nothing. When the user goes back or forward (the back button of a `glass-nav-bar`, a swipe, a key, the browser) the stack
 * changes `path` itself and fires the native `change` when the screen has arrived. A `change` of a control inside a screen bubbles
 * through the stack too, so check that `event.target` is the stack. An app that removes popped screens does it in that event.
 *
 * Browser history: every push is a history entry (with its own `url` when given), so the back and forward buttons of the browser
 * work. The path the stack starts with writes none. It uses the Navigation API through `NavigationStack` (G18), and the History API where that is missing. No
 * custom event exists: `change` tells the same in every browser, so `glass-push` and `glass-pop` are switched off (D: P6, P17).
 *
 * Going back: a swipe (`back-swipe`) follows the finger and hands its speed to the spring (setting `gestures`); Alt+ArrowLeft and
 * Meta+[ do the same from the keyboard (P11), also with gestures off.
 *
 * Motion: the new screen slides in from the trailing edge over the old one, which moves a little and dims. Reduce Motion fades; a swipe
 * still follows the finger (Q12). `motion="none"` jumps. The stack moves its screens itself, so that a finger can hold them and an
 * embedded stack does not cover the page. With `view-transition` a push or pop runs in `document.startViewTransition()` instead, and
 * the app styles `::view-transition-*` (see `data-glass-nav` in the conventions).
 *
 * Focus: when the focus was in the screen that goes away it moves to the first item of the new screen's `glass-nav-bar` (or an
 * `autofocus` element, else the screen), and back to where it was after a pop. Screens that are not current are `inert`; an
 * `inert` the app set itself is given back.
 *
 * It has no native element (Q18: HTML has none for a stack) and no role: use `<section aria-label="…">` for the screens.
 * Before the element is defined all screens show; hide the others with
 * `glass-nav-stack:not(:defined) > :not(:first-child) { display: none; }`.
 *
 * @example
 * // <glass-nav-stack id="nav" style="block-size: 100dvh">
 * //   <section data-screen="inbox" aria-label="Inbox"><glass-nav-bar heading="Inbox" large-title></glass-nav-bar>…</section>
 * //   <section data-screen="mail" aria-label="Mail"><glass-nav-bar heading="Mail"></glass-nav-bar>…</section>
 * // </glass-nav-stack>
 * // nav.push('mail', { url: '/mail/42' });
 *
 * @tagname glass-nav-stack
 *
 * @slot - The screens, one element each, named by `data-screen`.
 *
 * @csspart dim - The dim over the screen below while screens move.
 *
 * @cssstate moving - A push, pop or swipe is running.
 * @cssstate popping - The current screen is being uncovered by a pop.
 *
 * @fires change - The user went back or forward (back button, swipe, key, browser) and `path` has changed. Not fired for changes from code.
 */
export class GlassNavStack extends GlassElement {
  static tagName = 'glass-nav-stack';

  static override styles = [navStackStyles];

  /** Push and pop slide without bounce; the swipe hands over to the same spring. */
  static motion: MotionMap = {
    enter: { token: 'spring.smooth' },
    exit: { token: 'spring.smooth' },
    drag: { token: 'spring.smooth' },
  };

  /** The names (`data-screen`) of the screens from the first to the current one. As an attribute: separated by spaces. Empty: the first child. */
  @property({
    converter: { fromAttribute: (value: string | null) => toPath(value) },
    hasChanged: (value: unknown, old: unknown) => toPath(value).join(' ') !== toPath(old).join(' '),
  })
  accessor path: readonly string[] = [];

  /** Runs a push or pop inside a document view transition, which the app styles, instead of the slide of the stack. */
  @property({ type: Boolean, attribute: 'view-transition' })
  accessor viewTransition = false;

  /**
   * Where a touch or pen may start the back swipe: `content` (default, as on iOS) or `edge`, the strip of 20 px at the leading edge. In
   * the content, what has a sideways drag of its own keeps it (swipe actions, sliders, carousels, text fields). A mouse always
   * starts at the edge, so that it can select text.
   */
  @property({ reflect: true, attribute: 'back-swipe' })
  accessor backSwipe: GlassNavBackSwipe = 'content';

  readonly #motion = new MotionController(this);

  readonly #stack = new NavigationStack(this, {
    // The name of the first screen is not known yet, and it cannot be popped, so its key is never read.
    root: { key: 'root' },
    events: false,
    swipeFrom: () => (this.backSwipe === 'edge' ? 'edge' : 'content'),
    viewTransition: (change) => this.#usesViewTransition(change),
    onNavigate: (change) => this.#onNavigate(change),
    onBackSwipe: (progress, phase, velocity) => this.#onBackSwipe(progress, phase, velocity),
  });

  readonly #bars = new Set<StackBar>();
  /** The options of a push, by its place in the path, until the step is made. */
  readonly #pushes = new Map<number, GlassNavPushOptions>();
  /** The screen that shows now. */
  #shown: HTMLElement | undefined;
  #running: Running | undefined;
  /** A finger holds the screens. */
  #dragging = false;
  #syncing: Promise<void> | undefined;
  /** The starting path has been put in place: from now on steps animate and write history. */
  #started = false;
  /** The next steps only bring the stack closer to the path: they show nothing. */
  #silent = false;
  /** The user moved the stack: `change` fires when the screens are at rest. */
  #changePending = false;
  /** The screens the stack made inert, with the `inert` the app had set. */
  readonly #inert = new Map<HTMLElement, boolean>();
  /** What had the focus in a screen when it was covered. */
  readonly #focused = new WeakMap<HTMLElement, HTMLElement>();

  // --- public API ---

  /**
   * Pushes the screen with this `data-screen` name. Resolves when it is the current screen (its slide may still run). An app that adds
   * the screen itself does so before this call.
   */
  async push(name: string, options: GlassNavPushOptions = {}): Promise<void> {
    const path = this.#target();
    this.#pushes.set(path.length, options);
    this.path = [...path, name];
    await this.#synced();
  }

  /** Goes back one screen. Resolves with `false` on the first screen, and when the app refused the navigation. */
  async pop(): Promise<boolean> {
    const path = this.#target();
    if (path.length < 2) return false;
    this.path = path.slice(0, -1);
    await this.#synced();
    return this.#names().length < path.length;
  }

  async #synced(): Promise<void> {
    await this.updateComplete;
    await this.#syncing;
  }

  // --- used by glass-nav-bar ---

  /** @internal A bar in one of the screens. Returns the function that removes it. */
  _addBar(bar: StackBar): () => void {
    this.#bars.add(bar);
    return () => this.#bars.delete(bar);
  }

  /** @internal Whether there is a screen below the one this bar is in. `undefined` for a screen that is not in the path. */
  _hasBack(bar: StackBar): boolean | undefined {
    const screen = this.#screenOf(bar);
    const index = screen ? this.#names().findIndex((name, position) => this.#screen(name, position) === screen) : -1;
    return index < 0 ? undefined : index > 0;
  }

  /** The screen an element is in, also through shadow roots. */
  #screenOf(element: Node): Node | undefined {
    let node: Node | null = element;
    while (node && node.parentNode !== this) node = composedParent(node);
    return node ?? undefined;
  }

  /** @internal The user pressed the back button of a bar. */
  _back(bar: StackBar): void {
    // A double click on the button is one step back: the browser answers a little later, or the screen is already on its way out.
    if (this.#backing || this.#screenOf(bar) !== this.#current()) return;
    this.#backing = true;
    this.#stack
      .pop({ trigger: 'button' })
      // The app may refuse the traversal (unsaved changes): then nothing changes.
      .catch(() => undefined)
      .finally(() => {
        this.#backing = false;
      });
  }

  #backing = false;

  // --- names and screens ---

  #screens(): HTMLElement[] {
    return [...this.children].filter((child): child is HTMLElement => child instanceof HTMLElement);
  }

  /** The screen with a name. The first screen may have none: then it is the first child. */
  #screen(name: string | undefined, position: number): HTMLElement | undefined {
    const screens = this.#screens();
    if (position === 0 && !name) return screens[0];
    return screens.find((screen) => screen.dataset.screen === name);
  }

  /** The path that is asked for: `path`, or only the first screen. */
  #target(): readonly string[] {
    const path = toPath(this.path);
    return path.length > 0 ? path : [this.#screens()[0]?.dataset.screen ?? ''];
  }

  /** The path the stack is at. */
  #names(): string[] {
    return [this.#target()[0]!, ...this.#stack.entries.slice(1).map((entry) => entry.key)];
  }

  /** The deepest screen of the path that is there: the app may add a screen later than its name. */
  #current(): HTMLElement | undefined {
    const names = this.#names();
    for (let index = names.length - 1; index >= 0; index -= 1) {
      const screen = this.#screen(names[index], index);
      if (screen) return screen;
    }
    return undefined;
  }

  // --- bringing the stack to the path ---

  /** Makes the steps from where the stack is to `path`. Only the last one is shown. */
  #sync(): void {
    if (this.#syncing || !this.isConnected) return;
    this.#syncing = this.#runSync()
      .catch((error: unknown) => {
        devWarn(`<glass-nav-stack> could not move to its path: ${String(error)}`);
        // The step was refused: `path` says again where the stack is.
        this.path = this.#names();
      })
      .finally(() => {
        this.#syncing = undefined;
        this.#silent = false;
        this.#started = true;
        if (!this.#running) this.#layout();
      });
  }

  async #runSync(): Promise<void> {
    const options = { history: this.#started };
    for (;;) {
      // A step of the user that is still under way changes the path first.
      await this.#stack.settled;
      if (!this.isConnected) return;
      const want = this.#target();
      const have = this.#names();
      let same = 1;
      while (same < have.length && have[same] === want[same]) same += 1;
      const pop = same < have.length;
      if (!pop && same >= want.length) return;
      this.#silent = !this.#started || (pop ? have.length - 1 !== want.length || same < want.length : same + 1 !== want.length);
      if (pop) await this.#stack.pop(options);
      else {
        const details = this.#pushes.get(same) ?? {};
        this.#pushes.delete(same);
        await this.#stack.push({ ...details, key: want[same]! }, options);
      }
    }
  }

  #onNavigate(change: NavigationChange): void {
    const byUser = change.trigger !== 'api';
    if (byUser) {
      // The swipe already moves the screens: `change` waits for it as well.
      this.path = this.#names();
      this.#changePending = true;
      if (this.#running?.swipe && !this.#dragging && change.trigger === 'swipe') return;
    } else if (this.#silent) return;
    this.#show(change);
  }

  // --- showing ---

  #usesViewTransition(change: NavigationChange): boolean {
    return this.viewTransition && change.trigger !== 'swipe' && !(this.#silent && change.trigger === 'api');
  }

  /** Shows the current screen: with a slide, or at once inside a view transition or without motion. */
  #show(change: NavigationChange): void {
    // A step during a slide ends that slide at once and starts from the screen it brought in.
    const interrupted = this.#stop();
    let outgoing = this.#shown;
    if (interrupted?.swipe) {
      // A swipe that was still settling: the screen it uncovered is the one that goes now.
      const position = change.direction === 'push' ? change.depth - 2 : change.depth;
      outgoing = this.#screen(position === 0 ? this.#target()[0] : change.from.key, position) ?? outgoing;
    }
    const incoming = this.#current();
    const drawn = this.#usesViewTransition(change) && 'startViewTransition' in document;
    if (!incoming || !outgoing || incoming === outgoing || !this.contains(outgoing) || drawn || change.transition === 'none') {
      this.#rest();
      return;
    }
    const push = change.direction === 'push';
    if (push) this.#rememberFocus(outgoing);
    const moveFocus = this.#ownsFocus();
    this.#shown = incoming;
    this.#place(push ? { current: incoming, under: outgoing } : { current: incoming, over: outgoing });
    this.setCustomState('popping', !push);
    if (moveFocus) void this.#focusScreen(incoming, !push);

    const run = this.#start(false);
    const side = this.#side();
    const width = this.offsetWidth;
    const dim = this.#dim();
    const covered = -side * width * PARALLAX;
    // The opacity is named for the screen that must stay solid under Reduce Motion, where the other one fades.
    const steps = push
      ? [
          this.#motion.run('enter', { x: 0 }, { target: incoming, from: { x: side * width } }),
          this.#motion.run('exit', { x: covered, opacity: 1 }, { target: outgoing, from: { x: 0 } }),
          this.#motion.run('enter', { opacity: DIM }, { target: dim, from: { opacity: 0 } }),
        ]
      : [
          this.#motion.run('exit', { x: side * width }, { target: outgoing, from: { x: 0 } }),
          this.#motion.run('enter', { x: 0, opacity: 1 }, { target: incoming, from: { x: covered } }),
          this.#motion.run('exit', { opacity: 0 }, { target: dim, from: { opacity: DIM } }),
        ];
    void Promise.all(steps).then(() => this.#finish(run));
  }

  /** The side new screens come from: 1 for the right, -1 for the left (right-to-left text). */
  #side(): 1 | -1 {
    return resolveDirection(this) === 'rtl' ? -1 : 1;
  }

  #dim(): HTMLElement {
    return this.renderRoot.querySelector<HTMLElement>('.dim')!;
  }

  #start(swipe: boolean): Running {
    const run: Running = { swipe };
    this.#running = run;
    this.setCustomState('moving', true);
    return run;
  }

  /** Ends the running move at once (`run` left out), or when `run` is still the one that is running. */
  #finish(run: Running | undefined = this.#running): void {
    if (!run || run !== this.#running) return;
    this.#stop();
    this.#rest();
  }

  /** Stops the running move and puts the screens straight, without deciding which one shows. Returns the move it stopped. */
  #stop(): Running | undefined {
    const run = this.#running;
    if (!run) return undefined;
    this.#running = undefined;
    this.setCustomState('moving', false);
    this.setCustomState('popping', false);
    for (const screen of this.#screens()) if (screen.hasAttribute(PLACE)) this.#motion.track({ x: 0, opacity: 1 }, { target: screen });
    this.#motion.track({ opacity: 0 }, { target: this.#dim() });
    return run;
  }

  /** Nothing moves: only the current screen shows, and a change by the user is reported. */
  #rest(): void {
    const before = this.#shown;
    const screen = this.#current();
    const moveFocus = this.#started && before !== undefined && before !== screen && this.#ownsFocus();
    if (before && moveFocus) this.#rememberFocus(before);
    this.#layout();
    if (screen && moveFocus) void this.#focusScreen(screen, true);
    if (!this.#changePending) return;
    this.#changePending = false;
    this.dispatchEvent(new Event('change', { bubbles: true }));
  }

  #layout(): void {
    const current = this.#current();
    this.#shown = current;
    this.#place({ current });
  }

  /** Puts every screen in its place. Only the current one takes part in the page; the rest is inert. */
  #place(places: { current?: HTMLElement; under?: HTMLElement; over?: HTMLElement }): void {
    for (const screen of this.#screens()) {
      const place = screen === places.current ? 'current' : screen === places.under ? 'under' : screen === places.over ? 'over' : null;
      if (place) screen.setAttribute(PLACE, place);
      else screen.removeAttribute(PLACE);
      if (place === 'current') {
        if (this.#inert.has(screen)) screen.inert = this.#inert.get(screen)!;
        this.#inert.delete(screen);
      } else {
        if (!this.#inert.has(screen)) this.#inert.set(screen, screen.inert);
        screen.inert = true;
      }
    }
    for (const bar of this.#bars) bar._stackChanged();
  }

  // --- focus ---

  /** The focus is in the stack, or nowhere (a click on a button does not focus it in Safari). */
  #ownsFocus(): boolean {
    if (document.activeElement === null || document.activeElement === document.body) return true;
    return this.matches(':focus-within');
  }

  #rememberFocus(screen: HTMLElement): void {
    const active = (this.getRootNode() as Document | ShadowRoot).activeElement;
    if (active instanceof HTMLElement && active !== screen && screen.contains(active)) this.#focused.set(screen, active);
  }

  async #focusScreen(screen: HTMLElement, back: boolean): Promise<void> {
    const before = this.#focused.get(screen);
    this.#focused.delete(screen);
    if (back && before && screen.contains(before)) {
      before.focus({ preventScroll: true });
      if (screen.matches(':focus-within')) return;
    }
    // The bar shows its back button one update after the stack told it.
    const bar = [...this.#bars].find((candidate) => screen.contains(candidate)) as (StackBar & { updateComplete: Promise<unknown> }) | undefined;
    await bar?.updateComplete;
    if (this.#shown !== screen || !this.#ownsFocus() || screen.matches(':focus-within')) return;
    screen.querySelector<HTMLElement>('[autofocus]')?.focus({ preventScroll: true });
    if (!screen.matches(':focus-within')) bar?.focus({ preventScroll: true });
    if (screen.matches(':focus-within')) return;
    if (!screen.hasAttribute('tabindex')) screen.tabIndex = -1;
    screen.focus({ preventScroll: true });
  }

  // --- back swipe ---

  #onBackSwipe(progress: number, phase: 'move' | 'end' | 'cancel', velocity: number): void {
    if (phase === 'move' && !(this.#dragging && this.#running?.swipe)) {
      // A new swipe also ends one that is still settling.
      this.#finish();
      this.#start(true);
      this.#dragging = true;
    }
    if (!this.#dragging) return;
    if (phase !== 'move') this.#dragging = false;
    const run = this.#running;
    if (!run?.swipe) return;
    const top = this.#shown;
    const names = this.#names();
    const under = this.#screen(names[names.length - 2], names.length - 2);
    if (!top) return;
    const side = this.#side();
    const width = this.offsetWidth;
    const covered = -side * width * PARALLAX;
    if (phase === 'move') {
      if (under && !under.hasAttribute(PLACE)) this.#place({ current: top, under });
      this.#motion.track({ x: side * width * progress }, { target: top });
      if (under) this.#motion.track({ x: covered * (1 - progress) }, { target: under });
      this.#motion.track({ opacity: DIM * (1 - progress) }, { target: this.#dim() });
      return;
    }
    const back = phase === 'end';
    const steps: Promise<unknown>[] = [
      this.#motion.release({ x: back ? side * width : 0 }, { x: velocity }, { target: top }),
      this.#motion.release({ opacity: back ? 0 : DIM }, undefined, { target: this.#dim() }),
    ];
    if (under) steps.push(this.#motion.release({ x: back ? 0 : covered }, { x: velocity * PARALLAX }, { target: under }));
    // The pop is queued right after this call. If the browser refuses it, the stack still is at the top screen, and that comes back.
    if (back) steps.push(Promise.resolve().then(() => this.#stack.settled));
    void Promise.all(steps).then(() => this.#finish(run));
  }

  // --- lifecycle ---

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) this.#sync();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    if (this.#running) this.#finish();
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (!Array.isArray(this.path)) this.path = toPath(this.path);
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (changed.has('path')) this.#sync();
  }

  protected override firstUpdated(changed: PropertyValues): void {
    super.firstUpdated(changed);
    this.#sync();
  }

  readonly #onSlotChange = (): void => {
    const names = this.#screens().map((screen) => screen.dataset.screen);
    if (names.slice(1).some((name) => !name)) devWarn('<glass-nav-stack> has a screen without a name. Give every child a data-screen attribute, so that the path can refer to it.');
    // A screen that came or went. While screens move, the places stay as they are until they are at rest.
    if (!this.#running) this.#layout();
  };

  protected override render(): TemplateResult {
    return html`<slot @slotchange=${this.#onSlotChange}></slot>
      <div class="dim" part="dim" aria-hidden="true"></div>`;
  }
}
