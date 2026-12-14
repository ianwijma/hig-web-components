// Pure helpers of G16a. No browser needed.
import { describe, expect, test } from 'bun:test';
import { flingTarget } from '../../packages/core/src/gestures/fling';
import { dragKeyDelta, swipeKeyDirection } from '../../packages/core/src/gestures/keyboard';
import { RUBBER_BAND_COEFFICIENT, rubberBand, rubberBandClamp } from '../../packages/core/src/gestures/rubber-band';
import { recogniseSwipe } from '../../packages/core/src/gestures/swipe';
import { DECELERATION_RATE, DEFAULT_COMMIT_VELOCITY, passesThreshold, project } from '../../packages/core/src/gestures/thresholds';
import { VELOCITY_WINDOW_MS, VelocityTracker } from '../../packages/core/src/gestures/velocity';

describe('VelocityTracker', () => {
  test('a constant 500 px/s reads as about 500', () => {
    const tracker = new VelocityTracker();
    for (let t = 0; t <= 80; t += 10) tracker.add(t, t * 0.5, -t * 0.25);
    const { x, y } = tracker.velocity();
    expect(x).toBeCloseTo(500, 3);
    expect(y).toBeCloseTo(-250, 3);
  });

  test('a finger that stopped before the up sample lowers the velocity', () => {
    const moving = new VelocityTracker();
    const stopped = new VelocityTracker();
    for (let t = 0; t <= 50; t += 10) {
      moving.add(t, t, 0);
      stopped.add(t, t, 0);
    }
    stopped.add(60, 50, 0);
    stopped.add(80, 50, 0);
    stopped.add(100, 50, 0);
    expect(stopped.velocity().x).toBeLessThan(moving.velocity().x);
  });

  test('samples older than the window are dropped', () => {
    const tracker = new VelocityTracker();
    tracker.add(0, 0, 0);
    tracker.add(10, 1000, 0); // very fast, then slow
    for (let t = 200; t <= 260; t += 10) tracker.add(t, 2000 + (t - 200) * 0.1, 0);
    expect(VELOCITY_WINDOW_MS).toBe(100);
    expect(tracker.velocity().x).toBeCloseTo(100, 3);
  });

  test('fewer than two samples, or no time span, is zero', () => {
    const tracker = new VelocityTracker();
    expect(tracker.velocity()).toEqual({ x: 0, y: 0 });
    tracker.add(5, 10, 10);
    expect(tracker.velocity()).toEqual({ x: 0, y: 0 });
    tracker.add(5, 50, 50);
    expect(tracker.velocity()).toEqual({ x: 0, y: 0 });
  });

  test('non-finite input is ignored and reset forgets', () => {
    const tracker = new VelocityTracker();
    tracker.add(0, 0, 0);
    tracker.add(Number.NaN, 5, 5);
    tracker.add(10, Number.POSITIVE_INFINITY, 5);
    tracker.add(10, 10, 0);
    expect(tracker.velocity().x).toBeCloseTo(1000, 3);
    tracker.reset();
    expect(tracker.velocity()).toEqual({ x: 0, y: 0 });
  });

  test('each axis is clamped to 10000 px/s', () => {
    const tracker = new VelocityTracker();
    tracker.add(0, 0, 0);
    tracker.add(1, 100, -100);
    expect(tracker.velocity()).toEqual({ x: 10000, y: -10000 });
  });
});

describe('rubberBand', () => {
  test('is zero at zero and for a bad dimension', () => {
    expect(rubberBand(0, 240)).toBe(0);
    expect(rubberBand(50, 0)).toBe(0);
    expect(rubberBand(50, -5)).toBe(0);
    expect(rubberBand(50, Number.NaN)).toBe(0);
    expect(rubberBand(Number.NaN, 240)).toBe(0);
  });

  test('follows the formula', () => {
    expect(RUBBER_BAND_COEFFICIENT).toBe(0.55);
    expect(rubberBand(100, 240)).toBeCloseTo((1 - 1 / ((100 * 0.55) / 240 + 1)) * 240, 10);
  });

  test('grows with the overshoot, stays below it and below the dimension', () => {
    let previous = 0;
    for (const overshoot of [1, 10, 50, 100, 400, 5000, 1e6]) {
      const value = rubberBand(overshoot, 240);
      expect(value).toBeGreaterThan(previous);
      expect(value).toBeLessThan(overshoot);
      expect(value).toBeLessThan(240);
      previous = value;
    }
  });

  test('keeps the sign', () => {
    expect(rubberBand(-80, 240)).toBe(-rubberBand(80, 240));
  });

  test('a smaller coefficient is stiffer', () => {
    expect(rubberBand(100, 240, 0.2)).toBeLessThan(rubberBand(100, 240));
  });
});

