// v-model of GlassSwitch in a real browser (G26 B4-B8). Event order and form reset timing differ per engine, so this
// file also runs in WebKit and Firefox (BROWSER=webkit, BROWSER=firefox).
import { expect, test } from 'bun:test';
import { useFixture } from './harness';

const h = useFixture();

/** Sets the live `checked` of a switch and dispatches the named events on it, with no click. */
const dispatch = (id: string, checked: boolean, types: string[]) =>
  h.page.evaluate(
    ([i, c, t]) => {
      const el = document.querySelector(i as string) as HTMLInputElement;
      el.checked = c as boolean;
      for (const type of t as string[]) el.dispatchEvent(new Event(type, { bubbles: true }));
    },
    [id, checked, types] as const,
  );

const checked = (id: string) => h.page.evaluate((i) => (document.querySelector(i) as HTMLInputElement).checked, id);

test('B4: a click updates the v-model', async () => {
  await h.mount('Model');
  await h.page.locator('#sw').click();
  await h.settle();
  expect((await h.state()).on).toBe(true);
  await h.page.locator('#sw').click();
  await h.settle();
  expect((await h.state()).on).toBe(false);
});

test('B4: an input event alone updates the model', async () => {
  await h.mount('Model');
  await dispatch('#sw2', true, ['input']);
  await h.settle();
  expect((await h.state()).emits).toEqual([true]);
  expect((await h.state()).second).toBe(true);
});

test('B4: a change event alone updates the model', async () => {
  await h.mount('Model');
  await dispatch('#sw2', true, ['change']);
  await h.settle();
  expect((await h.state()).emits).toEqual([true]);
  expect((await h.state()).second).toBe(true);
});

test('B4: input and change of one toggle emit once', async () => {
  await h.mount('Model');
  await dispatch('#sw2', true, ['input', 'change']);
  await h.settle();
  expect((await h.state()).emits).toEqual([true]);
  // The next toggle is a new update.
  await dispatch('#sw2', false, ['input', 'change']);
  await h.settle();
  expect((await h.state()).emits).toEqual([true, false]);
});

test('B4: a real click emits once although the switch fires input and change', async () => {
  await h.mount('Model');
  await h.page.locator('#sw2').click();
  await h.settle();
  expect((await h.state()).emits).toEqual([true]);
});

test('B5: the app sets the model from outside: the element follows and no input or change fires', async () => {
  await h.mount('Model');
  await h.page.evaluate(() => {
    const log: string[] = [];
    (window as unknown as { log: string[] }).log = log;
    for (const type of ['input', 'change']) document.querySelector('#sw')!.addEventListener(type, () => log.push(type));
  });
  await h.page.evaluate(() => (window.vueFixture.state.on = true));
  await h.settle();
  expect(await checked('#sw')).toBe(true);
  await h.page.evaluate(() => (window.vueFixture.state.on = false));
  await h.settle();
  expect(await checked('#sw')).toBe(false);
  expect(await h.page.evaluate(() => (window as unknown as { log: string[] }).log)).toEqual([]);
});

test('B6: the app refuses the update: the element flips back to the model', async () => {
  await h.mount('Model', { refuse: true });
  await h.page.locator('#sw2').click();
  await h.settle();
  const state = await h.state();
  expect(state.emits).toEqual([true]);
  expect(state.second).toBe(false);
  expect(await checked('#sw2')).toBe(false);
  // Refusing again works the same way.
  await h.page.locator('#sw2').click();
  await h.settle();
  expect((await h.state()).emits).toEqual([true, true]);
  expect(await checked('#sw2')).toBe(false);
});

/** Start: model false, `defaultChecked` true, second switch on its way from true to its default (false). */
const resetStart = { on: false, defaultChecked: true, second: true } as const;
async function expectReset(): Promise<void> {
  await h.page.waitForFunction(() => window.vueFixture.state.on === true, undefined, { timeout: 2000 });
  const state = await h.state();
  expect(state.on).toBe(true);
  expect(await checked('#sw')).toBe(true);
  // The second switch has no default: it returns to off, and the app is told once.
  expect(state.second).toBe(false);
  expect(state.emits).toEqual([false]);
  expect(await checked('#sw2')).toBe(false);
}

