// Unit tests for the spring solver and the motion token generator. No browser needed.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import {
  dampingRatio,
  linearEasing,
  settleTime,
  Spring,
  springValue,
  toPhysical,
  withoutBounce,
  type SpringToken,
} from '../../packages/core/src/motion/spring';
import { MOTION_TOKENS } from '../../packages/core/src/tokens/motion';
import {
  computeMotionData,
  generateMotionCss,
  generateMotionModule,
  generateTokenStylesheet,
} from '../../packages/core/src/tokens/generate';
import { MOTION_TOKEN_DATA } from '../../packages/core/src/tokens/motion.generated';

const smooth: SpringToken = { duration: 0.5, bounce: 0 };
const snappy: SpringToken = { duration: 0.5, bounce: 0.15 };
const bouncy: SpringToken = { duration: 0.5, bounce: 0.3 };
const overdamped: SpringToken = { duration: 0.5, bounce: -0.5 };

test('duration + bounce converts to physical values (doc 02 section 2.1)', () => {
  for (const [token, damping] of [
    [smooth, 25.1],
    [snappy, 21.4],
    [bouncy, 17.6],
  ] as const) {
    const p = toPhysical(token);
    expect(p.mass).toBe(1);
    expect(p.stiffness).toBeCloseTo(157.9, 1);
    expect(p.damping).toBeCloseTo(damping, 1);
  }
  const over = toPhysical(overdamped);
  expect(over.damping).toBeCloseTo((4 * Math.PI) / (0.5 * 0.5), 6);
});

test('damping ratio: 1 critical, below 1 bouncy, above 1 overdamped', () => {
  expect(dampingRatio(smooth)).toBeCloseTo(1, 9);
  expect(dampingRatio(snappy)).toBeCloseTo(0.85, 9);
  expect(dampingRatio(bouncy)).toBeCloseTo(0.7, 9);
  expect(dampingRatio(overdamped)).toBeCloseTo(2, 9);
});

test('settle times match Apple (epsilon 0.001)', () => {
  expect(settleTime(smooth)).toBeCloseTo(0.735, 2);
  expect(settleTime(snappy)).toBeCloseTo(0.697, 2);
  expect(settleTime(bouncy)).toBeCloseTo(0.819, 2);
});

test('all three regimes start at from and end at to', () => {
  for (const token of [smooth, bouncy, overdamped]) {
    expect(springValue(token, 0, 2, 10).value).toBe(2);
    expect(springValue(token, 5, 2, 10).value).toBeCloseTo(10, 6);
    expect(springValue(token, 5, 2, 10).velocity).toBeCloseTo(0, 4);
  }
});

test('under-damped overshoots, critical and over-damped do not', () => {
  const peak = (token: SpringToken) => {
    let max = 0;
    for (let t = 0; t < 2; t += 0.005) max = Math.max(max, springValue(token, t, 0, 1).value);
    return max;
  };
  expect(peak(bouncy)).toBeGreaterThan(1.02);
  expect(peak(smooth)).toBeLessThanOrEqual(1 + 1e-9);
  expect(peak(overdamped)).toBeLessThanOrEqual(1 + 1e-9);
});

test('velocity is the derivative of value (all regimes)', () => {
  for (const token of [smooth, bouncy, overdamped]) {
    const h = 1e-5;
    for (const t of [0.05, 0.2, 0.5]) {
      const a = springValue(token, t - h, 0, 1, 3);
      const b = springValue(token, t + h, 0, 1, 3);
      const mid = springValue(token, t, 0, 1, 3);
      expect((b.value - a.value) / (2 * h)).toBeCloseTo(mid.velocity, 3);
    }
  }
});

test('the initial velocity is honoured', () => {
  const state = springValue(bouncy, 1e-7, 0, 1, 5);
  expect(state.velocity).toBeCloseTo(5, 3);
});

test('a raw stiffness / damping / mass token works end to end', () => {
  const raw: SpringToken = { stiffness: 100, damping: 10, mass: 1 };
  expect(toPhysical(raw)).toEqual(raw);
  expect(dampingRatio(raw)).toBeCloseTo(0.5, 9);
  expect(springValue(raw, 10, 0, 1).value).toBeCloseTo(1, 6);
  expect(settleTime(raw)).toBeGreaterThan(0.5);
  const easing = linearEasing(raw);
  expect(easing.startsWith('linear(0, ')).toBe(true);
  expect(easing.endsWith(', 1)')).toBe(true);
  // The raw form equals the duration + bounce form it converts from.
  expect(linearEasing(toPhysical(bouncy))).toBe(linearEasing(bouncy));
});

