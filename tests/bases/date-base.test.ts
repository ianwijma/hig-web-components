// Date base (S27, B5): value format, min, max, step and locale on a bare subclass. The calendar maths is in tests/locale/date-value.test.ts.
import { expect, test } from 'bun:test';
import { wheelHarness, type Picker } from './wheel-harness';

const h = wheelHarness();

type TestDate = Picker & { read(): { minutes: number | null; allowed: boolean; month: string; locale: string; step: number } };

const read = () => h.page.evaluate(() => (document.querySelector('#p') as unknown as TestDate).read());

test('the value has the format of the native input of its kind, and text that is no date is no value', async () => {
  await h.mount(
    '<glass-test-date id="a" value="2026-12-24"></glass-test-date><glass-test-date id="b" kind="time" value="09:05"></glass-test-date><glass-test-date id="c" kind="date-time" value="2026-12-24T09:05"></glass-test-date><glass-test-date id="d" value="2026-02-30"></glass-test-date><glass-test-date id="e"></glass-test-date>',
  );
  const seen = await h.page.evaluate(() => [...document.querySelectorAll('glass-test-date')].map((e) => [(e as Picker).value, (e as Picker).valueAsNumber]));
  expect(seen).toEqual([
    ['2026-12-24', Date.UTC(2026, 11, 24)],
    ['09:05', (9 * 60 + 5) * 60_000],
    ['2026-12-24T09:05', Date.UTC(2026, 11, 24, 9, 5)],
    ['', Number.NaN],
    ['', Number.NaN],
  ]);
});

test('the numbers match the native date and time inputs', async () => {
  await h.mount('<glass-test-date id="a" value="1969-07-20"></glass-test-date><glass-test-date id="b" kind="time" value="23:59"></glass-test-date>');
  const same = await h.page.evaluate(() =>
    ([['#a', 'date'], ['#b', 'time']] as const).map(([selector, type]) => {
      const host = document.querySelector(selector) as Picker;
      const input = Object.assign(document.createElement('input'), { type });
      input.value = host.value;
      return input.valueAsNumber === host.valueAsNumber;
    }),
  );
  expect(same).toEqual([true, true]);
});

test('min and max tell which values are allowed, and a value outside them is kept, like in a native input', async () => {
  await h.mount('<glass-test-date id="p" min="2026-01-10" max="2026-01-20" value="2026-01-20"></glass-test-date>');
  expect((await read()).allowed).toBe(true);
  await h.page.evaluate(() => ((document.querySelector('#p') as Picker).value = '2026-01-21'));
  expect((await read()).allowed).toBe(false);
  expect(await h.value()).toBe('2026-01-21');
  await h.page.evaluate(() => document.querySelector('#p')!.removeAttribute('max'));
  expect((await read()).allowed).toBe(true);
});

test('parts are written in the locale of the element, an area or the page, in Gregorian months', async () => {
  await h.mount('<glass-config lang="nl-NL"><glass-test-date id="p" value="2026-03-24"></glass-test-date></glass-config>');
  expect((await read()).month).toBe('maart 2026');
  await h.page.evaluate(() => document.querySelector('#p')!.setAttribute('lang', 'de-DE'));
  expect((await read()).month).toBe('März 2026');
  await h.page.evaluate(() => document.querySelector('#p')!.setAttribute('lang', 'ar-EG'));
  expect((await read()).month).toBe('مارس ٢٠٢٦');
  await h.page.evaluate(() => document.querySelector('#p')!.setAttribute('lang', 'fa-IR'));
  expect((await read()).locale).toContain('ca-gregory');
  expect(await h.value()).toBe('2026-03-24');
});

test('minute-interval must divide 60, and a wrong one warns', async () => {
  const warnings: string[] = [];
  h.page.on('console', (message) => message.text().includes('minute-interval') && warnings.push(message.text()));
  await h.mount('<glass-test-date id="p" kind="time" minute-interval="7.5"></glass-test-date>');
  expect((await read()).step).toBe(1);
  expect(warnings.length).toBe(1);
  await h.mount('<glass-test-date id="p" kind="time" minute-interval="15"></glass-test-date>');
  expect(warnings.length).toBe(1);
  const steps: number[] = [(await read()).step];
  for (const interval of ['7', '0', '-5', 'x', '30']) {
    await h.page.evaluate((value) => document.querySelector('#p')!.setAttribute('minute-interval', value), interval);
    steps.push((await read()).step);
  }
  expect(steps).toEqual([15, 1, 1, 1, 1, 30]);
});

test('submit, reset and restore', async () => {
  await h.mount('<form><glass-test-date id="p" name="day" value="2026-01-01"></glass-test-date></form>');
  expect(await h.formData()).toEqual([['day', '2026-01-01']]);
  await h.page.evaluate(() => ((document.querySelector('#p') as Picker).value = '2026-05-05'));
  expect(await h.formData()).toEqual([['day', '2026-05-05']]);
  await h.page.evaluate(() => document.querySelector('form')!.reset());
  expect(await h.formData()).toEqual([['day', '2026-01-01']]);
  await h.page.evaluate(() => (document.querySelector('#p') as Picker).formStateRestoreCallback('2026-07-07', 'restore'));
  expect(await h.formData()).toEqual([['day', '2026-07-07']]);
});
