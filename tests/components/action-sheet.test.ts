// glass-action-sheet (S21, C4-17): presentation by platform and width, place and arrow, actions, the cancel that is always there, focus, motion, axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { expect, test } from 'bun:test';
import AxeBuilder from '@axe-core/playwright';
import type { GlassActionSheet } from '../../packages/core/src/index';
import { DESKTOP, engineName, PHONE, TABLET, useDialogs } from './anchored-dialog-harness';

const h = useDialogs();

const ACTIONS = '<glass-button value="save">Save draft</glass-button><glass-button button-role="destructive" value="delete">Delete draft</glass-button>';

function markup(attributes = '', actions = ACTIONS, opener = 'margin: 100px 0 0 400px'): string {
  return `<button id="opener" type="button" commandfor="d" command="--show" style="${opener}">Open</button>
    <glass-action-sheet id="d" heading="Keep this draft?" message="You can finish it later." ${attributes}>${actions}</glass-action-sheet>`;
}

const show = async (): Promise<void> => {
  await h.page.click('#opener');
  await h.rest();
};

const call = <T>(fn: (el: GlassActionSheet) => T): Promise<Awaited<T>> =>
  h.page.evaluate(`(${fn.toString()})(document.getElementById('d'))`) as Promise<Awaited<T>>;

// Presentation

test('iOS in compact width: a stack at the bottom edge', async () => {
  await h.mount(markup('', ACTIONS, ''));
  await show();
  expect(await h.state('placement-bottom')).toBe(true);
  const box = await h.box('dialog', true);
  expect(Math.round(box.bottom)).toBe(844 - 16);
  expect(Math.round(box.left)).toBe(16);
  expect(Math.round(box.width)).toBe(390 - 32);
  expect(await call((el) => el.shadowRoot!.querySelector('dialog')!.matches(':modal'))).toBe(true);
});

test('iOS in regular width: a popover below its source, with an arrow at the centre of the source', async () => {
  await h.openPage(TABLET);
  await h.mount(markup());
  await show();
  expect(await h.state('placement-anchored')).toBe(true);
  const source = await h.box('#opener');
  const box = await h.box('dialog', true);
  // The gap (5) and the arrow (13).
  expect(Math.round(box.top - source.bottom)).toBe(18);
  expect(Math.round(box.width)).toBe(300);
  const tail = await call((el) => (el.shadowRoot!.querySelector('glass-surface') as unknown as { tail: { side: string; offset: number } }).tail);
  expect(tail.side).toBe('top');
  expect(Math.abs(box.left + tail.offset - (source.left + source.width / 2))).toBeLessThanOrEqual(1);
});

test('the popover goes above a source at the bottom and stays inside the window at an edge', async () => {
  await h.openPage(TABLET);
  await h.mount(markup('', ACTIONS, 'position: fixed; bottom: 10px; right: 0'));
  await show();
  const source = await h.box('#opener');
  const box = await h.box('dialog', true);
  expect(Math.round(source.top - box.bottom)).toBe(18);
  expect(Math.round(box.right)).toBe(1000 - 5);
  expect(await call((el) => (el.shadowRoot!.querySelector('glass-surface') as unknown as { tail: { side: string } }).tail.side)).toBe('bottom');
});

test('the popover follows its source when the window changes size', async () => {
  await h.openPage(TABLET);
  await h.mount(markup('', ACTIONS, 'position: fixed; top: 20px; right: 200px'));
  await show();
  const before = await h.box('dialog', true);
  await h.page.setViewportSize({ width: 900, height: 800 });
  await h.page.waitForFunction((left) => document.getElementById('d')!.shadowRoot!.querySelector('dialog')!.getBoundingClientRect().left < left - 50, before.left);
  expect(Math.round(before.left - (await h.box('dialog', true)).left)).toBe(100);
});

