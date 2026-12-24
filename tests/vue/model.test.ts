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

test('S33: a navigation stack with its path in state: a new name slides in, the back button gives the path back, and the popped screen goes', async () => {
  await h.realUrl();
  await h.mount('Navigation');
  const look = () =>
    h.page.evaluate(() => {
      const nav = document.getElementById('nav') as HTMLElement & { path: readonly string[] };
      return { state: window.vueFixture.state.path.join(' '), path: nav.path.join(' '), screens: [...nav.children].map((child) => child.id), changes: window.vueFixture.state.events.length };
    });
  expect(await look()).toEqual({ state: 'home', path: 'home', screens: ['s-home'], changes: 0 });
  await h.page.locator('#s-home button[slot]').click();
  await h.page.waitForFunction(() => document.getElementById('nav')!.matches(':state(moving)'));
  await h.page.waitForFunction(() => !document.getElementById('nav')!.matches(':state(moving)'));
  await h.settle();
  expect(await look()).toEqual({ state: 'home mail', path: 'home mail', screens: ['s-home', 's-mail'], changes: 0 });
  await h.page.locator('#s-mail .back').click();
  await h.page.waitForFunction(() => document.getElementById('nav')!.matches(':state(popping)'));
  // The screen that leaves is still there while it slides out.
  expect((await look()).screens).toEqual(['s-home', 's-mail']);
  await h.page.waitForFunction(() => document.getElementById('s-mail') === null);
  await h.settle();
  expect(await look()).toEqual({ state: 'home', path: 'home', screens: ['s-home'], changes: 1 });
  expect(h.messages).toEqual([]);
});

test('S30: a colour well and picker on one v-model follow each other, a refused colour goes back, and the image well gives the file name', async () => {
  await h.mount('ColorImage');
  const values = () =>
    h.page.evaluate(() => {
      const of = (id: string) => (document.getElementById(id) as unknown as { value: string }).value;
      return { state: window.vueFixture.state.tint, well: of('well'), picker: of('picker'), fixed: of('fixed') };
    });
  expect(await values()).toEqual({ state: '#0088ff', well: '#0088ff', picker: '#0088ff', fixed: '#112233' });
  expect(await h.page.getByRole('grid', { name: 'Raster' }).count()).toBe(1);
  await h.page.locator('#picker .cell').first().click();
  await h.settle();
  expect(await values()).toEqual({ state: '#ffffff', well: '#ffffff', picker: '#ffffff', fixed: '#112233' });
  // The app never takes a colour from this one.
  await h.page.locator('#fixed .cell').first().click();
  await h.settle();
  expect((await values()).fixed).toBe('#112233');
  // A pick in the open well goes back to the model, and from there to the picker.
  await h.page.locator('#well').click();
  await h.page.waitForTimeout(700);
  await h.page.locator('#well .cell').nth(11).click();
  await h.settle();
  expect(await values()).toMatchObject({ state: '#000000', well: '#000000', picker: '#000000' });
  await h.page.keyboard.press('Escape');
  await h.page.waitForTimeout(700);
  await h.page.evaluate(() => void (window.vueFixture.state.tint = '#ABCDEF'));
  await h.settle();
  expect(await values()).toMatchObject({ well: '#abcdef', picker: '#abcdef' });
  await h.page.locator('#photo input').setInputFiles({ name: 'cat.png', mimeType: 'image/png', buffer: Buffer.from('x') });
  await h.settle();
  expect((await h.state()).photo).toBe('cat.png');
  // An empty model clears the file.
  await h.page.evaluate(() => void (window.vueFixture.state.photo = ''));
  await h.settle();
  expect(await h.page.evaluate(() => (document.getElementById('photo') as unknown as { file: File | null }).file)).toBe(null);
  expect((await h.state()).events).toEqual(['picker', 'well', 'photo']);
  expect(h.messages).toEqual([]);
});