test('B7: form.reset() returns the model to defaultChecked', async () => {
  await h.mount('Model', resetStart);
  expect(await checked('#sw')).toBe(false);
  await h.page.evaluate(() => (document.querySelector('#f') as HTMLFormElement).reset());
  await expectReset();
});

test('B7: a clicked native reset button returns the model to defaultChecked', async () => {
  await h.mount('Model', resetStart);
  await h.page.locator('#native-reset').click();
  await expectReset();
});

test('B7: a GlassButton with type=reset returns the model to defaultChecked', async () => {
  await h.mount('Model', resetStart);
  await h.page.locator('#glass-reset').click();
  await expectReset();
});

test('B7: a reset of another form does not touch the model', async () => {
  await h.mount('Model', resetStart);
  await h.page.evaluate(() => {
    // The element differs from the model (no event was fired), so a wrapper that reacted to this reset would emit.
    (document.querySelector('#sw') as HTMLInputElement).checked = true;
    const other = document.createElement('form');
    document.body.append(other);
    other.reset();
  });
  await h.page.waitForTimeout(100);
  expect((await h.state()).on).toBe(false);
  expect((await h.state()).emits).toEqual([]);
});

test('B8: the v-model state is in the form data on submit', async () => {
  await h.mount('Model');
  // Set by the app: the wrapper writes the element property, which is what the form reads.
  await h.page.evaluate(() => (window.vueFixture.state.on = true));
  await h.settle();
  await h.page.evaluate(() => (document.querySelector('#f') as HTMLFormElement).requestSubmit());
  expect((await h.state()).submits).toEqual(['wifi=on']);
  // Set by the user.
  await h.page.locator('#sw2').click();
  await h.settle();
  await h.page.evaluate(() => (document.querySelector('#f') as HTMLFormElement).requestSubmit());
  expect((await h.state()).submits).toEqual(['wifi=on', 'wifi=on&two=on']);
  // Switched off by the app: left out.
  await h.page.evaluate(() => (window.vueFixture.state.on = false));
  await h.settle();
  await h.page.evaluate(() => (document.querySelector('#f') as HTMLFormElement).requestSubmit());
  expect((await h.state()).submits.at(-1)).toBe('two=on');
});

test('unmounting in the update handler: no error when the revert step runs after it', async () => {
  await h.mount('Unmount');
  await h.page.locator('#a').click();
  await h.settle();
  await h.page.waitForTimeout(50);
  const state = await h.state();
  expect(state.events).toEqual(['a:true']);
  expect(state.showA).toBe(false);
  expect(await h.page.evaluate(() => document.querySelector('#a'))).toBeNull();
  expect(h.messages).toEqual([]);
});

test('an async parent that takes the value later: the element is back at once, then follows the app', async () => {
  await h.mount('Unmount', { acceptLater: false });
  await h.page.locator('#b').click();
  await h.settle();
  // Refused (never taken): back to the model, and it stays there.
  expect(await checked('#b')).toBe(false);
  await h.page.waitForTimeout(100);
  expect(await checked('#b')).toBe(false);
  expect((await h.state()).events).toEqual(['b:true']);

  // Taken later: the element is back first, then it follows the app's new value.
  await h.page.evaluate(() => (window.vueFixture.state.acceptLater = true));
  await h.page.locator('#b').click();
  await h.settle();
  expect(await checked('#b')).toBe(false);
  await h.page.waitForFunction(() => window.vueFixture.state.b === true, undefined, { timeout: 2000 });
  await h.settle();
  expect(await checked('#b')).toBe(true);
  expect(h.messages).toEqual([]);
});

test('a null or undefined model: the switch works, the update is emitted and nothing throws', async () => {
  for (const model of [undefined, null]) {
    await h.page.evaluate(() => window.vueFixture.unmount());
    await h.mount('Unmount', { c: model });
    await h.page.locator('#c').click();
    await h.settle();
    await h.page.waitForTimeout(30);
    expect((await h.state()).events).toEqual(['c:true']);
    // There is no app value to put back, so the switch keeps what the user did.
    expect(await checked('#c')).toBe(true);
    expect(h.messages).toEqual([]);
  }
});

test('the wrapper logs no warning', async () => {
  await h.mount('Model');
  await h.page.locator('#sw').click();
  await h.settle();
  expect(h.messages).toEqual([]);
});
