// Wheel base (S27): finger, fling, tap, scroll, keyboard, motion, settings and semantics, tested on `glass-picker`.
import { expect, test } from 'bun:test';
import AxeBuilder from '@axe-core/playwright';
import { engineName, wheelHarness, type Picker } from './wheel-harness';

const h = wheelHarness();

/** 40 choices, 32 px per row on iOS. */
const OPTIONS = Array.from({ length: 40 }, (_, index) => `<option>Item ${index}</option>`).join('');
const picker = (attributes = '', options = OPTIONS) =>
  `<glass-picker id="p" platform="ios" aria-label="Item" style="inline-size:300px;margin:40px" ${attributes}>${options}</glass-picker>`;

/** Drags a wheel by `dy` px in steps of a few ms and holds still before the release, so there is no fling. */
async function drag(dy: number, options: { index?: number; release?: boolean } = {}): Promise<void> {
  const { x, y } = await h.middle(options.index ?? 0);
  await h.page.mouse.move(x, y);
  await h.page.mouse.down();
  for (let step = 1; step <= 8; step++) await h.page.mouse.move(x, y + (dy * step) / 8);
  if (options.release === false) return;
  await h.page.waitForTimeout(150);
  await h.page.mouse.up();
}

/**
 * Runs a gesture inside the page: a round trip to the test takes longer than a wheel turns. `flick` drags the first wheel of `#p` up by
 * `rows` rows in a few frames and lets go; `press` sends one pointer event to its middle.
 */
const GESTURES = `
  window.frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  window.press = (type, dy = 0) => {
    const wheel = document.querySelector('#p').shadowRoot.querySelector('.wheel');
    const box = wheel.getBoundingClientRect();
    wheel.dispatchEvent(new PointerEvent(type, { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 + dy,
      bubbles: true, composed: true, cancelable: true, pointerId: 7, isPrimary: true, pointerType: 'touch', button: 0 }));
  };
  window.flick = async (rows) => {
    window.press('pointerdown');
    for (let step = 1; step <= 5; step++) { await window.frame(); window.press('pointermove', (-32 * rows * step) / 5); }
    window.press('pointerup', -32 * rows);
  };
`;
type Gestures = Window & { frame(): Promise<void>; press(type: string, dy?: number): void; flick(rows: number): Promise<void>; log: string[] };

test('a flick changes the value once, when the wheel stops', async () => {
  await h.mount(picker('value="Item 0"'));
  await h.record();
  await h.page.addScriptTag({ content: GESTURES });
  const during = await h.page.evaluate(async () => {
    const win = window as unknown as Gestures;
    await win.flick(3);
    await win.frame();
    return { value: (document.querySelector('#p') as Picker).value, log: [...win.log] };
  });
  expect(during).toEqual({ value: 'Item 0', log: [] });
  await h.settle();
  const value = await h.value();
  expect(value).not.toBe('Item 0');
  expect(await h.centred()).toEqual([value]);
  expect(await h.log()).toEqual([`input:${value}`, `change:${value}`]);
});

test('a flicked wheel that is caught by hand changes the value once, to the row it was stopped on', async () => {
  await h.mount(picker('value="Item 0"'));
  await h.record();
  await h.page.addScriptTag({ content: GESTURES });
  await h.page.evaluate(async () => {
    const win = window as unknown as Gestures;
    await win.flick(4);
    await win.frame();
    win.press('pointerdown');
    await win.frame();
    win.press('pointerup');
  });
  await h.settle();
  const value = await h.value();
  expect(await h.centred()).toEqual([value]);
  expect(await h.log()).toEqual([`input:${value}`, `change:${value}`]);
});

test('commit="release": the value changes when the finger lets go', async () => {
  await h.mount(picker('value="Item 0" commit="release"'));
  await h.record();
  await h.page.addScriptTag({ content: GESTURES });
  const at = await h.page.evaluate(async () => {
    const win = window as unknown as Gestures;
    await win.flick(3);
    return { value: (document.querySelector('#p') as Picker).value, log: [...win.log] };
  });
  expect(at.value).not.toBe('Item 0');
  expect(at.log).toEqual([`input:${at.value}`, `change:${at.value}`]);
  await h.settle();
  expect(await h.centred()).toEqual([at.value]);
  expect((await h.log()).length).toBe(2);
});