test('S17: a tree and a column view on one v-model follow each other', async () => {
  await h.mount('Hierarchy');
  const values = () =>
    h.page.evaluate(() => {
      const of = (id: string) => document.getElementById(id) as unknown as { value: string; selectedPath?: string[] };
      return { state: window.vueFixture.state.file, tree: of('tree').value, columns: of('columns').selectedPath };
    });
  expect(await values()).toEqual({ state: 'notes', tree: 'notes', columns: ['docs', 'notes'] });
  await h.page.locator('#columns glass-list-row[value="readme"]').click();
  await h.settle();
  expect(await values()).toEqual({ state: 'readme', tree: 'readme', columns: ['readme'] });
  await h.page.locator('#tree glass-tree-item[value="notes"]').click();
  await h.settle();
  expect(await values()).toEqual({ state: 'notes', tree: 'notes', columns: ['docs', 'notes'] });
  expect((await h.state()).events).toEqual(['columns', 'tree']);
  expect(h.messages).toEqual([]);
});

test('S27: wheel pickers on one v-model follow each other, and a refused change goes back', async () => {
  await h.mount('Wheels');
  const press = async (id: string, key: string) => {
    await h.page.locator(`#${id} .wheel`).first().focus();
    await h.page.keyboard.press(key);
    await h.settle();
  };
  const values = () =>
    h.page.evaluate(() => {
      const of = (id: string) => (document.getElementById(id) as unknown as { value: string }).value;
      return { state: window.vueFixture.state.time, time: of('time'), timer: of('timer'), refused: of('refused') };
    });
  expect(await values()).toEqual({ state: '10:30', time: '10:30', timer: '10:30', refused: 'b' });
  await press('time', 'ArrowDown');
  expect(await values()).toMatchObject({ state: '11:30', time: '11:30', timer: '11:30' });
  await press('timer', 'ArrowUp');
  expect(await values()).toMatchObject({ state: '10:30', time: '10:30', timer: '10:30' });
  await press('refused', 'ArrowUp');
  expect(await values()).toMatchObject({ refused: 'b' });
  expect((await h.state()).events).toEqual(['time', 'timer', 'refused a']);
  expect(h.messages).toEqual([]);
});

test('S26: v-model of a digit entry: typing and the app both set it, change fires once; the accessory gets its props', async () => {
  await h.mount('Code', { code: '12' });
  const value = () => h.page.evaluate(() => (document.getElementById('code') as HTMLInputElement).value);
  expect(await value()).toBe('12');
  await h.page.locator('#code input').focus();
  await h.page.keyboard.type('34');
  await h.page.waitForFunction(() => window.vueFixture.state.events.length === 1);
  await h.settle();
  expect(await h.state()).toMatchObject({ code: '1234', events: ['change'] });
  await h.page.evaluate(() => (window.vueFixture.state.code = '9'));
  await h.settle();
  expect(await value()).toBe('9');
  expect((await h.state()).events).toEqual(['change']);
  const props = await h.page.evaluate(() => {
    const [code, bar] = ['code', 'bar'].map((id) => document.getElementById(id) as unknown as Record<string, unknown> & HTMLElement);
    return [code!.length, code!.secure, bar!.htmlFor, bar!.shadowRoot!.querySelector('.bar')!.ariaLabel];
  });
  expect(props).toEqual([4, true, 'code', 'PIN tools']);
  expect(h.messages).toEqual([]);
});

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

test('a radio group has v-model on its value: a click on a radio updates it, and the app can set it', async () => {
  await h.mount('Model');
  await h.page.locator('#rc').click();
  await h.settle();
  expect((await h.state()).size).toBe('c');
  await h.page.evaluate(() => (window.vueFixture.state.size = 'b'));
  await h.settle();
  expect(await h.page.evaluate(() => (document.querySelector('#rg') as HTMLElement & { value: string }).value)).toBe('b');
});