describe('rubberBandClamp', () => {
  test('inside the range the value is unchanged, edges included', () => {
    expect(rubberBandClamp(0, 0, 200, 240)).toBe(0);
    expect(rubberBandClamp(123.4, 0, 200, 240)).toBe(123.4);
    expect(rubberBandClamp(200, 0, 200, 240)).toBe(200);
  });

  test('past an edge it stretches with resistance', () => {
    expect(rubberBandClamp(300, 0, 200, 240)).toBeCloseTo(200 + rubberBand(100, 240), 10);
    expect(rubberBandClamp(-60, 0, 200, 240)).toBeCloseTo(-rubberBand(60, 240), 10);
    expect(rubberBandClamp(300, 0, 200, 240)).toBeLessThan(300);
  });
});

describe('project and passesThreshold', () => {
  test('project adds the distance the flick still travels', () => {
    expect(project(100, 0)).toBe(100);
    expect(DECELERATION_RATE).toBe(0.998);
    expect(project(0, 1000)).toBeCloseTo((1 * 0.998) / 0.002, 8);
    expect(project(0, -1000)).toBeCloseTo(-499, 8);
    expect(project(0, 1000, 0.99)).toBeCloseTo(99, 8);
  });

  test('distance alone commits', () => {
    expect(passesThreshold(100, 0, { distance: 100 })).toBe(true);
    expect(passesThreshold(-120, 0, { distance: 100 })).toBe(true);
    expect(passesThreshold(99, 0, { distance: 100 })).toBe(false);
  });

  test('velocity in the direction of the distance commits', () => {
    expect(DEFAULT_COMMIT_VELOCITY).toBe(300);
    expect(passesThreshold(20, 300, { distance: 100 })).toBe(true);
    expect(passesThreshold(-20, -400, { distance: 100 })).toBe(true);
    expect(passesThreshold(20, 299, { distance: 100 })).toBe(false);
    expect(passesThreshold(0, 500, { distance: 100 })).toBe(true);
    expect(passesThreshold(20, 500, { distance: 100, velocity: 600 })).toBe(false);
  });

  test('velocity against the distance never commits', () => {
    expect(passesThreshold(20, -5000, { distance: 100 })).toBe(false);
    expect(passesThreshold(-20, 5000, { distance: 100 })).toBe(false);
  });
});

describe('recogniseSwipe', () => {
  test('finds each direction', () => {
    expect(recogniseSwipe({ dx: 80, dy: 5, vx: 900, vy: 10 })).toBe('right');
    expect(recogniseSwipe({ dx: -80, dy: 5, vx: -900, vy: 10 })).toBe('left');
    expect(recogniseSwipe({ dx: 5, dy: 80, vx: 10, vy: 900 })).toBe('down');
    expect(recogniseSwipe({ dx: 5, dy: -80, vx: 10, vy: -900 })).toBe('up');
  });

  test('too short, too slow, or against the velocity is no swipe', () => {
    expect(recogniseSwipe({ dx: 20, dy: 0, vx: 900, vy: 0 })).toBeNull();
    expect(recogniseSwipe({ dx: 80, dy: 0, vx: 100, vy: 0 })).toBeNull();
    expect(recogniseSwipe({ dx: 80, dy: 0, vx: -900, vy: 0 })).toBeNull();
    expect(recogniseSwipe({ dx: 80, dy: 0, vx: 500, vy: 0 }, { minVelocity: 600 })).toBeNull();
    expect(recogniseSwipe({ dx: 50, dy: 0, vx: 500, vy: 0 }, { minDistance: 60 })).toBeNull();
  });

  test('the dominant axis wins', () => {
    expect(recogniseSwipe({ dx: 40, dy: 90, vx: 900, vy: 900 })).toBe('down');
    expect(recogniseSwipe({ dx: 90, dy: 40, vx: 900, vy: 900 })).toBe('right');
  });

  test('the axis option restricts the result', () => {
    expect(recogniseSwipe({ dx: 5, dy: 80, vx: 10, vy: 900 }, { axis: 'x' })).toBeNull();
    expect(recogniseSwipe({ dx: 80, dy: 5, vx: 900, vy: 10 }, { axis: 'y' })).toBeNull();
    expect(recogniseSwipe({ dx: 80, dy: 90, vx: 900, vy: 900 }, { axis: 'x' })).toBe('right');
    expect(recogniseSwipe({ dx: 90, dy: -80, vx: 900, vy: -900 }, { axis: 'y' })).toBe('up');
  });
});