test('a cancelled press on a turning wheel goes back to the value', async () => {
  await h.mount(picker('value="Item 0"'));
  await h.record();
  await h.page.addScriptTag({ content: GESTURES });
  await h.page.evaluate(async () => {
    const win = window as unknown as Gestures;
    await win.flick(4);
    await win.frame();
    win.press('pointerdown');
    await win.frame();
    win.press('pointercancel');
  });
  await h.settle();
  expect(await h.value()).toBe('Item 0');
  expect(await h.centred()).toEqual(['Item 0']);
  expect(await h.log()).toEqual([]);
});

test('a value from code or a reset replaces a choice that is still on its way', async () => {
  await h.mount(`<form>${picker('value="Item 0" name="n"')}</form>`);
  await h.record();
  await h.page.addScriptTag({ content: GESTURES });
  for (const how of ['code', 'reset'] as const) {
    await h.page.evaluate(async (way) => {
      const win = window as unknown as Gestures;
      await win.flick(4);
      await win.frame();
      if (way === 'reset') document.querySelector('form')!.reset();
      else (document.querySelector('#p') as Picker).value = 'Item 0';
    }, how);
    await h.settle();
    expect(await h.value()).toBe('Item 0');
    expect(await h.centred()).toEqual(['Item 0']);
  }
  expect(await h.log()).toEqual([]);
});

test('the wheel follows the finger one to one and the value waits', async () => {
  await h.mount(picker('value="Item 20"'));
  await h.record();
  await drag(-64, { release: false });
  expect(await h.centred()).toEqual(['Item 22']);
  expect(await h.offset()).toBeCloseTo(-Math.sin((2 * 17 * Math.PI) / 180) * 3.3703, 1);
  expect(await h.value()).toBe('Item 20');
  expect(await h.log()).toEqual([]);
  await h.page.waitForTimeout(150);
  await h.page.mouse.up();
  await h.settle();
  expect(await h.value()).toBe('Item 22');
  expect(await h.log()).toEqual(['input:Item 22', 'change:Item 22']);
});

test('a release between two rows snaps to the nearest one', async () => {
  await h.mount(picker('value="Item 20"'));
  await drag(-42);
  await h.settle();
  expect(await h.value()).toBe('Item 21');
  expect(await h.centred()).toEqual(['Item 21']);
});

test('a flick turns on past the finger with its velocity and stops on a row', async () => {
  await h.mount(picker('value="Item 20"'));
  // Synthetic events with their own clock would not reach the velocity tracker, so this is a real, fast mouse move.
  const { x, y } = await h.middle();
  await h.page.mouse.move(x, y + 60);
  await h.page.mouse.down();
  for (let step = 1; step <= 6; step++) await h.page.mouse.move(x, y + 60 - step * 20);
  await h.page.mouse.up();
  const dragged = 20 + 120 / 32;
  await h.settle();
  const value = Number((await h.value()).slice(5));
  expect(value).toBeGreaterThan(dragged + 1);
  expect(await h.centred()).toEqual([`Item ${value}`]);
});

test('rows on the back of the wheel are not drawn', async () => {
  await h.mount(picker('value="Item 20"'));
  const drawn = await h.page.locator('#p .row').evaluateAll((rows) => rows.filter((row) => getComputedStyle(row).opacity !== '0').map((row) => row.textContent!.trim()));
  expect(drawn.sort()).toEqual(Array.from({ length: 11 }, (_, index) => `Item ${15 + index}`));
});

