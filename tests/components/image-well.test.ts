// glass-image-well (S30): pick, drop, paste and clear a file; form, validity, src fallback, keys, accessibility.
import { expect, test } from 'bun:test';
import { colorImageHarness, type Control } from './color-image-harness';

const t = colorImageHarness();
const WELL = 'glass-image-well';

/** A 1x1 PNG. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const png = (name: string) => ({ name, mimeType: 'image/png', buffer: PNG });

/** Sends a native drag event with files over the wrapped input. Returns whether it was cancelled (taken). */
const drag = (type: string, files: [name: string, mime: string][]) =>
  t.page.evaluate(
    ([eventType, list]) => {
      const transfer = new DataTransfer();
      for (const [name, mime] of list) transfer.items.add(new File(['x'], name, { type: mime }));
      const target = document.querySelector('glass-image-well')!.shadowRoot!.querySelector('.control')!;
      return !target.dispatchEvent(new DragEvent(eventType, { bubbles: true, composed: true, cancelable: true, dataTransfer: transfer }));
    },
    [type, files] as const,
  );

const setFile = (name: string) =>
  t.page.evaluate((n) => ((document.querySelector('glass-image-well') as Control).file = new File(['x'], n, { type: 'image/png' })), name);

const imageSrc = () => t.page.evaluate(() => (document.querySelector('glass-image-well')!.shadowRoot!.querySelector('glass-image') as (HTMLElement & { src: string }) | null)?.src ?? null);

test('a picked file: input then change, the file in the form, the picture in the box', async () => {
  await t.mount(`<form><${WELL} name="photo" aria-label="Photo"></${WELL}></form>`);
  await t.record(WELL);
  expect(await t.formData()).toEqual([]);
  await t.page.locator(`${WELL} input`).setInputFiles(png('cat.png'));
  expect(await t.log()).toEqual(['input:cat.png', 'change:cat.png']);
  expect(await t.formData()).toEqual([['photo', 'cat.png:image/png']]);
  expect(await imageSrc()).toStartWith('blob:');
});

test('a click, a click on its label, click(), Enter and Space open the file dialog', async () => {
  await t.mount(`<label for="p">Photo</label><${WELL} id="p"></${WELL}>`);
  // One listener for the whole test, set up before the first key: `waitForEvent` next to the action starts to catch dialogs only while
  // the key is already on its way, and on a slow machine it misses one (also with a plain file input).
  let dialogs = 0;
  t.page.on('filechooser', () => dialogs++);
  await t.page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
  const opens = async (act: () => Promise<unknown>) => {
    const before = dialogs;
    await act();
    for (let i = 0; i < 100 && dialogs === before; i++) await t.page.waitForTimeout(50);
    expect(dialogs).toBe(before + 1);
  };
  await opens(() => t.page.locator(WELL).click());
  await opens(() => t.page.locator('label').click());
  await opens(() => t.page.evaluate(() => (document.querySelector('glass-image-well') as HTMLElement).click()));
  await t.page.evaluate(() => (document.querySelector('glass-image-well') as HTMLElement).focus());
  await opens(() => t.page.keyboard.press(' '));
  await t.page.evaluate(() => (document.querySelector('glass-image-well') as HTMLElement).focus());
  await opens(() => t.page.keyboard.press('Enter'));
});