test('macOS: an alert in the middle of the window, with the role alertdialog', async () => {
  await h.openPage(DESKTOP);
  await h.mount(markup());
  await show();
  expect(await h.state('placement-centred')).toBe(true);
  const box = await h.box('dialog', true);
  expect(Math.round(box.left + box.width / 2)).toBe(500);
  expect(Math.round(box.width)).toBe(260);
  expect(await call((el) => el.shadowRoot!.querySelector('dialog')!.getAttribute('role'))).toBe('alertdialog');
});

test('presentation forces a look, an invalid one warns and is auto', async () => {
  await h.openPage(DESKTOP);
  await h.mount(markup('presentation="stack"'));
  await show();
  expect(await h.state('placement-bottom')).toBe(true);
  await h.mount(markup('presentation="drawer"'));
  await show();
  expect(await h.state('placement-centred')).toBe(true);
  expect(h.warnings.some((w) => /Invalid presentation "drawer"/.test(w))).toBe(true);
});

test('sheet-by="container" uses the width of the container', async () => {
  await h.openPage(TABLET);
  await h.mount(`<div style="container: glass-layout / inline-size; width: 400px">${markup('sheet-by="container"', ACTIONS, '')}</div>`);
  await show();
  expect(await h.state('placement-bottom')).toBe(true);
});

test('a popover without a source is centred and has no arrow; the source property and show(source) give it one', async () => {
  await h.openPage(TABLET);
  await h.mount(markup());
  await call((el) => el.show());
  await h.rest();
  expect(await h.state('placement-centred')).toBe(true);
  expect(await call((el) => (el.shadowRoot!.querySelector('glass-surface') as unknown as { tail: unknown }).tail)).toBe(null);
  await call((el) => el.close());
  await call((el) => {
    el.source = document.getElementById('opener');
    return el.show();
  });
  await h.rest();
  expect(await h.state('placement-anchored')).toBe(true);
  await call((el) => el.close());
  await call((el) => {
    el.source = null;
    return el.show(document.getElementById('opener')!);
  });
  await h.rest();
  expect(await h.state('placement-anchored')).toBe(true);
});

// Actions

test('an action closes the sheet with its value and no cancel event', async () => {
  await h.mount(markup());
  await show();
  await h.page.click('glass-button[value="delete"]');
  expect(await h.closed()).toBe('delete');
  expect(await h.log()).toContain('close:delete');
  expect(await h.log()).not.toContain('cancel');
});

test('a disabled, loading or prevented action chooses nothing; a native button works', async () => {
  await h.mount(markup('', '<glass-button id="x" disabled>A</glass-button><glass-button id="y" loading>B</glass-button><button id="z">C</button><button>Fine</button>'));
  await show();
  await h.page.evaluate(() => {
    document.getElementById('z')!.addEventListener('click', (event) => event.preventDefault());
    for (const id of ['x', 'y', 'z']) document.getElementById(id)!.click();
  });
  await h.page.waitForTimeout(100);
  expect(await call((el) => el.open)).toBe(true);
  await h.page.click('text=Fine');
  expect(await h.closed()).toBe('Fine');
});

test('the destructive action is on top and cancel is at the bottom', async () => {
  await h.mount(markup());
  await show();
  const remove = await h.box('glass-button[value="delete"]');
  const save = await h.box('glass-button[value="save"]');
  const cancel = await h.box('[part="cancel"]', true);
  expect(remove.bottom).toBeLessThan(save.top);
  expect(save.bottom).toBeLessThan(cancel.top);
  expect([remove.height, save.height, cancel.height].map(Math.round)).toEqual([48, 48, 48]);
  expect(Math.round(cancel.top - save.bottom)).toBe(8);
});

// Cancel

