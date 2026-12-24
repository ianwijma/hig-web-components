// glass-countdown-picker (S27). The wheel itself is tested in tests/bases/wheel-base.test.ts.
import { expect, test } from 'bun:test';
import AxeBuilder from '@axe-core/playwright';
import { wheelHarness, type Picker } from '../bases/wheel-harness';

const h = wheelHarness();

const picker = (attributes = '') => `<glass-countdown-picker id="p" lang="en-US" aria-label="Timer" platform="ios" ${attributes}></glass-countdown-picker>`;
const units = () => h.page.locator('#p .unit > span:first-child').allInnerTexts();
const press = async (index: number, key: string) => {
  await h.page.locator('#p .wheel').nth(index).focus();
  await h.page.keyboard.press(key);
};

test('hours and minutes with their units, named in full for a screen reader', async () => {
  await h.mount(picker('value="01:30"'));
  expect(await h.centred()).toEqual(['1', '30']);
  expect(await units()).toEqual(['hour', 'min']);
  expect(await h.active()).toEqual(['1 hour', '30 minutes']);
  expect(await h.page.evaluate(() => (document.querySelector('#p') as Picker).valueAsNumber)).toBe(90 * 60_000);
  await press(0, 'ArrowDown');
  expect(await h.value()).toBe('02:30');
  await h.settle();
  expect(await units()).toEqual(['hours', 'min']);
});

test('the units are in the language of the page', async () => {
  await h.mount(picker('value="02:10"').replace('en-US', 'nl-NL'));
  expect((await units())[0]).toBe('uur');
  expect((await h.active())[1]).toBe('10 minuten');
});

test('without a value it is nothing, or the min', async () => {
  await h.mount(`${picker()}${picker('min="00:01"').replace('id="p"', 'id="q"')}`);
  expect([await h.value(), await h.value('#q')]).toEqual(['00:00', '00:01']);
});

test('it goes up to 23:59 and round, and the unit does not change the width', async () => {
  await h.mount(picker('value="23:59"'));
  const width = () => h.page.locator('#p .column').first().evaluate((column) => column.getBoundingClientRect().width);
  const before = await width();
  await press(1, 'ArrowDown');
  expect(await h.value()).toBe('23:00');
  await press(0, 'ArrowDown');
  expect(await h.value()).toBe('00:00');
  await press(0, 'ArrowDown');
  await h.settle();
  expect(await units()).toEqual(['hour', 'min']);
  expect(await width()).toBeCloseTo(before, 1);
});

test('min, max and the interval hold it', async () => {
  await h.mount(picker('value="03:45" min="00:15" max="04:00" minute-interval="15"'));
  await press(0, 'ArrowDown');
  expect(await h.value()).toBe('04:00');
  await press(0, 'Home');
  // No hours and no minutes is below the min.
  expect(await h.value()).toBe('00:15');
});

test('submit, reset and restore', async () => {
  await h.mount(`<form>${picker('name="t" value="01:30"')}</form>`);
  await press(1, 'PageDown');
  expect(await h.formData()).toEqual([['t', '01:35']]);
  await h.page.evaluate(() => document.querySelector('form')!.reset());
  expect(await h.formData()).toEqual([['t', '01:30']]);
  await h.page.evaluate(() => (document.querySelector('#p') as Picker).formStateRestoreCallback('00:20', 'restore'));
  expect(await h.formData()).toEqual([['t', '00:20']]);
});

test('axe finds nothing', async () => {
  await h.mount(`<main>${picker('value="01:30"')}</main>`);
  const { violations } = await new AxeBuilder({ page: h.page }).disableRules(['page-has-heading-one', 'html-has-lang', 'document-title']).analyze();
  expect(violations.map((violation) => `${violation.id}: ${violation.nodes[0]!.html}`)).toEqual([]);
});