test('linear() has 40 points, starts at 0, ends at 1, 4 decimals', () => {
  const easing = linearEasing(bouncy);
  const points = easing.slice('linear('.length, -1).split(', ');
  expect(points.length).toBe(40);
  expect(points[0]).toBe('0');
  expect(points[39]).toBe('1');
  for (const p of points) expect(p).toMatch(/^-?\d+(\.\d{1,4})?$/);
  expect(Math.max(...points.map(Number))).toBeGreaterThan(1);
  expect(linearEasing(smooth, 10).split(', ').length).toBe(10);
});

test('Reduce Motion: bounce is limited to 0', () => {
  expect(withoutBounce(bouncy)).toEqual({ duration: 0.5, bounce: 0 });
  expect(withoutBounce(overdamped)).toBe(overdamped);
  const raw = withoutBounce({ stiffness: 100, damping: 10, mass: 1 });
  expect(dampingRatio(raw)).toBeCloseTo(1, 9);
});

test('Spring runs to its target and snaps there at rest', () => {
  const s = new Spring(0, smooth, 100);
  let frames = 0;
  while (s.advance(1 / 60) && frames < 600) frames++;
  expect(frames).toBeLessThan(120);
  expect(s.value).toBe(100);
  expect(s.velocity).toBe(0);
  expect(s.atRest).toBe(true);
});

test('Spring caps a long frame at 1/30 s', () => {
  const a = new Spring(0, bouncy, 1);
  const b = new Spring(0, bouncy, 1);
  a.advance(5);
  b.advance(1 / 30);
  expect(a.value).toBe(b.value);
});

test('retarget keeps value and velocity continuous', () => {
  const s = new Spring(0, bouncy, 100);
  for (let i = 0; i < 12; i++) s.advance(1 / 60);
  const { value, velocity } = s;
  expect(velocity).toBeGreaterThan(0);
  s.retarget(-50);
  expect(s.value).toBe(value);
  expect(s.velocity).toBe(velocity);
  expect(s.target).toBe(-50);
  // The next tiny step still follows the old velocity.
  s.advance(1e-4);
  expect(s.value - value).toBeCloseTo(velocity * 1e-4, 3);
  // A new token can be handed over with a velocity.
  s.retarget(0, smooth, 7);
  expect(s.velocity).toBe(7);
  expect(s.physical.damping).toBeCloseTo(25.13, 1);
});

test('the motion tokens: presets and the fade', () => {
  expect(MOTION_TOKENS.map((t) => t.id)).toEqual(['spring.smooth', 'spring.snappy', 'spring.bouncy', 'fade']);
  const fade = MOTION_TOKENS.find((t) => t.id === 'fade')!;
  expect(dampingRatio(fade.spring)).toBeCloseTo(1, 9);
});

test('generated data: physical values, settle seconds and easing per token', () => {
  const data = computeMotionData();
  const bySnappy = data.find((d) => d.id === 'spring.snappy')!;
  expect(bySnappy.physical.stiffness).toBeCloseTo(157.9137, 3);
  expect(bySnappy.settle).toBeCloseTo(0.697, 2);
  expect(bySnappy.easing).toBe(linearEasing(snappy));
  expect(MOTION_TOKEN_DATA['spring.bouncy']!.settle).toBeCloseTo(0.819, 2);
  expect(MOTION_TOKEN_DATA['fade']!.easing).toStartWith('linear(0, ');
});

test('CSS: easing and duration (ms) per token, in the host and root sheets', () => {
  const css = generateMotionCss(':host');
  expect(css).toContain('--glass-motion-smooth-easing: linear(0, ');
  expect(css).toMatch(/--glass-motion-smooth-duration: 73\dms;/);
  expect(css).toMatch(/--glass-motion-snappy-duration: 69\dms;/);
  expect(css).toMatch(/--glass-motion-bouncy-duration: 8[12]\dms;/);
  expect(css).toContain('--glass-motion-fade-easing: ');
  const sheet = generateTokenStylesheet();
  expect(sheet).toContain(':where(:root) {\n  --glass-motion-smooth-easing');
});

