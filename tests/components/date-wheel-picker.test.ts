// glass-date-wheel-picker (S27): modes, locale, range and the ties between the wheels. The wheel itself: tests/bases/wheel-base.test.ts.
import { expect, test } from 'bun:test';
import AxeBuilder from '@axe-core/playwright';
import { wheelHarness, type Picker } from '../bases/wheel-harness';

const h = wheelHarness({ timezoneId: 'America/New_York' });

const picker = (attributes = '') => `<glass-date-wheel-picker id="p" lang="en-US" aria-label="When" platform="ios" ${attributes}></glass-date-wheel-picker>`;

const names = () => h.page.locator('#p .wheel').evaluateAll((wheels) => wheels.map((wheel) => wheel.getAttribute('aria-label')));
const wheel = (id: string) => h.page.locator(`#p [data-wheel="${id}"]`);
const press = async (id: string, ...keys: string[]) => {
  await wheel(id).focus();
  for (const key of keys) await h.page.keyboard.press(key);
};

test('the locale decides the order, the names and the clock', async () => {
  await h.mount(picker('value="2024-08-17"'));
  expect(await names()).toEqual(['month', 'day', 'year']);
  expect(await h.centred()).toEqual(['August', '17', '2024']);
  await h.mount(picker('value="2024-08-17"').replace('en-US', 'nl-NL'));
  expect(await names()).toEqual(['dag', 'maand', 'jaar']);
  expect(await h.centred()).toEqual(['17', 'augustus', '2024']);
  await h.mount(picker('value="2024-08-17"').replace('en-US', 'th-TH'));
  expect((await h.centred())[2]).toBe('2567');
  expect(await h.value()).toBe('2024-08-17');
  await h.mount(picker('mode="time" value="17:05"'));
  expect(await h.centred()).toEqual(['5', '05', 'PM']);
  await h.mount(picker('mode="time" value="17:05"').replace('en-US', 'nl-NL'));
  expect(await h.centred()).toEqual(['17', '05']);
  await h.mount(picker('mode="time" value="17:05"').replace('en-US', 'en-US-u-hc-h23'));
  expect(await h.centred()).toEqual(['17', '05']);
  await h.mount(picker('mode="time" value="17:05"').replace('en-US', 'ko-KR'));
  expect(await h.centred()).toEqual(['오후', '5', '05']);
});

test('a day and a time in one picker', async () => {
  await h.mount(picker('mode="date-time" value="2024-08-31T23:30"'));
  expect(await h.centred()).toEqual(['Sat, Aug 31', '11', '30', 'PM']);
  expect((await h.active())[0]).toBe('Sat, Aug 31, 2024');
  await press('date', 'ArrowDown');
  expect(await h.value()).toBe('2024-09-01T23:30');
  await press('minute', 'PageDown');
  expect(await h.value()).toBe('2024-09-01T23:35');
});

test('the current day is called today', async () => {
  await h.mount(picker('mode="date-time"'));
  expect((await h.centred())[0]).toBe('Today');
});

test('without a value it is the clock of the user, once', async () => {
  await h.page.clock.install({ time: new Date('2026-03-01T03:15:00Z') });
  await h.mount(`<form>${picker('name="d"')}</form><glass-date-wheel-picker id="q" mode="time" minute-interval="10" aria-label="Time"></glass-date-wheel-picker>`);
  // Still the evening before in New York.
  expect(await h.formData()).toEqual([['d', '2026-02-28']]);
  expect(await h.value('#q')).toBe('22:10');
  await h.page.clock.setSystemTime(new Date('2026-03-05T12:00:00Z'));
  expect(await h.formData()).toEqual([['d', '2026-02-28']]);
});