test('a dropped file is taken: the highlight, the native events outside, input and change', async () => {
  await t.mount(`<form><${WELL} name="photo" aria-label="Photo"></${WELL}></form>`);
  await t.record(WELL);
  await t.page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { seen: string[] }).seen = seen;
    for (const type of ['dragenter', 'drop']) document.addEventListener(type, () => seen.push(type));
  });
  const target = () => t.page.locator(WELL).evaluate((el) => el.matches(':state(drop-target)'));
  expect(await drag('dragenter', [['cat.png', 'image/png']])).toBe(true);
  expect(await drag('dragover', [['cat.png', 'image/png']])).toBe(true);
  expect(await target()).toBe(true);
  expect(await drag('drop', [['notes.txt', 'text/plain'], ['cat.png', 'image/png'], ['dog.png', 'image/png']])).toBe(true);
  expect(await target()).toBe(false);
  expect(await t.log()).toEqual(['input:cat.png', 'change:cat.png']);
  expect(await t.formData()).toEqual([['photo', 'cat.png:image/png']]);
  expect(await t.page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(['dragenter', 'drop']);
  // The native input holds the file too, so assistive technology reads its name.
  expect(await t.page.locator(`${WELL} input`).evaluate((el) => (el as HTMLInputElement).files![0]!.name)).toBe('cat.png');
});

test('a drop that does not fit accept, and a drag without files, change nothing', async () => {
  await t.mount(`<${WELL} aria-label="Photo" accept=".jpg, image/png"></${WELL}>`);
  await t.record(WELL);
  await drag('drop', [['a.gif', 'image/gif']]);
  expect(await t.log()).toEqual([]);
  expect(await drag('dragenter', [])).toBe(false);
  await drag('drop', [['A.JPG', '']]);
  expect(await t.value(WELL)).toBe('A.JPG');
});

test('Delete, Backspace and the clear button clear it, and it goes back to src', async () => {
  await t.mount(`<form><${WELL} name="photo" aria-label="Photo" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="Old"></${WELL}></form>`);
  await t.record(WELL);
  const old = await imageSrc();
  for (const key of ['Delete', 'Backspace']) {
    await setFile('cat.png');
    await t.page.evaluate(() => (document.querySelector('glass-image-well') as HTMLElement).focus());
    await t.page.keyboard.press(key);
    expect(await t.formData()).toEqual([]);
  }
  await setFile('cat.png');
  await t.page.getByRole('button', { name: 'Clear image' }).click();
  expect(await t.log()).toEqual(['input:', 'change:', 'input:', 'change:', 'input:', 'change:']);
  expect(await imageSrc()).toBe(old);
  expect(await t.page.locator(`${WELL} .clear`).count()).toBe(0);
  expect(await t.page.evaluate(() => document.querySelector('glass-image-well')!.shadowRoot!.activeElement?.localName)).toBe('input');
  // Nothing to clear: no event.
  await t.page.keyboard.press('Delete');
  expect((await t.log()).length).toBe(6);
});

test('a pasted image is taken, pasted text is left alone', async () => {
  await t.mount(`<${WELL} aria-label="Photo"></${WELL}>`);
  await t.record(WELL);
  const paste = (name: string, type: string) =>
    t.page.evaluate(
      ([n, mime]) => {
        const transfer = new DataTransfer();
        transfer.items.add(new File(['x'], n!, { type: mime! }));
        const event = new ClipboardEvent('paste', { bubbles: true, composed: true, cancelable: true, clipboardData: transfer });
        // Firefox makes its own empty data for a synthetic event.
        if (!event.clipboardData?.files.length) Object.defineProperty(event, 'clipboardData', { value: transfer });
        document.querySelector('glass-image-well')!.shadowRoot!.querySelector('.control')!.dispatchEvent(event);
        return event.defaultPrevented;
      },
      [name, type],
    );
  expect(await paste('a.txt', 'text/plain')).toBe(false);
  expect(await paste('image.png', 'image/png')).toBe(true);
  expect(await t.log()).toEqual(['input:image.png', 'change:image.png']);
});

test('file and value from code fire nothing; value can only clear', async () => {
  await t.mount(`<form><${WELL} name="photo" aria-label="Photo"></${WELL}></form>`);
  await t.record(WELL);
  await setFile('cat.png');
  expect(await t.formData()).toEqual([['photo', 'cat.png:image/png']]);
  const values = await t.page.evaluate(() => {
    const el = document.querySelector('glass-image-well') as Control;
    el.value = 'other.png';
    const kept = el.value;
    el.value = '';
    return [kept, el.value, el.file];
  });
  expect(values).toEqual(['cat.png', '', null]);
  expect(await t.formData()).toEqual([]);
  expect(await t.log()).toEqual([]);
});

