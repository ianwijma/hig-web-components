// The long-press helper (S46): hold time, movement tolerance, ending a press, swallowing the click. No browser:
// plain events with the pointer fields set by hand.
import { expect, test } from 'bun:test';
import { attachLongPress, LONG_PRESS_DELAY_MS, LONG_PRESS_MOVE_TOLERANCE_PX } from '../../packages/core/src/interaction/long-press';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function pointer(type: string, init: Partial<PointerEvent> = {}): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(event, { pointerId: 1, isPrimary: true, pointerType: 'touch', button: 0, clientX: 10, clientY: 10, ...init });
  return event;
}

function setup(options: { disabled?: boolean } = {}) {
  const target = new EventTarget();
  let fired = 0;
  const detach = attachLongPress(target, { delay: 20, disabled: () => options.disabled === true, onLongPress: () => void fired++ });
  return { target, detach, fired: () => fired };
}

test('the defaults are 500 ms and 10 px, as Apple UILongPressGestureRecognizer (S46-i)', () => {
  expect(LONG_PRESS_DELAY_MS).toBe(500);
  expect(LONG_PRESS_MOVE_TOLERANCE_PX).toBe(10);
});

test('delay and tolerance can be functions, read when each press starts', async () => {
  const target = new EventTarget();
  let delay = 20;
  let tolerance = 10;
  let fired = 0;
  attachLongPress(target, { delay: () => delay, tolerance: () => tolerance, onLongPress: () => void fired++ });

  tolerance = 2;
  target.dispatchEvent(pointer('pointerdown'));
  target.dispatchEvent(pointer('pointermove', { clientX: 16, clientY: 10 }));
  await wait(60);
  expect(fired).toBe(0); // moved 6 px, more than 2

  delay = 150;
  tolerance = 10;
  target.dispatchEvent(pointer('pointerdown'));
  await wait(60);
  expect(fired).toBe(0); // still holding
  await wait(150);
  expect(fired).toBe(1);
});

test('a press held for the delay fires once, and not before', async () => {
  const { target, fired } = setup();
  target.dispatchEvent(pointer('pointerdown'));
  expect(fired()).toBe(0);
  await wait(60);
  expect(fired()).toBe(1);
  await wait(40);
  expect(fired()).toBe(1);
});

test('releasing before the delay fires nothing', async () => {
  const { target, fired } = setup();
  target.dispatchEvent(pointer('pointerdown'));
  target.dispatchEvent(pointer('pointerup'));
  await wait(60);
  expect(fired()).toBe(0);
});

test('a cancelled pointer fires nothing', async () => {
  const { target, fired } = setup();
  target.dispatchEvent(pointer('pointerdown'));
  target.dispatchEvent(pointer('pointercancel'));
  await wait(60);
  expect(fired()).toBe(0);
});

test('a mouse that leaves the target before the delay fires nothing (it gets no more move or up events there)', async () => {
  const { target, fired } = setup();
  target.dispatchEvent(pointer('pointerdown', { pointerType: 'mouse' }));
  target.dispatchEvent(pointer('pointerleave', { pointerType: 'mouse' }));
  await wait(60);
  expect(fired()).toBe(0);
});

test('movement inside the tolerance still fires, movement beyond it does not', async () => {
  const near = setup();
  near.target.dispatchEvent(pointer('pointerdown'));
  near.target.dispatchEvent(pointer('pointermove', { clientX: 16, clientY: 16 }));
  await wait(60);
  expect(near.fired()).toBe(1);

  const far = setup();
  far.target.dispatchEvent(pointer('pointerdown'));
  far.target.dispatchEvent(pointer('pointermove', { clientX: 30, clientY: 10 }));
  await wait(60);
  expect(far.fired()).toBe(0);
});

test('a second pointer, a secondary mouse button and a disabled host do not fire', async () => {
  const second = setup();
  second.target.dispatchEvent(pointer('pointerdown'));
  second.target.dispatchEvent(pointer('pointerdown', { pointerId: 2, isPrimary: false }));
  await wait(60);
  // A second pointer ends the wait of the first.
  expect(second.fired()).toBe(0);

  const right = setup();
  right.target.dispatchEvent(pointer('pointerdown', { pointerType: 'mouse', button: 2 }));
  await wait(60);
  expect(right.fired()).toBe(0);

  const off = setup({ disabled: true });
  off.target.dispatchEvent(pointer('pointerdown'));
  await wait(60);
  expect(off.fired()).toBe(0);
});

test('the click after a long press is swallowed once; a click after a short press is not', async () => {
  const { target } = setup();
  let clicks = 0;
  target.addEventListener('click', () => void clicks++);

  target.dispatchEvent(pointer('pointerdown'));
  await wait(60);
  target.dispatchEvent(pointer('pointerup'));
  const first = new Event('click', { cancelable: true });
  target.dispatchEvent(first);
  expect(first.defaultPrevented).toBe(true);
  expect(clicks).toBe(0);

  target.dispatchEvent(new Event('click', { cancelable: true }));
  expect(clicks).toBe(1);

  target.dispatchEvent(pointer('pointerdown'));
  target.dispatchEvent(pointer('pointerup'));
  target.dispatchEvent(new Event('click', { cancelable: true }));
  expect(clicks).toBe(2);
});

test('a key after a long press ends the swallow, so an Enter click launches', async () => {
  const { target } = setup();
  let clicks = 0;
  target.addEventListener('click', () => void clicks++);
  target.dispatchEvent(pointer('pointerdown'));
  await wait(60);
  target.dispatchEvent(new Event('keydown'));
  target.dispatchEvent(new Event('click', { cancelable: true }));
  expect(clicks).toBe(1);
});

test('the function that attachLongPress returns stops a waiting press and removes the listeners', async () => {
  const { target, detach, fired } = setup();
  target.dispatchEvent(pointer('pointerdown'));
  detach();
  await wait(60);
  expect(fired()).toBe(0);
  target.dispatchEvent(pointer('pointerdown'));
  await wait(60);
  expect(fired()).toBe(0);
});
