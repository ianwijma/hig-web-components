// Unit tests for the sheet detent functions (S11). Pure functions, no browser. Run with Bun 1.4.5.
import { expect, test } from 'bun:test';
import { DEFAULT_COMMIT_VELOCITY, project } from '../../packages/core/src/gestures/thresholds';
import {
  MEDIUM_DETENT_FRACTION,
  parseDetents,
  pickDetent,
  resolveDetentHeights,
  shouldDismiss,
} from '../../packages/core/src/overlay/detents';

const ids = (list: Parameters<typeof parseDetents>[0]): string[] => parseDetents(list).detents.map((d) => d.id);

test('parse: keywords, percent and px, from a string or an array', () => {
  expect(parseDetents('medium large 40% 320px').detents).toEqual([
    { id: 'medium', kind: 'medium', value: 0 },
    { id: 'large', kind: 'large', value: 0 },
    { id: '40%', kind: 'percent', value: 40 },
    { id: '320px', kind: 'px', value: 320 },
  ]);
  expect(ids(['medium', '40%', '320px'])).toEqual(['medium', '40%', '320px']);
  // An array entry may itself hold several.
  expect(ids(['medium large'])).toEqual(['medium', 'large']);
  expect(ids('  MEDIUM\t Large\n')).toEqual(['medium', 'large']);
  expect(ids('12.5% .5px')).toEqual(['12.5%', '.5px']);
});

test('parse: an empty list, null and undefined are large (UIKit default)', () => {
  for (const list of ['', '   ', [], null, undefined]) {
    const parsed = parseDetents(list);
    expect(parsed.detents.map((d) => d.id)).toEqual(['large']);
    expect(parsed.invalid).toEqual([]);
  }
});

test('parse: invalid entries are dropped and reported, the valid ones stay', () => {
  const parsed = parseDetents('medium 0% 101% -5px 3em fit 50 px 25%');
  expect(parsed.detents.map((d) => d.id)).toEqual(['medium', '25%']);
  expect(parsed.invalid).toEqual(['0%', '101%', '-5px', '3em', 'fit', '50', 'px']);
  // Only invalid entries: large, and all reported.
  const none = parseDetents('tall short');
  expect(none.detents.map((d) => d.id)).toEqual(['large']);
  expect(none.invalid).toEqual(['tall', 'short']);
  // 100% is allowed, 0 is not.
  expect(ids('100%')).toEqual(['100%']);
});

test('parse: duplicates are dropped, also when written differently (40% and 40.0%)', () => {
  expect(ids('large medium large medium')).toEqual(['large', 'medium']);
  expect(ids('40% 40.0%')).toEqual(['40%']);
});

test('resolve: medium is 0.5252 of the available height, large leaves the top gap', () => {
  const { detents } = parseDetents('medium large');
  const resolved = resolveDetentHeights(detents, 874, false, { largeTop: 62 });
  expect(resolved.map((r) => r.id)).toEqual(['medium', 'large']);
  expect(resolved[0]!.height).toBeCloseTo(874 * MEDIUM_DETENT_FRACTION, 6);
  expect(resolved[0]!.height).toBeCloseTo(459, 0);
  expect(resolved[1]!.height).toBe(874 - 62);
  expect(MEDIUM_DETENT_FRACTION).toBe(0.5252);
  // No top gap given: large is the whole height.
  expect(resolveDetentHeights(parseDetents('large').detents, 800, false)[0]!.height).toBe(800);
  // The fraction can be taken from the token.
  expect(resolveDetentHeights(parseDetents('medium').detents, 1000, false, { mediumFraction: 0.4 })[0]!.height).toBe(400);
});

test('resolve: percent is of the available height, px is absolute, both are sorted and capped at large', () => {
  const { detents } = parseDetents('large 320px 30% 5000px 100%');
  const resolved = resolveDetentHeights(detents, 800, false, { largeTop: 10 });
  expect(resolved.map((r) => [r.id, r.height, [...r.aliases]])).toEqual([
    ['30%', 240, []],
    ['320px', 320, []],
    // `large`, `5000px` and `100%` all end at the largest height.
    ['large', 790, ['5000px', '100%']],
  ]);
});

test('resolve: sorted by height whatever the order given, equal heights are one detent whose aliases remember the others', () => {
  const resolved = resolveDetentHeights(parseDetents('large 320px 40%').detents, 800, false);
  // 40% of 800 is 320, the same as 320px: the one written first stays, here `320px`.
  expect(resolved.map((r) => [r.id, r.height, [...r.aliases]])).toEqual([
    ['320px', 320, ['40%']],
    ['large', 800, []],
  ]);
});