test('a press stops a turning wheel where it is, and the tap that did it chooses nothing else', async () => {
  await h.mount(picker('value="Item 0"'));
  // In the page, a few frames after the key: a round trip to the test takes longer than the turn.
  await h.page.evaluate(async () => {
    const wheel = document.querySelector('#p')!.shadowRoot!.querySelector('.wheel')!;
    wheel.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true, composed: true, cancelable: true }));
    for (let frame = 0; frame < 6; frame++) await new Promise((resolve) => requestAnimationFrame(resolve));
    const box = wheel.getBoundingClientRect();
    const at = { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2, bubbles: true, composed: true, cancelable: true };
    (window as unknown as { press: (type: string) => void }).press = (type) =>
      void wheel.dispatchEvent(
        type === 'click' ? new MouseEvent('click', { ...at, detail: 1 }) : new PointerEvent(type, { ...at, pointerId: 7, isPrimary: true, pointerType: 'mouse', button: 0 }),
      );
    (window as unknown as { press: (type: string) => void }).press('pointerdown');
  });
  expect(await h.value()).toBe('Item 39');
  const [held] = await h.centred();
  await h.page.waitForTimeout(200);
  expect(await h.centred()).toEqual([held!]);
  await h.page.evaluate(() => {
    for (const type of ['pointerup', 'click']) (window as unknown as { press: (type: string) => void }).press(type);
  });
  await h.settle();
  expect(held).not.toBe('Item 39');
  expect(await h.centred()).toEqual([held!]);
  expect(await h.value()).toBe(held!);
});

test('past the end the wheel stretches and comes back', async () => {
  await h.mount(picker('value="Item 0"'));
  await h.record();
  await drag(90, { release: false });
  const stretched = await h.offset();
  expect(stretched).toBeGreaterThan(0.5);
  expect(stretched).toBeLessThan(2.4);
  await h.page.waitForTimeout(150);
  await h.page.mouse.up();
  await h.settle();
  expect(await h.value()).toBe('Item 0');
  expect(await h.log()).toEqual([]);
});

test('a tap on a row turns it to the middle', async () => {
  await h.mount(picker('value="Item 20"'));
  await h.record();
  await h.page.locator('#p .row', { hasText: 'Item 22' }).click();
  await h.settle();
  expect(await h.value()).toBe('Item 22');
  expect(await h.centred()).toEqual(['Item 22']);
  expect(await h.log()).toEqual(['input:Item 22', 'change:Item 22']);
});

test('a tap beside the text works too: the band is as wide as the picker', async () => {
  await h.mount(picker('value="Item 20"'));
  const box = (await h.page.locator('#p').boundingBox())!;
  await h.page.mouse.click(box.x + 8, box.y + box.height / 2 + 32);
  await h.settle();
  expect(await h.value()).toBe('Item 21');
});

test('the mouse wheel turns the wheel, stops the page from scrolling and commits once at rest', async () => {
  await h.mount(`${picker('value="Item 20"')}<div style="height:3000px"></div>`);
  await h.record();
  const { x, y } = await h.middle();
  await h.page.mouse.move(x, y);
  for (let step = 0; step < 4; step++) await h.page.mouse.wheel(0, 24);
  await h.page.waitForFunction(() => (window as unknown as { log: string[] }).log.length > 0);
  await h.settle();
  expect(await h.value()).toBe('Item 23');
  expect(await h.log()).toEqual(['input:Item 23', 'change:Item 23']);
  expect(await h.page.evaluate(() => window.scrollY)).toBe(0);
});

test('a page scroll that passes over the picker does not turn it, and a wheel at its end leaves the scroll to the page', async () => {
  await h.mount(`<div id="other" style="height:60px">x</div>${picker('value="Item 39"')}`);
  const send = (selector: string, deltaY: number) =>
    h.page.evaluate(
      ([query, delta]) => {
        const element = query === '#p' ? document.querySelector('#p')!.shadowRoot!.querySelector('.wheel')! : document.querySelector(query as string)!;
        const box = element.getBoundingClientRect();
        const event = new WheelEvent('wheel', { deltaY: delta as number, bubbles: true, composed: true, cancelable: true, clientX: box.left + 5, clientY: box.top + 5 });
        element.dispatchEvent(event);
        return event.defaultPrevented;
      },
      [selector, deltaY] as const,
    );
  // At the last row and scrolling on.
  expect(await send('#p', 40)).toBe(false);
  await h.page.waitForTimeout(200);
  // The page scrolls first, then the cursor is over the picker.
  await send('#other', -40);
  expect(await send('#p', -40)).toBe(false);
  await h.page.waitForTimeout(200);
  expect(await send('#p', -40)).toBe(true);
});