describe('flingTarget', () => {
  test('snaps to the point nearest to the projected position', () => {
    expect(flingTarget(10, 0, { snapPoints: [0, 200] })).toBe(0);
    expect(flingTarget(10, 600, { snapPoints: [0, 200] })).toBe(200); // projects to about 309
    expect(flingTarget(190, -600, { snapPoints: [0, 200] })).toBe(0);
  });

  test('without snap points it clamps', () => {
    expect(flingTarget(10, 1000, { min: 0, max: 200 })).toBe(200);
    expect(flingTarget(10, -1000, { min: 0, max: 200 })).toBe(0);
    expect(flingTarget(10, 100, { min: 0, max: 200 })).toBeCloseTo(10 + 0.1 * 499, 8);
    expect(flingTarget(10, 1000)).toBeCloseTo(10 + 499, 8);
  });
});

describe('keyboard helpers', () => {
  const key = (name: string, extra: Partial<KeyboardEvent> = {}) => ({
    key: name,
    shiftKey: false,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    ...extra,
  });

  test('dragKeyDelta maps arrows to steps', () => {
    expect(dragKeyDelta(key('ArrowRight'))).toEqual({ x: 10, y: 0 });
    expect(dragKeyDelta(key('ArrowLeft'))).toEqual({ x: -10, y: 0 });
    expect(dragKeyDelta(key('ArrowDown'))).toEqual({ x: 0, y: 10 });
    expect(dragKeyDelta(key('ArrowUp'))).toEqual({ x: 0, y: -10 });
  });

  test('dragKeyDelta: Shift is the large step, options change the sizes', () => {
    expect(dragKeyDelta(key('ArrowRight', { shiftKey: true }))).toEqual({ x: 50, y: 0 });
    expect(dragKeyDelta(key('ArrowLeft'), { step: 4, largeStep: 20 })).toEqual({ x: -4, y: 0 });
    expect(dragKeyDelta(key('ArrowLeft', { shiftKey: true }), { step: 4, largeStep: 20 })).toEqual({ x: -20, y: 0 });
  });

  test('dragKeyDelta: other keys, modifiers and the axis give null', () => {
    expect(dragKeyDelta(key('a'))).toBeNull();
    expect(dragKeyDelta(key('ArrowRight', { ctrlKey: true }))).toBeNull();
    expect(dragKeyDelta(key('ArrowRight', { metaKey: true }))).toBeNull();
    expect(dragKeyDelta(key('ArrowRight', { altKey: true }))).toBeNull();
    expect(dragKeyDelta(key('ArrowUp'), { axis: 'x' })).toBeNull();
    expect(dragKeyDelta(key('ArrowRight'), { axis: 'y' })).toBeNull();
    expect(dragKeyDelta(key('ArrowRight'), { axis: 'x' })).toEqual({ x: 10, y: 0 });
  });

  test('swipeKeyDirection maps arrows to physical directions', () => {
    expect(swipeKeyDirection(key('ArrowLeft'))).toBe('left');
    expect(swipeKeyDirection(key('ArrowRight'))).toBe('right');
    expect(swipeKeyDirection(key('ArrowUp'))).toBe('up');
    expect(swipeKeyDirection(key('ArrowDown'))).toBe('down');
  });

  test('swipeKeyDirection: axis, other keys and modifiers', () => {
    expect(swipeKeyDirection(key('ArrowUp'), { axis: 'x' })).toBeNull();
    expect(swipeKeyDirection(key('ArrowLeft'), { axis: 'y' })).toBeNull();
    expect(swipeKeyDirection(key('ArrowDown'), { axis: 'y' })).toBe('down');
    expect(swipeKeyDirection(key('Enter'))).toBeNull();
    expect(swipeKeyDirection(key('ArrowLeft', { metaKey: true }))).toBeNull();
    expect(swipeKeyDirection(key('ArrowLeft', { altKey: true }))).toBeNull();
    expect(swipeKeyDirection(key('ArrowLeft', { ctrlKey: true }))).toBeNull();
  });
});