for (const [name, options, attributes, button] of [
  ['stack', PHONE, '', true],
  ['popover', TABLET, '', false],
  ['popover with cancel-button="always"', TABLET, 'cancel-button="always"', true],
  ['alert', DESKTOP, '', true],
] as const) {
  test(`there is always a way to cancel: ${button ? 'the button, ' : ''}Esc and a tap outside close the ${name} with "cancel"`, async () => {
    await h.openPage(options);
    await h.mount(markup(attributes));
    await show();
    expect((await h.box('[part="cancel"]', true)).height > 0).toBe(button);
    if (button) {
      await h.page.evaluate(() => (document.getElementById('d')!.shadowRoot!.querySelector('[part="cancel"]') as HTMLElement).click());
      expect(await h.closed()).toBe('cancel');
      await show();
    }
    await h.page.keyboard.press('Escape');
    expect(await h.closed()).toBe('cancel');
    expect(await h.log()).toContain('cancel');
    await show();
    await h.page.mouse.click(3, 3);
    expect(await h.closed()).toBe('cancel');
  });
}

test('an own cancel button takes the place of the built-in one, with its value', async () => {
  await h.mount(markup('', `<glass-button button-role="cancel" value="keep">Keep editing</glass-button>${ACTIONS}`));
  await show();
  expect((await h.box('[part="cancel"]', true)).height).toBe(0);
  expect((await h.box('[value="keep"]')).top).toBeGreaterThan((await h.box('[value="save"]')).bottom);
  await h.page.keyboard.press('Escape');
  expect(await h.closed()).toBe('keep');
  // Without it the built-in one is back.
  await h.page.evaluate(() => document.querySelector('[value="keep"]')!.remove());
  await show();
  expect(Math.round((await h.box('[part="cancel"]', true)).height)).toBe(48);
});

test('a popover that a tap outside does not close has the built-in cancel button', async () => {
  await h.openPage(TABLET);
  for (const closedby of ['closerequest', 'none']) {
    await h.mount(markup(`closedby="${closedby}"`));
    await show();
    expect(await h.state('placement-anchored')).toBe(true);
    expect((await h.box('[part="cancel"]', true)).height).toBeGreaterThan(0);
    await h.page.evaluate(() => (document.getElementById('d')!.shadowRoot!.querySelector('[part="cancel"]') as HTMLElement).click());
    expect(await h.closed()).toBe('cancel');
  }
});

test('an own cancel button is shown in the popover too', async () => {
  await h.openPage(TABLET);
  await h.mount(markup('', `${ACTIONS}<glass-button button-role="cancel" value="keep">Keep editing</glass-button>`));
  await show();
  expect(await h.state('placement-anchored')).toBe(true);
  expect((await h.box('[value="keep"]')).height).toBeGreaterThan(0);
  await h.page.click('[value="keep"]');
  expect(await h.closed()).toBe('keep');
});

test('an own cancel button that cannot be pressed does not take the place of the built-in one', async () => {
  await h.mount(markup('', `${ACTIONS}<glass-button button-role="cancel" value="keep" disabled>Keep editing</glass-button>`));
  await show();
  expect((await h.box('[part="cancel"]', true)).height).toBeGreaterThan(0);
  await h.page.keyboard.press('Escape');
  expect(await h.closed()).toBe('cancel');
  // It is enabled while the sheet is open.
  await show();
  await h.page.evaluate(() => document.querySelector('[value="keep"]')!.removeAttribute('disabled'));
  await h.page.waitForFunction(() => document.getElementById('d')!.shadowRoot!.querySelector('[part="cancel"]')!.getBoundingClientRect().height === 0);
  await h.page.keyboard.press('Escape');
  expect(await h.closed()).toBe('keep');
});

test('native buttons: a destructive one is red, a disabled one is dimmed', async () => {
  await h.mount(markup('', '<button id="n">Save</button><button id="r" button-role="destructive">Delete</button><button id="x" disabled>Copy</button>'));
  await show();
  const looks = await h.page.evaluate(() => {
    const probe = document.createElement('span');
    document.getElementById('n')!.parentElement!.append(probe);
    probe.style.color = 'var(--glass-color-red-text)';
    const red = getComputedStyle(probe).color;
    probe.remove();
    return { red, ...Object.fromEntries(['n', 'r', 'x'].map((id) => [id, [getComputedStyle(document.getElementById(id)!).color, getComputedStyle(document.getElementById(id)!).opacity]])) } as unknown as Record<string, string[]> & { red: string };
  });
  expect(looks.r![0]).toBe(looks.red);
  expect(looks.n![0]).not.toBe(looks.red);
  expect([looks.n![1], looks.x![1]]).toEqual(['1', '0.5']);
});