test('gestures off: no drag and no scroll, but a tap and the keys work', async () => {
  await h.mount(picker('value="Item 20" gestures="off"'));
  await drag(-64);
  // The mouse came up two rows higher: that is a click there, not a drag.
  await h.settle();
  const after = await h.value();
  expect(['Item 20', 'Item 18']).toContain(after);
  await h.page.mouse.wheel(0, 96);
  await h.page.waitForTimeout(250);
  expect(await h.value()).toBe(after);
  await h.page.locator('#p .wheel').focus();
  await h.page.keyboard.press('Home');
  expect(await h.value()).toBe('Item 0');
});

test('arrows, page keys, Home and End move the row, and every step fires input and change once', async () => {
  await h.mount(picker('value="Item 20"'));
  await h.record();
  await h.page.locator('#p .wheel').focus();
  const seen: string[] = [];
  for (const key of ['ArrowDown', 'ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'End', 'ArrowDown', 'Home', 'ArrowUp']) {
    await h.page.keyboard.press(key);
    seen.push((await h.value()).slice(5));
  }
  expect(seen).toEqual(['21', '22', '21', '26', '21', '39', '39', '0', '0']);
  // Seven changes: the arrows at the two ends change nothing.
  expect((await h.log()).length).toBe(14);
  await h.settle();
  expect(await h.centred()).toEqual(['Item 0']);
});

test('typed letters choose a row, and typing the same letter goes on to the next one', async () => {
  const fruit = ['Apple', 'Banana', 'Blueberry', 'Cherry', 'New York'].map((text) => `<option>${text}</option>`).join('');
  await h.mount(picker('', fruit));
  await h.page.locator('#p .wheel').focus();
  await h.page.keyboard.type('b');
  expect(await h.value()).toBe('Banana');
  await h.page.keyboard.type('b');
  expect(await h.value()).toBe('Blueberry');
  await h.page.waitForTimeout(1100);
  await h.page.keyboard.type('new y');
  expect(await h.value()).toBe('New York');
});

test('a disabled choice is skipped by the keys and never stopped on', async () => {
  const options = ['A', 'B', 'C', 'D'].map((text) => `<option${text === 'B' ? ' disabled' : ''}>${text}</option>`).join('');
  await h.mount(picker('', options));
  await h.page.locator('#p .wheel').focus();
  await h.page.keyboard.press('ArrowDown');
  expect(await h.value()).toBe('C');
  await h.settle();
  await h.page.locator('#p .row', { hasText: 'B' }).click({ force: true });
  await h.settle();
  expect(['A', 'C']).toContain(await h.value());
});

test('left and right go to the wheel beside it, also in right-to-left text', async () => {
  const groups = ['One', 'Two', 'Three'].map((label) => `<optgroup label="${label}"><option>${label} a</option><option>${label} b</option></optgroup>`).join('');
  for (const [dir, keys] of [
    ['ltr', ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft']],
    ['rtl', ['ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowRight']],
  ] as const) {
    await h.mount(`<div dir="${dir}">${picker('', groups)}</div>`);
    await h.page.locator('#p .wheel').first().focus();
    const seen: (string | null)[] = [];
    for (const key of keys) {
      await h.page.keyboard.press(key);
      seen.push(await h.page.evaluate(() => document.querySelector('#p')!.shadowRoot!.activeElement!.getAttribute('aria-label')));
    }
    expect(seen).toEqual(['Two', 'Three', 'Three', 'Two']);
  }
});

test('a wheel is a listbox with one Tab stop whose active option is the chosen one, also while it still turns', async () => {
  await h.mount(`<button>before</button>${picker('value="Item 3"')}<button>after</button>`);
  expect(await h.page.getByRole('listbox', { name: 'Item' }).count()).toBe(1);
  expect(await h.active()).toEqual(['Item 3']);
  const option = h.page.locator('#p [aria-selected="true"]');
  expect([await option.getAttribute('aria-posinset'), await option.getAttribute('aria-setsize')]).toEqual(['4', '40']);
  await h.page.locator('#p .wheel').focus();
  await h.page.keyboard.press('End');
  expect(await h.active()).toEqual(['Item 39']);
  // Safari only tabs to buttons with a setting, so the way back is checked where Tab reaches them.
  if (engineName !== 'webkit') {
    await h.page.keyboard.press('Tab');
    expect(await h.page.evaluate(() => document.activeElement!.textContent)).toBe('after');
  }
});

test('a label focuses the first wheel and names the picker', async () => {
  await h.mount(`<label for="p">Fruit</label>${picker().replace('aria-label="Item"', '')}`);
  expect(await h.page.getByRole('listbox', { name: 'Fruit' }).count()).toBe(1);
  await h.page.locator('label').click();
  expect(await h.page.evaluate(() => document.activeElement!.id)).toBe('p');
});

test('axe finds nothing, flat, glass and disabled', async () => {
  await h.mount(
    `<main>${picker('value="Item 3"')}${picker('variant="glass"').replace('id="p"', 'id="q"')}${picker('disabled').replace('id="p"', 'id="r"')}</main>`,
  );
  const { violations } = await new AxeBuilder({ page: h.page }).disableRules(['page-has-heading-one', 'html-has-lang', 'document-title']).analyze();
  expect(violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.html).join(' | ')}`)).toEqual([]);
});

test('a value from code turns the wheel and fires nothing', async () => {
  await h.mount(picker('value="Item 3"'));
  await h.record();
  await h.page.evaluate(() => ((document.querySelector('#p') as Picker).value = 'Item 6'));
  await h.page.evaluate(() => (document.querySelector('#p') as Picker).updateComplete);
  expect(await h.offset()).toBeGreaterThan(0.5);
  await h.settle();
  expect(await h.centred()).toEqual(['Item 6']);
  expect(await h.log()).toEqual([]);
});

test('a value the app puts back in its listener wins', async () => {
  await h.mount(picker('value="Item 3"'));
  await h.page.evaluate(() => document.querySelector('#p')!.addEventListener('input', (event) => ((event.target as Picker).value = 'Item 3')));
  await h.page.locator('#p .wheel').focus();
  await h.page.keyboard.press('ArrowDown');
  await h.page.waitForTimeout(900);
  await h.settle();
  expect(await h.value()).toBe('Item 3');
  expect(await h.centred()).toEqual(['Item 3']);
});

test('Reduce Motion: a key jumps with a fade, and a drag still follows the finger', async () => {
  await h.page.emulateMedia({ reducedMotion: 'reduce' });
  await h.mount(picker('value="Item 3"'));
  await h.page.locator('#p .wheel').focus();
  const jump = await h.page.evaluate(async () => {
    const host = document.querySelector('#p') as Picker;
    const wheel = host.shadowRoot!.querySelector<HTMLElement>('.wheel')!;
    wheel.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, composed: true, cancelable: true }));
    await host.updateComplete;
    await host.updateComplete;
    const row = wheel.querySelector('[aria-selected="true"]')!.getBoundingClientRect();
    const box = wheel.getBoundingClientRect();
    return { away: Math.abs(row.top + row.height / 2 - box.top - box.height / 2), opacity: Number(getComputedStyle(wheel.querySelector('.rows')!).opacity) };
  });
  expect(jump.away).toBeLessThan(1);
  expect(jump.opacity).toBeLessThan(1);
  await h.settle();
  await drag(-64, { release: false });
  expect(await h.centred()).toEqual(['Item 10']);
  await h.page.mouse.up();
});

test('motion none: everything jumps', async () => {
  await h.mount(picker('value="Item 3" motion="none"'));
  await drag(-64);
  await h.page.evaluate(() => (document.querySelector('#p') as Picker).updateComplete);
  expect(Math.abs(await h.offset())).toBeLessThan(0.02);
  expect(await h.value()).toBe('Item 5');
});

test('motion, gestures, glass level and platform resolve on the component, an area and globally', async () => {
  const read = () =>
    h.page.evaluate(async () => {
      const host = document.querySelector('#p') as Picker;
      await host.updateComplete;
      const surface = host.shadowRoot!.querySelector('glass-surface') as Picker;
      await surface.updateComplete;
      return {
        reduced: host.matches(':state(motion-reduced)'),
        level: ['thin', 'thick', 'frosted', 'regular'].find((name) => surface.matches(`:state(glass-level-${name})`)),
        row: Math.round(host.shadowRoot!.querySelector('.band')!.getBoundingClientRect().height),
        touch: (host.shadowRoot!.querySelector('.base') as HTMLElement).style.touchAction,
      };
    });
  const colours = () =>
    h.page.evaluate(() => {
      const style = getComputedStyle(document.querySelector('#p')!);
      return { scheme: style.colorScheme, accent: style.getPropertyValue('--glass-color-accent').trim(), text: style.color };
    });
  const bare = picker('variant="glass"').replace('platform="ios" ', '');
  await h.mount(`<glass-config>${bare}</glass-config>`);
  expect(await read()).toMatchObject({ level: 'regular', row: 24, touch: 'pan-x' });
  await h.page.evaluate(() => window.glassWheels.configure({ motion: 'reduced', glassLevel: 'thin', platform: 'ios', gestures: false }));
  expect(await read()).toEqual({ reduced: true, level: 'thin', row: 32, touch: '' });
  await h.page.evaluate(() => {
    const area = document.querySelector('glass-config')!;
    for (const [name, value] of [['motion', 'full'], ['glass-level', 'thick'], ['platform', 'macos'], ['gestures', 'on']] as const) area.setAttribute(name, value);
  });
  expect(await read()).toEqual({ reduced: false, level: 'thick', row: 24, touch: 'pan-x' });
  await h.page.evaluate(() => {
    const host = document.querySelector('#p')!;
    for (const [name, value] of [['motion', 'reduced'], ['glass-level', 'frosted'], ['platform', 'ios'], ['gestures', 'off']] as const) host.setAttribute(name, value);
  });
  expect(await read()).toEqual({ reduced: true, level: 'frosted', row: 32, touch: '' });
  // Accent and colour scheme, at the default, the global, the area and the component step.
  const seen = [await colours()];
  await h.page.evaluate(() => window.glassWheels.configure({ accent: 'teal', colorScheme: 'dark' }));
  seen.push(await colours());
  await h.page.evaluate(() => {
    const area = document.querySelector('glass-config')!;
    area.setAttribute('accent', 'crimson');
    area.setAttribute('color-scheme', 'light');
  });
  seen.push(await colours());
  await h.page.evaluate(() => {
    const host = document.querySelector('#p')!;
    host.setAttribute('accent', 'purple');
    host.setAttribute('color-scheme', 'dark');
  });
  seen.push(await colours());
  expect(new Set(seen.map((step) => step.accent)).size).toBe(4);
  expect(seen.slice(1).map((step) => step.scheme)).toEqual(['dark', 'light', 'dark']);
  expect(seen[1]!.text).toBe(seen[3]!.text);
  expect(seen[1]!.text).not.toBe(seen[2]!.text);
});

// WebKit has no forced colours.
(engineName === 'webkit' ? test.skip : test)('forced colours: the band is a flat highlight, also for the glass look', async () => {
  await h.page.emulateMedia({ forcedColors: 'active' });
  await h.mount(picker('value="Item 3" variant="glass"'));
  expect(await h.page.locator('#p glass-surface').count()).toBe(0);
  const colours = await h.page.evaluate(() => {
    const root = document.querySelector('#p')!.shadowRoot!;
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.cssText = 'forced-color-adjust: none; background: Highlight; color: HighlightText';
    const system = getComputedStyle(probe);
    return {
      band: getComputedStyle(root.querySelector('.band')!).backgroundColor === system.backgroundColor,
      text: getComputedStyle(root.querySelector('.row.centre')!).color === system.color,
    };
  });
  expect(colours).toEqual({ band: true, text: true });
});

test('switching the renderer while a wheel turns keeps the value and the movement', async () => {
  await h.mount(picker('value="Item 3" variant="glass"'));
  await h.page.evaluate(() => window.glassWheels.useWebgl());
  await h.page.locator('#p .wheel').focus();
  for (const [renderer, key, end] of [['svg', 'End', 'Item 39'], ['webgl', 'Home', 'Item 0'], ['css', 'End', 'Item 39']] as const) {
    // In the page: the wheel must still turn when the renderer changes.
    const away = await h.page.evaluate(
      async ([name, pressed]) => {
        const host = document.querySelector('#p') as Picker;
        const wheel = host.shadowRoot!.querySelector('.wheel')!;
        wheel.dispatchEvent(new KeyboardEvent('keydown', { key: pressed, bubbles: true, composed: true, cancelable: true }));
        await new Promise((resolve) => requestAnimationFrame(resolve));
        host.setAttribute('renderer', name);
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const [row, box] = [wheel.querySelector('[aria-selected="true"]')!.getBoundingClientRect(), wheel.getBoundingClientRect()];
        return Math.abs(row.top + row.height / 2 - box.top - box.height / 2);
      },
      [renderer, key] as const,
    );
    expect(away).toBeGreaterThan(1);
    await h.settle();
    expect(await h.value()).toBe(end);
    expect(await h.centred()).toEqual([end]);
    // Only Chromium is started with a WebGL context here.
    if (renderer === 'webgl' && engineName === 'chromium') {
      await h.page.waitForFunction(() => {
        const layer = document.querySelector('#p')!.shadowRoot!.querySelector('glass-surface')!.shadowRoot!;
        return !!layer.querySelector('.layer canvas');
      });
    }
  }
});

test('disabled: no Tab stop, no keys, no drag, no tap; also through a fieldset', async () => {
  await h.mount(`<form><fieldset disabled>${picker('value="Item 3" name="n"')}</fieldset></form>`);
  expect(await h.page.locator('#p .wheel').getAttribute('tabindex')).toBeNull();
  await drag(-64);
  const { x, y } = await h.middle();
  await h.page.mouse.click(x, y + 32);
  expect(await h.value()).toBe('Item 3');
  expect(await h.formData()).toEqual([]);
  await h.page.evaluate(async () => {
    document.querySelector('fieldset')!.disabled = false;
    await (document.querySelector('#p') as Picker).updateComplete;
  });
  expect(await h.page.locator('#p .wheel').getAttribute('tabindex')).toBe('0');
  expect(await h.formData()).toEqual([['n', 'Item 3']]);
});

test('disabling a picker under the finger puts the wheel back', async () => {
  await h.mount(picker('value="Item 20"'));
  await drag(-64, { release: false });
  await h.page.evaluate(() => document.querySelector('#p')!.setAttribute('disabled', ''));
  await h.settle();
  await h.page.mouse.up();
  expect(await h.value()).toBe('Item 20');
  expect(await h.centred()).toEqual(['Item 20']);
});

test('disabling a picker while it scrolls chooses nothing', async () => {
  await h.mount(picker('value="Item 20"'));
  await h.record();
  await h.page.evaluate(() => {
    const host = document.querySelector('#p')!;
    const wheel = host.shadowRoot!.querySelector('.wheel')!;
    const box = wheel.getBoundingClientRect();
    wheel.dispatchEvent(new WheelEvent('wheel', { deltaY: 96, bubbles: true, composed: true, cancelable: true, clientX: box.left + 5, clientY: box.top + 5 }));
    host.setAttribute('disabled', '');
  });
  await h.page.waitForTimeout(200);
  await h.settle();
  expect(await h.value()).toBe('Item 20');
  expect(await h.centred()).toEqual(['Item 20']);
  expect(await h.log()).toEqual([]);
});

test('a picker taken out while it turns comes back at rest on its value', async () => {
  await h.mount(picker('value="Item 3"'));
  await h.page.locator('#p .wheel').focus();
  await h.page.keyboard.press('End');
  await h.page.evaluate(async () => {
    const host = document.querySelector('#p') as Picker;
    host.remove();
    await new Promise((resolve) => setTimeout(resolve, 50));
    document.body.append(host);
    await host.updateComplete;
  });
  expect(Math.abs(await h.offset())).toBeLessThan(0.02);
  expect(await h.centred()).toEqual(['Item 39']);
});

test('the text settings make the rows higher, and the wheel with them', async () => {
  await h.mount(picker('value="Item 3"'));
  const height = () => h.page.locator('#p').evaluate((host) => host.getBoundingClientRect().height);
  const before = await height();
  await h.page.evaluate(async () => {
    window.glassWheels.configure({ textScale: 1.5 });
    await (document.querySelector('#p') as Picker).updateComplete;
  });
  expect((await height()) / before).toBeCloseTo(1.5, 1);
});