test('typing in a text field inside a checkbox wrapper does not touch its model', async () => {
  await h.mount('Model');
  await h.page.locator('#nested').fill('hello');
  await h.settle();
  expect((await h.state()).agree).toBe(true);
  expect(await h.page.evaluate(() => (document.querySelector('#cb') as HTMLElement & { checked: boolean }).checked)).toBe(true);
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

// A small form control that is not Glass (fixtures/fake.ts), through the same `defineWrapper`: a string field and an
// array field. `type` is what the user does (sets the field and fires the events, then the element's write log is
// cleared, so what is left in it is what the wrapper wrote).
type Fake = HTMLElement & { value?: string; items?: string[]; writes: unknown[] };
const type = (id: string, value: unknown, events: string[] = ['input']) =>
  h.page.evaluate(
    ([i, v, e]) => {
      const el = document.querySelector(i as string) as Fake;
      if (Array.isArray(v)) el.items = v as string[];
      else el.value = v as string;
      el.writes.length = 0;
      for (const name of e as string[]) el.dispatchEvent(new Event(name, { bubbles: true }));
    },
    [id, value, events] as const,
  );
const fake = (id: string) =>
  h.page.evaluate(
    (i) => {
      const el = document.querySelector(i) as Fake;
      return { value: el.value ?? el.items, writes: el.writes, modifiers: el.hasAttribute('modelmodifiers') };
    },
    id,
  );

test('v-model.trim: text the app would get back unchanged is no update, and is not written back while typing', async () => {
  await h.mount('Fake', { text: 'a' });
  // "a " trims to the model "a": nothing to tell the app, nothing to rewrite.
  await type('#trim', 'a ');
  await h.settle();
  expect((await h.state()).textEmits).toEqual([]);
  expect(await fake('#trim')).toEqual({ value: 'a ', writes: [], modifiers: false });
  // "ab " is a new value: the app gets "ab" (Vue trims) and the typed text stays.
  await type('#trim', 'ab ');
  await h.settle();
  const state = await h.state();
  expect(state.textEmits).toEqual(['ab']);
  expect(state.text).toBe('ab');
  expect(await fake('#trim')).toEqual({ value: 'ab ', writes: [], modifiers: false });
  expect(h.messages).toEqual([]);
});

test('v-model.number: the number the app holds equals the typed text, no update and no rewrite', async () => {
  await h.mount('Fake', { num: 5 });
  await type('#number', '5.0');
  await h.settle();
  expect((await h.state()).numEmits).toEqual([]);
  expect(await fake('#number')).toEqual({ value: '5.0', writes: [], modifiers: false });
  await type('#number', '6');
  await h.settle();
  expect((await h.state()).numEmits).toEqual([6]);
  expect(await fake('#number')).toEqual({ value: '6', writes: [], modifiers: false });
});

test('v-model.lazy: input is ignored, change updates', async () => {
  await h.mount('Fake', { lazy: '' });
  await type('#lazy', 'x', ['input']);
  await h.settle();
  expect((await h.state()).lazyEmits).toEqual([]);
  await type('#lazy', 'xy', ['input', 'change']);
  await h.settle();
  expect((await h.state()).lazyEmits).toEqual(['xy']);
  // No `modelmodifiers="[object Object]"` on any of them.
  for (const id of ['#trim', '#number', '#lazy', '#list']) expect((await fake(id)).modifiers).toBe(false);
  expect(h.messages).toEqual([]);
});

test('an array model: input and change of one edit emit once, and the same items are not written back', async () => {
  await h.mount('Fake', { list: [] });
  await type('#list', ['x', 'y'], ['input', 'change']);
  await h.settle();
  const state = await h.state();
  expect(state.listEmits).toEqual([['x', 'y']]);
  expect(state.list).toEqual(['x', 'y']);
  expect(await fake('#list')).toEqual({ value: ['x', 'y'], writes: [], modifiers: false });
  // The next edit is a new update.
  await type('#list', ['x'], ['input', 'change']);
  await h.settle();
  expect((await h.state()).listEmits).toEqual([['x', 'y'], ['x']]);
});

test('a refused value still flips back: string with .trim, and array', async () => {
  await h.mount('Fake', { text: 'a', list: ['a'], refuse: true });
  await type('#trim', 'b ');
  await h.settle();
  expect((await h.state()).textEmits).toEqual(['b']);
  expect(await fake('#trim')).toEqual({ value: 'a', writes: ['a'], modifiers: false });
  await type('#list', ['a', 'b'], ['input', 'change']);
  await h.settle();
  expect((await h.state()).listEmits).toEqual([['a', 'b']]);
  expect(await fake('#list')).toEqual({ value: ['a'], writes: [['a']], modifiers: false });
  expect(h.messages).toEqual([]);
});

test('the wrapper logs no warning', async () => {
  await h.mount('Model');
  await h.page.locator('#sw').click();
  await h.settle();
  expect(h.messages).toEqual([]);
});

// S19 B2: the pop-up button is a value control (a string `value`), so v-model works like it does for the text controls.

const popValue = (id: string) => h.page.evaluate((i) => (document.querySelector(i) as HTMLElement & { value: string }).value, id);
const popLabel = (id: string) =>
  h.page.evaluate((i) => document.querySelector(i)!.shadowRoot!.querySelector('.label')!.textContent!.replace(/\s+/g, ' ').trim(), id);
const popFormData = () =>
  h.page.evaluate(() => new URLSearchParams(new FormData(document.querySelector('#f') as HTMLFormElement) as never).toString());

/** Opens the menu of a pop-up button with a click and chooses the item with the given id. */
async function choose(button: string, item: string): Promise<void> {
  await h.page.locator(button).click();
  await h.page.waitForFunction((i) => (document.querySelector(i) as HTMLElement).matches(':popover-open'), button === '#pop' ? '#m' : '#m2');
  await h.page.locator(item).click();
  await h.settle();
}

test('S19 B2: the model is the value of the pop-up button, and its label, and the form data', async () => {
  await h.mount('PopUpButtonValue');
  expect(await popValue('#pop')).toBe('p');
  expect(await popLabel('#pop')).toBe('Pear');
  expect(await popFormData()).toBe('fruit=p&second=a');
});

test('S19 B2: a choice of the user updates the v-model, once', async () => {
  await h.mount('PopUpButtonValue');
  await choose('#pop', '#ia');
  const state = await h.state();
  expect(state.choice).toBe('a');
  expect(await popValue('#pop')).toBe('a');
  expect(await popLabel('#pop')).toBe('Apple');
  expect(await popFormData()).toBe('fruit=a&second=a');
  // The second button reports each update.
  await choose('#pop2', '#jp');
  expect((await h.state()).choiceEmits).toEqual(['p']);
  expect((await h.state()).choice2).toBe('p');
});

test('S19 B2: the app sets the model from outside: the element follows and no input or change fires', async () => {
  await h.mount('PopUpButtonValue');
  await h.page.evaluate(() => {
    const log: string[] = [];
    (window as unknown as { log: string[] }).log = log;
    for (const type of ['input', 'change']) document.querySelector('#pop')!.addEventListener(type, () => log.push(type));
  });
  await h.page.evaluate(() => (window.vueFixture.state.choice = 'z'));
  await h.settle();
  expect(await popValue('#pop')).toBe('z');
  expect(await popLabel('#pop')).toBe('Plum');
  expect(await h.page.evaluate(() => (window as unknown as { log: string[] }).log)).toEqual([]);
  expect(await h.page.evaluate(() => (document.querySelector('#iz') as HTMLElement & { checked: boolean }).checked)).toBe(true);
});

test('S19 B2: the app refuses the update: the element flips back to the model', async () => {
  await h.mount('PopUpButtonValue', { refuse: true });
  await choose('#pop2', '#jp');
  const state = await h.state();
  expect(state.choiceEmits).toEqual(['p']);
  expect(state.choice2).toBe('a');
  expect(await popValue('#pop2')).toBe('a');
  expect(await popLabel('#pop2')).toBe('Apple');
});

test('S19 B2: form.reset() returns the pop-up button to its first item and the model follows', async () => {
  await h.mount('PopUpButtonValue');
  await choose('#pop', '#iz');
  expect((await h.state()).choice).toBe('z');
  await h.page.locator('#native-reset').click();
  await h.page.waitForFunction(() => window.vueFixture.state.choice === 'a', undefined, { timeout: 2000 });
  expect(await popValue('#pop')).toBe('a');
  expect(await popFormData()).toBe('fruit=a&second=a');
});

test('S19 B2: the pop-up button wrapper logs no warning', async () => {
  await h.mount('PopUpButtonValue');
  await choose('#pop', '#ia');
  expect(h.messages).toEqual([]);
});