test('required, reset, restore and disabled', async () => {
  await t.mount(`<form><fieldset><${WELL} name="photo" required aria-label="Photo"></${WELL}></fieldset></form>`);
  const valid = () => t.page.evaluate(() => [document.querySelector('form')!.checkValidity(), (document.querySelector('glass-image-well') as Control).validity.valueMissing]);
  expect(await valid()).toEqual([false, true]);
  await setFile('cat.png');
  expect(await valid()).toEqual([true, false]);
  await t.page.evaluate(() => document.querySelector('form')!.reset());
  expect(await t.formData()).toEqual([]);
  expect(await valid()).toEqual([false, true]);
  await t.page.evaluate(() => (document.querySelector('glass-image-well') as Control).formStateRestoreCallback(new File(['x'], 'back.png', { type: 'image/png' }), 'restore'));
  expect(await t.formData()).toEqual([['photo', 'back.png:image/png']]);
  await t.page.evaluate(() => (document.querySelector('fieldset')!.disabled = true));
  expect(await t.formData()).toEqual([]);
  expect(await drag('dragenter', [['cat.png', 'image/png']])).toBe(false);
  await t.page.evaluate(() => (document.querySelector('fieldset')!.disabled = false));
  await t.page.evaluate(() => (document.querySelector('glass-image-well') as Control).setCustomValidity('No'));
  expect((await valid())[0]).toBe(false);
});

test('the object URL is released on a new file and on disconnect, and made again on connect', async () => {
  await t.mount(`<${WELL} aria-label="Photo"></${WELL}>`);
  const counts = await t.page.evaluate(async () => {
    const live = new Set<string>();
    const { createObjectURL, revokeObjectURL } = URL;
    URL.createObjectURL = (object) => {
      const url = createObjectURL.call(URL, object);
      live.add(url);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      live.delete(url);
      revokeObjectURL.call(URL, url);
    };
    const el = document.querySelector('glass-image-well') as Control;
    const out: number[] = [];
    for (const name of ['a.png', 'b.png']) {
      el.file = new File(['x'], name, { type: 'image/png' });
      await el.updateComplete;
      out.push(live.size);
    }
    // Set and removed in one task: the update that is still to come makes no URL.
    el.file = new File(['x'], 'gone.png', { type: 'image/png' });
    el.remove();
    await el.updateComplete;
    out.push(live.size);
    document.body.append(el);
    await el.updateComplete;
    out.push(live.size);
    // Dropping still works after the move.
    const transfer = new DataTransfer();
    transfer.items.add(new File(['x'], 'c.png', { type: 'image/png' }));
    el.shadowRoot!.querySelector('.control')!.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    return [...out, el.value];
  });
  expect(counts).toEqual([1, 1, 0, 1, 'c.png']);
});

test('settings: the size follows control-size and platform at every level', async () => {
  await t.page.evaluate(() => window.glassColorImage.configure({ platform: 'macos' }));
  await t.mount(`<${WELL} aria-label="a"></${WELL}><glass-config platform="ios"><${WELL} aria-label="b"></${WELL}><${WELL} aria-label="c" control-size="small"></${WELL}></glass-config>`);
  expect(await t.page.locator(WELL).evaluateAll((all) => all.map((el) => (el as HTMLElement).offsetWidth))).toEqual([64, 96, 72]);
});

test('axe finds nothing, empty and with a file', async () => {
  await t.mount(`<label for="p">Photo</label><${WELL} id="p"></${WELL}>`);
  expect(await t.axe()).toEqual([]);
  await setFile('cat.png');
  expect(await t.axe()).toEqual([]);
});
