import { test, expect, type Page } from '@playwright/test';
import { focusIndicatorMissing, tabSequence } from './support/keyboard';
import { movingAnimations } from './support/motion';

// Self-tests of the helpers: they must fail on bad pages, or the generic runs prove nothing. They run in
// all three browsers, because Firefox and WebKit could otherwise pass with Tab never reaching the story.

async function fixture(page: Page, body: string, style = ''): Promise<void> {
  await page.setContent(`<style>${style}</style><div id="storybook-root">${body}</div>`);
}

test('two buttons give a sequence of two, and reverse matches', async ({ page }) => {
  await fixture(page, '<button id="one">One</button><button id="two">Two</button>');
  const forward = await tabSequence(page);
  expect(forward).toHaveLength(2);
  const backward = await tabSequence(page, { reverse: true });
  expect(backward).toEqual([...forward].reverse());
});

test('a page without focusable parts gives an empty sequence', async ({ page }) => {
  await fixture(page, '<p>Text</p>');
  expect(await tabSequence(page)).toEqual([]);
});

test('a focus trap is detected', async ({ page }) => {
  await fixture(
    page,
    `<button id="one">One</button>
     <script>
       document.addEventListener('keydown', (event) => {
         if (event.key === 'Tab') { event.preventDefault(); document.getElementById('one').focus(); }
       });
     </script>`,
  );
  await expect(tabSequence(page, { max: 10 })).rejects.toThrow(/Focus trap/);
});

test('a button with no outline and no shadow has a missing focus indicator', async ({ page }) => {
  await fixture(page, '<button id="bare">Bare</button><button id="ring">Ring</button>', '#bare:focus { outline: none; box-shadow: none; }');
  await page.keyboard.press('Tab');
  expect(await focusIndicatorMissing(page)).toBe(true);
  await page.keyboard.press('Tab');
  expect(await focusIndicatorMissing(page)).toBe(false);
});

test('a ring on the shadow host counts as an indicator', async ({ page }) => {
  await fixture(page, '<div id="host"></div>');
  await page.evaluate(() => {
    const root = document.getElementById('host')!.attachShadow({ mode: 'open', delegatesFocus: true });
    root.innerHTML =
      '<style>:host(:focus) { outline: 2px solid red; } button { outline: none; }</style><button>Inner</button>';
  });
  await page.keyboard.press('Tab');
  expect(await focusIndicatorMissing(page)).toBe(false);
});

test('a ring that a focused host draws on a part of its shadow tree counts, a shadow there does not', async ({ page }) => {
  await fixture(page, '<div id="ring" tabindex="0"></div><div id="shadow" tabindex="0"></div>', 'div { outline: none; }');
  await page.evaluate(() => {
    const part = (id: string, style: string) => {
      document.getElementById(id)!.attachShadow({ mode: 'open' }).innerHTML = `<style>:host(:focus) p { ${style} }</style><p>Row</p>`;
    };
    part('ring', 'outline: 2px solid red');
    part('shadow', 'box-shadow: 0 0 2px red');
  });
  await page.keyboard.press('Tab');
  expect(await focusIndicatorMissing(page)).toBe(false);
  await page.keyboard.press('Tab');
  expect(await focusIndicatorMissing(page)).toBe(true);
});

test('a transparent or zero-width outline is a missing indicator', async ({ page }) => {
  await fixture(
    page,
    '<button id="clear">Clear</button><button id="zero">Zero</button>',
    '#clear:focus { outline: 2px solid transparent; } #zero:focus { outline: 0 solid red; }',
  );
  await page.keyboard.press('Tab');
  expect(await focusIndicatorMissing(page)).toBe(true);
  await page.keyboard.press('Tab');
  expect(await focusIndicatorMissing(page)).toBe(true);
});

test('more than 50 tab stops are not a trap', async ({ page }) => {
  await fixture(page, Array.from({ length: 60 }, (_, n) => `<button>B${n}</button>`).join(''));
  expect(await tabSequence(page)).toHaveLength(60);
});

test('a cycle through two elements is a trap', async ({ page }) => {
  await fixture(
    page,
    `<button id="one">One</button><button id="two">Two</button>
     <script>
       document.addEventListener('keydown', (event) => {
         if (event.key === 'Tab' && document.activeElement.id === 'two') { event.preventDefault(); document.getElementById('one').focus(); }
       });
     </script>`,
  );
  await expect(tabSequence(page)).rejects.toThrow(/Focus trap/);
});

test('focus inside a shadow root is followed to the deepest element', async ({ page }) => {
  await fixture(page, '<div id="host"></div>');
  await page.evaluate(() => {
    document.getElementById('host')!.attachShadow({ mode: 'open' }).innerHTML = '<button id="inner">Inner</button>';
  });
  expect(await tabSequence(page)).toEqual(['div > button#inner "Inner"']);
});

const keyframes = (property: string, from: string, to: string) =>
  `@keyframes slide { from { ${property}: ${from}; } to { ${property}: ${to}; } }
   .animated { animation: slide 10s linear infinite; }`;

test('a transform animation is listed', async ({ page }) => {
  await fixture(page, '<div class="animated">Moving</div>', keyframes('transform', 'translateX(0)', 'translateX(50px)'));
  expect(await movingAnimations(page)).toEqual(['div: transform']);
});

test('an opacity animation is not listed', async ({ page }) => {
  await fixture(page, '<div class="animated">Fading</div>', keyframes('opacity', '0', '1'));
  expect(await movingAnimations(page)).toEqual([]);
});

test('a translate animation in a shadow root is listed', async ({ page }) => {
  await fixture(page, '<div id="host"></div>');
  await page.evaluate((css) => {
    document.getElementById('host')!.attachShadow({ mode: 'open' }).innerHTML = `<style>${css}</style><span class="animated">Moving</span>`;
  }, keyframes('translate', '0 0', '50px 0'));
  expect(await movingAnimations(page)).toEqual(['span: translate']);
});

test('a running transition on a moving property is listed', async ({ page }) => {
  await fixture(page, '<div id="box">Box</div>', '#box { transition: left 10s linear; position: relative; left: 0; }');
  await page.evaluate(() => {
    const box = document.getElementById('box')!;
    getComputedStyle(box).left;
    box.style.left = '100px';
  });
  expect(await movingAnimations(page)).toEqual(['div: left']);
});