test('a full stack stays inside the safe areas', async () => {
  await h.openPage({ viewport: { width: 390, height: 500 }, hasTouch: true });
  await h.page.evaluate(() => {
    document.documentElement.style.setProperty('--glass-env-safe-area-inset-top', '47px');
    document.documentElement.style.setProperty('--glass-env-safe-area-inset-bottom', '34px');
  });
  await h.mount(markup('', Array.from({ length: 12 }, (_, i) => `<glass-button>Folder ${i}</glass-button>`).join(''), ''));
  await show();
  const box = await h.box('dialog', true);
  expect(Math.round(box.top)).toBe(47);
  expect(Math.round(box.bottom)).toBe(500 - 34);
});

test('preventDefault on cancel keeps the sheet open, requestClose(value) keeps its value', async () => {
  await h.mount(markup());
  await show();
  await call((el) => el.addEventListener('cancel', (event) => event.preventDefault(), { once: true }));
  await h.page.keyboard.press('Escape');
  await h.page.waitForTimeout(150);
  expect(await call((el) => [el.open, el.returnValue])).toEqual([true, '']);
  await call((el) => el.requestClose('x'));
  expect(await h.closed()).toBe('x');
});

test('cancel-label sets the label', async () => {
  await h.mount(markup('cancel-label="Annuleer"'));
  expect(await call((el) => el.shadowRoot!.querySelector('[part="cancel"]')!.textContent!.trim())).toBe('Annuleer');
});

test('with more actions than fit the list scrolls and cancel stays in view', async () => {
  await h.openPage({ viewport: { width: 390, height: 420 }, hasTouch: true });
  await h.mount(markup('', Array.from({ length: 12 }, (_, i) => `<glass-button>Folder ${i}</glass-button>`).join(''), ''));
  await show();
  const cancel = await h.box('[part="cancel"]', true);
  expect(cancel.bottom).toBeLessThanOrEqual(420 - 16);
  expect((await h.box('dialog', true)).top).toBeGreaterThanOrEqual(15);
  expect(await call((el) => {
    const scroll = el.shadowRoot!.querySelector('.scroll')!;
    return scroll.scrollHeight > scroll.clientHeight;
  })).toBe(true);
});

// Focus, name, motion

test('focus: the first action that does not destroy, else cancel; it returns to the opener', async () => {
  await h.mount(markup('', '<glass-button button-role="destructive" value="delete">Delete</glass-button><glass-button value="save">Save</glass-button>'));
  await h.page.focus('#opener');
  await show();
  expect(await h.active()).toBe('save');
  await h.page.keyboard.press('Escape');
  await h.closed();
  await h.page.waitForFunction(() => document.activeElement?.id === 'opener');
  await h.page.evaluate(() => document.querySelector('[value="save"]')!.remove());
  await show();
  expect(await h.active()).toBe('Cancel');
  await h.page.keyboard.press('Enter');
  expect(await h.closed()).toBe('cancel');
});

test('named by the heading, described by the message, axe clean', async () => {
  await h.mount(markup());
  await show();
  await h.page.getByRole('dialog', { name: 'Keep this draft?' }).waitFor();
  const results = await new AxeBuilder({ page: h.page }).include('#d').disableRules(['color-contrast']).analyze();
  expect(results.violations.map((v) => v.id)).toEqual([]);
});