test('the day follows the length of the month, and the wheel turns to it', async () => {
  await h.mount(picker('value="2024-01-31"'));
  await h.record();
  await press('month', 'ArrowDown');
  expect(await h.value()).toBe('2024-02-29');
  await h.settle();
  expect(await h.centred()).toEqual(['February', '29', '2024']);
  await press('year', 'ArrowDown');
  expect(await h.value()).toBe('2025-02-28');
  expect(await h.log()).toEqual(['input:2024-02-29', 'change:2024-02-29', 'input:2025-02-28', 'change:2025-02-28']);
  // The 29th to the 31st are grey: a step skips them, a tap comes back to the 28th.
  expect(await wheel('day').locator('.off').first().getAttribute('aria-disabled')).toBe('true');
  await press('day', 'ArrowDown');
  expect(await h.value()).toBe('2025-02-01');
  await press('day', 'ArrowUp');
  expect(await h.value()).toBe('2025-02-28');
  await h.settle();
  await wheel('day').locator('.row', { hasText: '30' }).first().click({ force: true });
  await h.settle();
  expect(await h.value()).toBe('2025-02-28');
});

test('month and hour go round without changing the wheel beside them, and noon changes AM to PM', async () => {
  await h.mount(picker('value="2024-12-05"'));
  await press('month', 'ArrowDown');
  expect(await h.value()).toBe('2024-01-05');
  await h.settle();
  expect(await h.centred()).toEqual(['January', '5', '2024']);
  await h.mount(picker('mode="time" value="11:30"'));
  await press('hour', 'ArrowDown');
  expect(await h.value()).toBe('12:30');
  await h.settle();
  expect(await h.centred()).toEqual(['12', '30', 'PM']);
  expect((await h.active())[0]).toBe('12 PM');
  await press('dayPeriod', 'ArrowUp');
  expect(await h.value()).toBe('00:30');
});

test('min and max grey out what is outside and hold every wheel inside', async () => {
  await h.mount(picker('value="2024-08-17" min="2023-05-10" max="2024-08-19"'));
  await press('day', 'ArrowDown', 'ArrowDown', 'ArrowDown');
  // After the 19th comes the 1st: the days between are not allowed.
  expect(await h.value()).toBe('2024-08-01');
  await press('month', 'ArrowDown');
  expect(await h.value()).toBe('2024-01-01');
  await press('year', 'ArrowUp');
  // January 2023 is before the min.
  expect(await h.value()).toBe('2023-05-10');
  await press('year', 'ArrowUp');
  expect(await h.value()).toBe('2023-05-10');
  await press('year', 'End');
  expect(await h.value()).toBe('2024-05-10');
});

test('a value outside the range moves inside, in the same task for the form', async () => {
  await h.mount(`<form>${picker('name="d" value="2030-01-01" max="2024-08-19"')}</form>`);
  expect(await h.formData()).toEqual([['d', '2024-08-19']]);
  const after = await h.page.evaluate(() => {
    (document.querySelector('#p') as Picker & { max: string }).max = '2024-02-02';
    return new FormData(document.querySelector('form')!).get('d');
  });
  expect(after).toBe('2024-02-02');
});

test('the hours of the first and last day are held by the range', async () => {
  await h.mount(picker('mode="date-time" value="2024-08-17T12:00" min="2024-08-16T09:30" max="2024-08-17T17:15"'));
  await press('date', 'Home');
  expect(await h.value()).toBe('2024-08-16T12:00');
  await press('hour', 'PageUp');
  // Seven in the morning is too early: nine is the nearest hour, from half past.
  expect(await h.value()).toBe('2024-08-16T09:30');
});

test('minute-interval sets the rows of the minutes', async () => {
  await h.mount(picker('mode="time" value="09:44" minute-interval="15"'));
  expect(await h.value()).toBe('09:30');
  expect(await wheel('minute').locator('.row').allInnerTexts()).toEqual(['00', '15', '30', '45']);
  await press('minute', 'ArrowDown');
  expect(await h.value()).toBe('09:45');
});