test('resolve: in a compact height medium acts as large (one detent)', () => {
  const { detents } = parseDetents('medium large');
  const compact = resolveDetentHeights(detents, 390, true, { largeTop: 10 });
  expect(compact).toHaveLength(1);
  expect(compact[0]).toMatchObject({ id: 'medium', height: 380, aliases: ['large'] });
  // Percent and px are not changed by the compact height.
  const mixed = resolveDetentHeights(parseDetents('medium 25% large').detents, 400, true);
  expect(mixed.map((r) => r.height)).toEqual([100, 400]);
  expect(mixed[1]!.id).toBe('medium');
  expect(mixed[1]!.aliases).toEqual(['large']);
});

test('resolve: no available height gives one detent of 0', () => {
  const resolved = resolveDetentHeights(parseDetents('medium 30% 200px large').detents, 0, false, { largeTop: 20 });
  expect(resolved).toHaveLength(1);
  expect(resolved[0]!.height).toBe(0);
  expect(resolveDetentHeights(parseDetents('large').detents, -50, false)[0]!.height).toBe(0);
});

const HEIGHTS = [{ height: 300 }, { height: 600 }, { height: 800 }];

test('pick: no velocity picks the nearest detent, ties go to the smaller', () => {
  expect(pickDetent(320, 0, HEIGHTS)).toBe(0);
  expect(pickDetent(500, 0, HEIGHTS)).toBe(1);
  expect(pickDetent(790, 0, HEIGHTS)).toBe(2);
  expect(pickDetent(450, 0, HEIGHTS)).toBe(0);
  // Below the smallest and above the largest.
  expect(pickDetent(50, 0, HEIGHTS)).toBe(0);
  expect(pickDetent(900, 0, HEIGHTS)).toBe(2);
});

test('pick: the velocity decides through the projected rest position', () => {
  // A flick up from the smallest detent lands on a larger one, a flick down from the largest lands lower.
  expect(pickDetent(300, 1500, HEIGHTS)).toBe(2);
  expect(pickDetent(800, -1500, HEIGHTS)).toBe(0);
  expect(pickDetent(500, 500, HEIGHTS)).toBe(2);
  expect(pickDetent(500, -500, HEIGHTS)).toBe(0);
  // A slow drift does not change the nearest one.
  expect(pickDetent(590, 20, HEIGHTS)).toBe(1);
  // It is the projected position that counts: 500 at 500 px/s rests at about 750, nearer to 800 than to 600.
  const rest = project(500, 500);
  expect(Math.abs(rest - 800)).toBeLessThan(Math.abs(rest - 600));
  // One detent only.
  expect(pickDetent(10, -9000, [{ height: 400 }])).toBe(0);
});

test('dismiss: never at or above the smallest detent', () => {
  expect(shouldDismiss(300, -5000, 300)).toBe(false);
  expect(shouldDismiss(500, -5000, 300)).toBe(false);
  expect(shouldDismiss(300, 0, 300)).toBe(false);
});

test('dismiss: below the smallest, when the rest position is more than half its height lower', () => {
  // Smallest is 300: dismiss when the projection is under 150.
  expect(shouldDismiss(140, 0, 300)).toBe(true);
  expect(shouldDismiss(160, 0, 300)).toBe(false);
  // A little push down moves the projection under the line.
  expect(shouldDismiss(200, -100, 300)).toBe(project(200, -100) < 150);
  expect(shouldDismiss(200, -100, 300)).toBe(false);
  expect(shouldDismiss(200, -250, 300)).toBe(true);
  // A push up from far below saves it.
  expect(shouldDismiss(140, 2000, 300)).toBe(false);
});

test('dismiss: below the smallest, a downward release at the commit velocity dismisses even from a short pull', () => {
  expect(DEFAULT_COMMIT_VELOCITY).toBe(300);
  // Smallest 600, pulled to 590: at -250 px/s it would rest at about 465, above the half-height line at 300: no.
  // At -300 px/s it would rest at about 440, still above the line, but the release is fast enough: yes.
  expect(shouldDismiss(590, -250, 600)).toBe(false);
  expect(project(590, -300)).toBeGreaterThan(300);
  expect(shouldDismiss(590, -299, 600)).toBe(false);
  expect(shouldDismiss(590, -300, 600)).toBe(true);
  expect(shouldDismiss(590, -2000, 600)).toBe(true);
  // Upward or standing: not.
  expect(shouldDismiss(590, 300, 600)).toBe(false);
  expect(shouldDismiss(590, 0, 600)).toBe(false);
});

test('dismiss: the limits are tunable', () => {
  expect(shouldDismiss(295, -250, 300)).toBe(false);
  expect(shouldDismiss(295, -250, 300, { velocity: 200 })).toBe(true);
  expect(shouldDismiss(200, 0, 300, { fraction: 0.8 })).toBe(false);
  expect(shouldDismiss(50, 0, 300, { fraction: 0.8 })).toBe(true);
});