for (const [presentation, options] of [['stack', PHONE], ['popover', TABLET], ['alert', DESKTOP]] as const) {
  test(`full motion moves the ${presentation}, Reduce Motion and motion="none" do not, on enter and on exit`, async () => {
    await h.openPage(options);
    for (const motion of ['full', 'reduced', 'none']) {
      await h.mount(markup(`motion="${motion}" presentation="${presentation}"`));
      const [enter, exit] = await call(async (el) => {
        const dialog = el.shadowRoot!.querySelector('dialog')!;
        const watch = async (): Promise<number> => {
          const seen = new Set<string>();
          for (let i = 0; i < 12 && dialog.open; i++) {
            const style = getComputedStyle(dialog);
            seen.add(`${style.translate}|${style.scale}`);
            await new Promise((resolve) => requestAnimationFrame(resolve));
          }
          return seen.size;
        };
        await el.show(document.getElementById('opener')!);
        const entered = await watch();
        await new Promise((resolve) => setTimeout(resolve, 900));
        const closing = el.close();
        const exited = await watch();
        await closing;
        return [entered, exited];
      });
      if (motion === 'full') {
        expect(enter!).toBeGreaterThan(1);
        // Only the stack moves on exit; the popover and the alert fade.
        if (presentation === 'stack') expect(exit!).toBeGreaterThan(1);
      } else {
        expect(enter!).toBe(1);
        expect(exit!).toBeLessThanOrEqual(1);
      }
    }
  });
}

test('opened again during its exit: it stays open, at the new source, and closes once', async () => {
  await h.openPage(TABLET);
  await h.mount(markup());
  await show();
  await h.page.evaluate(async () => {
    const other = document.createElement('button');
    other.id = 'other';
    other.style.cssText = 'position: fixed; top: 300px; left: 700px; width: 80px; height: 30px';
    document.body.append(other);
    const el = document.getElementById('d') as GlassActionSheet;
    void el.close('first');
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await el.show(other);
  });
  await h.rest();
  expect(await call((el) => el.open)).toBe(true);
  const source = await h.box('#other');
  const box = await h.box('dialog', true);
  expect(Math.round(box.left + box.width / 2)).toBe(Math.round(source.left + source.width / 2));
  expect((await h.log()).filter((entry) => entry.startsWith('close'))).toEqual([]);
  await h.page.click('glass-button[value="save"]');
  expect(await h.closed()).toBe('save');
  expect((await h.log()).filter((entry) => entry.startsWith('close'))).toEqual(['close:save']);
});

test('an opener that is removed while the sheet is open: it stays usable, centred after a resize, and closes without an error', async () => {
  await h.openPage(TABLET);
  await h.mount(markup());
  await show();
  await h.page.evaluate(() => document.getElementById('opener')!.remove());
  await h.page.setViewportSize({ width: 900, height: 800 });
  await h.page.waitForFunction(() => document.getElementById('d')!.matches(':state(placement-centred)'));
  await h.page.keyboard.press('Escape');
  expect(await h.closed()).toBe('cancel');
});

test('opened from a sheet it stacks on it: the sheet stays, and gets the focus back', async () => {
  await h.mount(`<glass-sheet id="s" aria-label="Mail">${markup('', ACTIONS, '')}</glass-sheet>`);
  await h.page.evaluate(() => (document.getElementById('s') as unknown as { show(): Promise<boolean> }).show());
  await h.page.waitForTimeout(700);
  await show();
  const open = (): Promise<boolean[]> => h.page.evaluate(() => ['s', 'd'].map((id) => (document.getElementById(id) as GlassActionSheet).open));
  expect(await open()).toEqual([true, true]);
  await h.page.keyboard.press('Escape');
  expect(await h.closed()).toBe('cancel');
  expect(await open()).toEqual([true, false]);
  await h.page.waitForFunction(() => document.activeElement?.id === 'opener');
});

// The colour only, not a contrast: on a white page white text on this level is below 4.5:1 (G24b-t, S21-m).
test('the clear level on a light page: the text and the labels are white, like the alert (S21-m)', async () => {
  await h.mount(markup('glass-level="clear"', `${ACTIONS}<button id="n">Native</button>`));
  await show();
  const colours = await call((el) => {
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const bytes = (colour: string): number[] => {
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = colour;
      canvas.fillRect(0, 0, 1, 1);
      return [...canvas.getImageData(0, 0, 1, 1).data];
    };
    const label = (button: Element): string => getComputedStyle(button.shadowRoot!.querySelector('.label')!).color;
    return [
      getComputedStyle(el.shadowRoot!.querySelector('.heading')!).color,
      getComputedStyle(el.shadowRoot!.querySelector('.message')!).color,
      label(document.querySelector('[value="save"]')!),
      label(document.querySelector('[value="delete"]')!),
      label(el.shadowRoot!.querySelector('[part="cancel"]')!),
      getComputedStyle(document.getElementById('n')!).color,
    ].map(bytes);
  });
  for (const colour of colours) expect(colour).toEqual([255, 255, 255, 255]);
});