test('an app that writes every value back does not stop a second wheel that still turns; another value does', async () => {
  for (const other of [false, true]) {
    await h.mount(picker('value="2024-01-10"'));
    await h.record();
    await h.page.evaluate(async (replace) => {
      const host = document.querySelector('#p') as Picker;
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      let first = true;
      host.addEventListener('input', () => {
        host.value = replace && first ? '2020-05-05' : host.value;
        first = false;
      });
      const flick = async (id: string) => {
        const target = host.shadowRoot!.querySelector(`[data-wheel="${id}"]`)!;
        const box = target.getBoundingClientRect();
        const send = (type: string, dy: number) =>
          target.dispatchEvent(
            new PointerEvent(type, { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 + dy, bubbles: true, composed: true, cancelable: true, pointerId: 7, isPrimary: true, pointerType: 'touch', button: 0 }),
          );
        send('pointerdown', 0);
        for (let step = 1; step <= 4; step++) {
          await frame();
          send('pointermove', -24 * step);
        }
        send('pointerup', -96);
      };
      await flick('month');
      await flick('day');
    }, other);
    await h.settle();
    const [, month, day] = (await h.value()).split('-').map(Number);
    if (other) expect(await h.value()).toBe('2020-05-05');
    else {
      expect(month).toBeGreaterThan(1);
      expect(day).toBeGreaterThan(10);
      expect((await h.log()).filter((entry) => entry.startsWith('change')).length).toBe(2);
    }
    expect((await h.centred())[1]).toBe(String(day));
  }
});

test('an interval that does not fit in the range gives way to it', async () => {
  await h.mount(picker('mode="time" value="12:00" min="23:55" minute-interval="15"'));
  expect(await h.value()).toBe('23:55');
  await press('minute', 'ArrowDown');
  expect(await h.value()).toBe('23:56');
});

test('typed digits build a number, and a year waits for all four', async () => {
  await h.mount(picker('value="2024-08-17"'));
  await wheel('day').focus();
  await h.page.keyboard.type('24');
  expect(await h.value()).toBe('2024-08-24');
  await h.page.keyboard.type('5');
  expect(await h.value()).toBe('2024-08-05');
  await wheel('year').focus();
  await h.page.keyboard.type('199');
  expect(await h.value()).toBe('2024-08-05');
  await h.page.keyboard.type('9');
  expect(await h.value()).toBe('1999-08-05');
  await wheel('month').focus();
  await h.page.keyboard.type('dec');
  expect(await h.value()).toBe('1999-12-05');
  await h.settle();
  expect(await h.centred()).toEqual(['December', '5', '1999']);
  await h.mount(picker('mode="time" value="17:30"'));
  await wheel('hour').focus();
  await h.page.keyboard.type('3');
  expect(await h.value()).toBe('15:30');
});

test('a typed year is the year on the wheel, whatever the calendar', async () => {
  const type = async (lang: string, digits: string) => {
    await h.mount(picker('value="2020-08-17"').replace('en-US', lang));
    await wheel('year').focus();
    await h.page.keyboard.type(digits);
    await h.settle();
    return [await h.value(), (await h.centred()).find((text) => text.includes(digits)) !== undefined];
  };
  expect(await type('en-US', '1990')).toEqual(['1990-08-17', true]);
  expect(await type('th-TH', '2567')).toEqual(['2024-08-17', true]);
  expect(await type('zh-TW-u-ca-roc', '113')).toEqual(['2024-08-17', true]);
  // Before the first Taiwanese year (1912) the years count backwards: 1900 is 12, 1907 is 5.
  await h.mount(picker('value="1900-08-17"').replace('en-US', 'zh-TW-u-ca-roc'));
  await wheel('year').focus();
  await h.page.keyboard.type('5');
  expect(await h.value()).toBe('1907-08-17');
  // Reiwa 6: a year of the era that is shown.
  expect(await type('ja-JP-u-ca-japanese', '6')).toEqual(['2024-08-17', true]);
});

