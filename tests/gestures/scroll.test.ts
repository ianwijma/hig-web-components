// Pure helpers of G16b scrolling. No browser needed.
import { describe, expect, test } from 'bun:test';
import { nextMinimised } from '../../packages/core/src/gestures/scroll-hooks';

type State = { minimised: boolean; travel: number };
const start: State = { minimised: false, travel: 0 };

/** Feeds offsets one after the other and returns the state after each. */
function run(offsets: number[], threshold = 20, from: State = start): State[] {
  const states: State[] = [];
  let state = from;
  let previous = 0;
  for (const offset of offsets) {
    state = nextMinimised(state, offset, previous, threshold);
    previous = offset;
    states.push(state);
  }
  return states;
}

describe('nextMinimised', () => {
  test('travel below the threshold changes nothing, at the threshold it minimises', () => {
    const states = run([5, 10, 19, 20]);
    expect(states.map((s) => s.minimised)).toEqual([false, false, false, true]);
    expect(states[3]!.travel).toBe(20);
  });

  test('no movement returns the same state', () => {
    const state: State = { minimised: true, travel: 7 };
    expect(nextMinimised(state, 50, 50, 20)).toBe(state);
  });

  test('a direction change restarts the travel', () => {
    const states = run([10, 18, 12, 6]);
    // Forward 18, back 6 (travel -6), back 6 more (travel -12): still not enough either way.
    expect(states.map((s) => s.minimised)).toEqual([false, false, false, false]);
    expect(states[2]!.travel).toBe(-6);
    expect(states[3]!.travel).toBe(-12);
  });

  test('backward travel of the threshold restores', () => {
    let state: State = { minimised: true, travel: 30 };
    state = nextMinimised(state, 90, 100, 20);
    expect(state).toEqual({ minimised: true, travel: -10 }); // direction changed: travel restarts
    state = nextMinimised(state, 79, 90, 20);
    expect(state).toEqual({ minimised: false, travel: -21 });
  });

  test('an offset at or below 0 restores whatever the travel', () => {
    expect(nextMinimised({ minimised: true, travel: 5 }, 0, 3, 20).minimised).toBe(false);
    // Overscroll: moving forward from -50 to -10 is 40 px of travel, but the offset is still negative.
    expect(nextMinimised({ minimised: false, travel: 0 }, -10, -50, 20).minimised).toBe(false);
  });

  test('a custom threshold applies', () => {
    expect(nextMinimised(start, 8, 0, 8).minimised).toBe(true);
    expect(nextMinimised(start, 7, 0, 8).minimised).toBe(false);
  });
});