test('Reduce Motion by the OS does not move the stack', async () => {
  for (const motion of ['auto']) {
    await h.openPage({ ...PHONE, reducedMotion: 'reduce' });
    await h.mount(markup(`motion="${motion}"`));
    const moved = await call(async (el) => {
      const opened = el.show();
      const seen = new Set<string>();
      await opened;
      for (let i = 0; i < 12; i++) {
        const style = getComputedStyle(el.shadowRoot!.querySelector('dialog')!);
        seen.add(`${style.translate}|${style.scale}`);
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
      return seen.size;
    });
    expect(moved).toBe(1);
    await call((el) => el.close());
  }
});

test('the renderer and the glass level switch live: the sheet stays open and keeps the focus', async () => {
  await h.mount(markup());
  await show();
  for (const [name, value] of [['renderer', 'svg'], ['renderer', 'webgl'], ['glass-level', 'clear'], ['renderer', 'css']] as const) {
    await h.page.evaluate(([n, v]) => document.getElementById('d')!.setAttribute(n, v), [name, value] as const);
    await h.rest();
    expect(await call((el) => el.open)).toBe(true);
    expect(await h.active()).toBe('save');
  }
  expect((await h.log()).some((entry) => entry.startsWith('close'))).toBe(false);
});

test('forced colours: a popover without an arrow, with a line around it', async () => {
  // Only Chromium and Firefox emulate forced colours.
  if (engineName === 'webkit') return;
  await h.openPage({ ...TABLET, forcedColors: 'active' });
  await h.mount(markup());
  await show();
  expect(await h.state('placement-anchored')).toBe(true);
  const look = await call((el) => ({
    tail: (el.shadowRoot!.querySelector('glass-surface') as unknown as { tail: unknown }).tail,
    border: getComputedStyle(el.shadowRoot!.querySelector('dialog')!).borderTopStyle,
  }));
  expect(look).toEqual({ tail: null, border: 'solid' });
});

test('a sheet that is removed while open lets go of the page', async () => {
  await h.openPage(TABLET);
  // Counts the resize listeners of the window that are on.
  await h.page.evaluate(() => {
    const on = new Set<unknown>();
    Object.assign(window, { __resize: on });
    const { addEventListener, removeEventListener } = window;
    window.addEventListener = function (this: Window, type: string, listener: unknown, ...rest: unknown[]) {
      if (type === 'resize') on.add(listener);
      return Reflect.apply(addEventListener, window, [type, listener, ...rest]);
    } as typeof window.addEventListener;
    window.removeEventListener = function (this: Window, type: string, listener: unknown, ...rest: unknown[]) {
      if (type === 'resize') on.delete(listener);
      return Reflect.apply(removeEventListener, window, [type, listener, ...rest]);
    } as typeof window.removeEventListener;
  });
  const listeners = (): Promise<number> => h.page.evaluate(() => (window as unknown as { __resize: Set<unknown> }).__resize.size);
  await h.mount(markup());
  const before = await listeners();
  await show();
  expect(await listeners()).toBe(before + 1);
  await h.page.evaluate(() => document.getElementById('d')!.remove());
  expect(await listeners()).toBeLessThanOrEqual(before);
  expect(await h.page.evaluate(() => document.documentElement.style.overflow)).toBe('');
});

test('no action warns in development', async () => {
  await h.mount(markup('', ''));
  await show();
  expect(h.warnings.some((w) => /no action besides cancel/.test(w))).toBe(true);
});