test('invalid spring tokens throw a clear error, and so does the token build', () => {
  const bad: SpringToken[] = [
    { duration: 0, bounce: 0 },
    { duration: -1, bounce: 0 },
    { duration: Number.NaN, bounce: 0 },
    { duration: 0.5, bounce: 1 },
    { duration: 0.5, bounce: -1 },
    { duration: 0.5, bounce: Number.POSITIVE_INFINITY },
    { stiffness: 0, damping: 1, mass: 1 },
    { stiffness: 100, damping: 1, mass: 0 },
    { stiffness: 100, damping: -1, mass: 1 },
    { stiffness: 100, damping: Number.NaN, mass: 1 },
  ];
  for (const token of bad) {
    expect(() => toPhysical(token)).toThrow(/Invalid spring token/);
    expect(() => computeMotionData([{ id: 'fade', name: 'fade', spring: token }])).toThrow(/Invalid spring token/);
  }
  expect(() => toPhysical({ stiffness: 100, damping: 1, mass: 1 })).not.toThrow();
});

test('damping 0 is rejected: an undamped spring never rests', () => {
  expect(() => toPhysical({ stiffness: 100, damping: 0, mass: 1 })).toThrow(/damping must be greater than 0/);
  expect(() => new Spring(0, { stiffness: 100, damping: 0, mass: 1 }, 1)).toThrow(/Invalid spring token/);
});

/** Frames until the spring rests, or `limit`. */
function frames(spring: Spring, limit = 1200): number {
  let n = 0;
  while (spring.advance(1 / 60) && n < limit) n++;
  return n;
}

test('a release at the target with velocity rests about as fast as a short move', () => {
  const release = new Spring(0, smooth, 0);
  release.velocity = 600;
  const move = new Spring(0, smooth, 10);
  move.velocity = 600;
  const releaseFrames = frames(release);
  const moveFrames = frames(move);
  expect(releaseFrames).toBeLessThan(moveFrames * 1.4);
  expect(release.value).toBe(0);
});

test('non-finite inputs never keep a spring from resting', () => {
  const nanTarget = new Spring(5, smooth, Number.NaN);
  expect(nanTarget.target).toBe(5);
  expect(frames(nanTarget)).toBeLessThan(5);
  const infinityTarget = new Spring(5, smooth, Number.POSITIVE_INFINITY);
  expect(frames(infinityTarget)).toBeLessThan(5);
  expect(infinityTarget.value).toBe(5);
  const badVelocity = new Spring(0, smooth, 10);
  badVelocity.retarget(10, undefined, Number.NaN);
  expect(frames(badVelocity)).toBeLessThan(200);
  expect(badVelocity.value).toBe(10);
  const direct = new Spring(0, smooth, 10);
  direct.velocity = Number.POSITIVE_INFINITY;
  expect(frames(direct)).toBeLessThan(200);
  const retarget = new Spring(0, smooth, 10);
  retarget.retarget(Number.NaN);
  expect(frames(retarget)).toBeLessThan(5);
  expect(Number.isFinite(retarget.value)).toBe(true);
  const step = new Spring(0, smooth, 10);
  step.advance(Number.NaN);
  expect(step.value).toBe(0);
  expect(frames(step)).toBeLessThan(200);
  expect(step.value).toBe(10);
});

test('a clamped spring never crosses its target on a fast release', () => {
  const free = new Spring(30, { duration: 0.5, bounce: 0 }, 0);
  free.velocity = -1500;
  const clamped = new Spring(30, { duration: 0.5, bounce: 0 }, 0);
  clamped.velocity = -1500;
  clamped.clamp = true;
  let freeLow = 0;
  let clampedLow = 0;
  for (let i = 0; i < 300; i++) {
    free.advance(1 / 60);
    clamped.advance(1 / 60);
    freeLow = Math.min(freeLow, free.value);
    clampedLow = Math.min(clampedLow, clamped.value);
  }
  expect(freeLow).toBeLessThan(-10);
  expect(clampedLow).toBe(0);
  expect(clamped.value).toBe(0);
  expect(clamped.velocity).toBe(0);
});

test('motion.generated.ts is up to date', () => {
  const path = new URL('../../packages/core/src/tokens/motion.generated.ts', import.meta.url);
  expect(readFileSync(path, 'utf8')).toBe(generateMotionModule());
});