test('years that start again keep the name of their era, on the wheel and for a screen reader', async () => {
  const year = async (value: string) => {
    await h.mount(picker(`value="${value}"`).replace('en-US', 'ja-JP-u-ca-japanese'));
    return [(await h.centred())[0], (await h.active())[0]];
  };
  expect(await year('1990-08-17')).toEqual(['平成2年', '平成2年']);
  expect(await year('2020-08-17')).toEqual(['令和2年', '令和2年']);
  // The era changed on the first of May 2019.
  expect((await year('2019-04-30'))[0]).toBe('平成31年');
  expect((await year('2019-05-01'))[0]).toStartWith('令和');
  await h.mount(picker('mode="date-time" value="1990-08-17T10:00"').replace('en-US', 'ja-JP-u-ca-japanese'));
  expect((await h.active())[0]).toContain('平成2年');
});

test('digits of the language work too', async () => {
  await h.mount(picker('value="2024-08-17"').replace('en-US', 'ar-EG'));
  await wheel('day').focus();
  await h.page.evaluate(() => {
    const target = document.querySelector('#p')!.shadowRoot!.activeElement!;
    for (const key of ['٢', '٤']) target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }));
  });
  expect(await h.value()).toBe('2024-08-24');
});

test('hour stays left of minute in right-to-left text', async () => {
  await h.mount(`<div dir="rtl">${picker('mode="time" value="17:30"').replace('en-US', 'ar-EG')}</div>`);
  const [hour, minute, period] = [(await wheel('hour').boundingBox())!, (await wheel('minute').boundingBox())!, (await wheel('dayPeriod').boundingBox())!];
  expect(hour.x).toBeLessThan(minute.x);
  expect(period.x).toBeLessThan(hour.x);
});

test('a long wheel of days only draws the rows near the middle, and Home does nothing without a min', async () => {
  await h.mount(picker('mode="date-time" value="2024-08-17T12:00"'));
  expect(await wheel('date').locator('.row').count()).toBeLessThan(20);
  await press('date', 'Home');
  expect(await h.value()).toBe('2024-08-17T12:00');
  await h.page.evaluate(() => ((document.querySelector('#p') as Picker).value = '1999-01-01T12:00'));
  await h.settle();
  expect((await h.centred())[0]).toBe('Fri, Jan 1');
});

test('submit, reset and restore; a state of another mode is left out', async () => {
  await h.mount(`<form>${picker('name="d" value="2024-08-17"')}</form>`);
  await press('year', 'ArrowDown');
  expect(await h.formData()).toEqual([['d', '2025-08-17']]);
  await h.page.evaluate(() => document.querySelector('form')!.reset());
  expect(await h.formData()).toEqual([['d', '2024-08-17']]);
  await h.page.evaluate(() => {
    const host = document.querySelector('#p') as Picker;
    host.formStateRestoreCallback('2020-02-02', 'restore');
    host.formStateRestoreCallback('10:30', 'restore');
  });
  expect(await h.formData()).toEqual([['d', '2020-02-02']]);
});

test('a new mode changes the wheels and the format', async () => {
  await h.mount(picker('mode="date-time" value="2024-08-17T09:05"'));
  await h.page.evaluate(async () => {
    const host = document.querySelector('#p') as Picker;
    host.setAttribute('mode', 'time');
    host.value = '10:15';
    await host.updateComplete;
  });
  await h.settle();
  expect(await names()).toEqual(['hour', 'minute', 'AM/PM']);
  expect(await h.centred()).toEqual(['10', '15', 'AM']);
});

test('axe finds nothing in any mode', async () => {
  await h.mount(
    `<main>${picker('value="2023-02-27"')}${picker('mode="time" value="10:10"').replace('id="p"', 'id="q"')}${picker('mode="date-time" value="2023-02-27T10:10"').replace('id="p"', 'id="r"')}</main>`,
  );
  const { violations } = await new AxeBuilder({ page: h.page }).disableRules(['page-has-heading-one', 'html-has-lang', 'document-title']).analyze();
  expect(violations.map((violation) => `${violation.id}: ${violation.nodes[0]!.html}`)).toEqual([]);
});
