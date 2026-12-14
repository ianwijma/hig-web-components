import { css, html, type TemplateResult } from 'lit';
import { property } from 'lit/decorators.js';
import { GlassElement } from '../../packages/core/src/glass-element';
import { DragTracker } from '../../packages/core/src/gestures/drag-tracker';
import { fling } from '../../packages/core/src/gestures/fling';
import { dragKeyDelta, swipeKeyDirection } from '../../packages/core/src/gestures/keyboard';
import { rubberBandClamp } from '../../packages/core/src/gestures/rubber-band';
import { recogniseSwipe, type SwipeDirection } from '../../packages/core/src/gestures/swipe';
import { passesThreshold } from '../../packages/core/src/gestures/thresholds';
import type { MotionMap } from '../../packages/core/src/motion/motion-map';
import { MotionController } from '../../packages/core/src/motion/motion-controller';

/** Width of the track in px. */
const TRACK = 240;
/** The knob moves from 0 to this x. */
const MAX_X = 200;
/** Distance between two pages of the swipe mode, in px. Pages 0 to 2 sit at x = 0, 100 and 200. */
const PAGE_WIDTH = 100;
const LAST_PAGE = 2;

/**
 * Test element of the drag and gesture helpers (G16a). It lives outside `src`, so it never ships.
 *
 * A track with a knob. The knob is the animated target of the motion controller and also the element
 * the drag tracker listens on, so touch-action lands on the knob. It follows the finger 1:1 between 0 and
 * 200 px (with a rubber band past the ends) and settles with the velocity of the release.
 *
 * - `drag`: a release commits to the other end when it passes 100 px or is fast enough, else it goes back.
 * - `swipe`: a swipe to the left or right changes the page (0 to 2, 100 px apart), else the knob goes back.
 *
 * Arrow keys do the same without a pointer (D: P11): in `drag` mode they move by 10 px (50 px with Shift),
 * in `swipe` mode they change the page. The fields `lastRelease`, `lastSwipe`, `page` and `events` record what
 * happened, as test aids.
 *
 * @tagname glass-drag-test
 * @attr {string} gesture - `drag` (default) or `swipe`.
 * @csspart track - The track.
 * @csspart knob - The knob.
 */
export class GlassDragTest extends GlassElement {
  static tagName = 'glass-drag-test';

  static motion: MotionMap = { drag: { token: 'spring.bouncy' } };

  static override styles = css`
    :host {
      display: block;
      padding: var(--glass-space-content);
      background: var(--glass-color-background);
      color: var(--glass-color-label);
    }
    .track {
      position: relative;
      box-sizing: border-box;
      inline-size: 240px;
      block-size: 40px;
      border-radius: var(--glass-radius-capsule);
      background: var(--glass-color-background-secondary);
    }
    .knob {
      position: absolute;
      inset-block-start: 0;
      inset-inline-start: 0;
      inline-size: 40px;
      block-size: 40px;
      box-sizing: border-box;
      border-radius: var(--glass-radius-capsule);
      background: var(--glass-color-accent);
      cursor: grab;
    }
    .knob:focus-visible {
      outline: var(--glass-width-focus-ring) solid var(--glass-color-accent);
      outline-offset: 2px;
    }
  `;

  readonly motion = new MotionController(this);

  /** The mode: `drag` or `swipe`. */
  @property({ reflect: true })
  accessor gesture: 'drag' | 'swipe' = 'drag';

  /** Test aid: where the last release went and how fast it started, in px and px/s. */
  lastRelease: { to: number; velocity: number } | null = null;

  /** Test aid: the last swipe the recogniser found (swipe mode), `null` when the last release was none. */
  lastSwipe: SwipeDirection | null = null;

  /** Test aid: the current page of the swipe mode. */
  page = 0;

  /** Test aid: `start`, `end` and `cancel` in the order they happened. */
  events: string[] = [];

  #origin = 0;

  readonly drag = new DragTracker(this, {
    axis: 'x',
    target: () => this.renderRoot?.querySelector<HTMLElement>('.knob'),
    onStart: () => {
      this.#origin = this.motion.current('x', this.knob) ?? 0;
      this.events.push('start');
    },
    onMove: (state) => {
      this.motion.track({ x: rubberBandClamp(this.#origin + state.dx, 0, MAX_X, TRACK) }, { target: this.knob });
      this.requestUpdate();
    },
    onEnd: (state) => {
      this.events.push('end');
      const moved = (this.motion.current('x', this.knob) ?? 0) - this.#origin;
      if (this.gesture === 'swipe') {
        const direction = recogniseSwipe({ dx: state.dx, dy: 0, vx: state.vx, vy: 0 }, { axis: 'x' });
        this.lastSwipe = direction;
        this.#goTo(this.#pageAfter(direction), state.vx);
        return;
      }
      const commits = passesThreshold(moved, state.vx, { distance: PAGE_WIDTH });
      const direction = moved !== 0 ? Math.sign(moved) : Math.sign(state.vx);
      const to = commits ? (direction > 0 ? MAX_X : 0) : this.#origin < MAX_X / 2 ? 0 : MAX_X;
      this.#release(to, state.vx);
    },
    onCancel: () => {
      this.events.push('cancel');
      this.#release(this.#origin, 0);
    },
  });

  /** The knob, the animated element. Only there after the first render. */
  get knob(): HTMLElement {
    return this.renderRoot.querySelector<HTMLElement>('.knob')!;
  }

  /** The page after a swipe in a direction, kept inside 0 to 2. */
  #pageAfter(direction: SwipeDirection | null): number {
    const step = direction === 'right' ? 1 : direction === 'left' ? -1 : 0;
    return Math.max(0, Math.min(LAST_PAGE, this.page + step));
  }

  /** Swipe mode: shows a page. */
  #goTo(page: number, velocity: number): void {
    this.page = page;
    this.#release(page * PAGE_WIDTH, velocity);
  }

  /** Springs the knob to `to` with a velocity and records it. */
  #release(to: number, velocity: number): void {
    const { done } = fling(this.motion, { channel: 'x', velocity, to, snapPoints: [0, MAX_X], target: this.knob });
    this.lastRelease = { to, velocity };
    void done.then(() => this.requestUpdate());
    this.requestUpdate();
  }

  #onKeydown(event: KeyboardEvent): void {
    if (this.gesture === 'swipe') {
      const direction = swipeKeyDirection(event, { axis: 'x' });
      if (!direction) return;
      event.preventDefault();
      this.lastSwipe = direction;
      this.#goTo(this.#pageAfter(direction), 0);
      return;
    }
    const delta = dragKeyDelta(event, { axis: 'x' });
    if (!delta) return;
    event.preventDefault();
    const current = this.motion.current('x', this.knob) ?? 0;
    this.#release(Math.max(0, Math.min(MAX_X, current + delta.x)), 0);
  }

  protected override render(): TemplateResult {
    const now = this.gesture === 'swipe' ? this.page : Math.round(this.renderRoot.querySelector('.knob') ? (this.motion.current('x', this.knob) ?? 0) : 0);
    return html`<div class="track" part="track">
      <div
        class="knob"
        part="knob"
        role="slider"
        tabindex="0"
        aria-label=${this.gesture === 'swipe' ? 'Page' : 'Position'}
        aria-valuemin="0"
        aria-valuemax=${this.gesture === 'swipe' ? LAST_PAGE : MAX_X}
        aria-valuenow=${now}
        @keydown=${(event: KeyboardEvent) => this.#onKeydown(event)}
      ></div>
    </div>`;
  }
}
