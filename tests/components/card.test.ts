// glass-card (S18 C3-14, extra): article container, PROVISIONAL href link mode (native anchor, forwarded attributes,
// Enter, press scale), modes and RTL.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

let browser: Browser;
let context: BrowserContext;
let page: Page;
let code: string;

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./box-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await { chromium, webkit, firefox }[engineName].launch();
});

afterAll(async () => {
  await browser?.close();
});

beforeEach(async () => {
  context = await browser.newContext();
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

type Updatable = HTMLElement & { updateComplete: Promise<unknown> };

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassBox.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-card')].map((e) => (e as Updatable).updateComplete));
  }, markup);
}

/** Waits until `check` is true in the page (polled on animation frames). Never a fixed time. */
const until = (check: () => boolean) => page.waitForFunction(check, undefined, { polling: 'raf' });

/** A computed style value of the base part of the first card. */
const style = (property: string) =>
  page.evaluate((p) => getComputedStyle(document.querySelector('glass-card')!.shadowRoot!.querySelector('[part="base"]')!).getPropertyValue(p), property);

const hasState = (state: string) => page.evaluate((s) => document.querySelector('glass-card')!.matches(`:state(${s})`), state);

// Plain card

test('without href the base is an article with the content padding and a rounded corner', async () => {
  await mount('<glass-card platform="ios"><h3>Title</h3><p>Text</p></glass-card>');
  expect(await page.evaluate(() => document.querySelector('glass-card')!.shadowRoot!.querySelector('[part="base"]')!.localName)).toBe('article');
  expect(await page.getByRole('article').count()).toBe(1);
  expect(await style('border-top-left-radius')).toBe('20px');
  expect(await style('padding-top')).toBe('16px');
  expect(await style('background-color')).not.toBe('rgba(0, 0, 0, 0)');
});

test('macOS sizes: radius 12 and the content padding 20', async () => {
  await mount('<glass-card platform="macos">x</glass-card>');
  expect(await style('border-top-left-radius')).toBe('12px');
  expect(await style('padding-top')).toBe('20px');
});

test('a plain card is not focusable, shows no pointer, never presses, and has no link role', async () => {
  await mount('<button id="before">b</button><glass-card>Text</glass-card>');
  await page.locator('#before').focus();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.localName)).not.toBe('glass-card');
  expect(await style('cursor')).toBe('auto');
  await page.locator('glass-card').click();
  expect(await hasState('pressed')).toBe(false);
  expect(await page.getByRole('link').count()).toBe(0);
});

test('a card can be named with aria-label and aria-labelledby on the host', async () => {
  await mount('<span id="n">Named by span</span><glass-card aria-label="Plan">x</glass-card><glass-card aria-labelledby="n">y</glass-card>');
  expect(await page.getByRole('article', { name: 'Plan', exact: true }).count()).toBe(1);
  expect(await page.getByRole('article', { name: 'Named by span', exact: true }).count()).toBe(1);
});

// Card link (PROVISIONAL)

test('with href the base is an anchor with the content inside, a link named by its text and a pointer', async () => {
  await mount('<glass-card href="#plan"><strong>Pro plan</strong> Unlimited</glass-card>');
  expect(await page.evaluate(() => document.querySelector('glass-card')!.shadowRoot!.querySelector('[part="base"]')!.localName)).toBe('a');
  expect(await page.getByRole('link', { name: 'Pro plan Unlimited' }).count()).toBe(1);
  expect(await style('cursor')).toBe('pointer');
});

test('removing and adding href swaps the article and the anchor', async () => {
  await mount('<glass-card href="#a">x</glass-card>');
  await page.evaluate(() => document.querySelector('glass-card')!.removeAttribute('href'));
  await until(() => document.querySelector('glass-card')!.shadowRoot!.querySelector('[part="base"]')!.localName === 'article');
  await page.evaluate(() => document.querySelector('glass-card')!.setAttribute('href', '#b'));
  await until(() => document.querySelector('glass-card')!.shadowRoot!.querySelector('[part="base"]')!.localName === 'a');
});

test('a click follows the hash href and is not prevented', async () => {
  await mount('<glass-card href="#target">Go</glass-card>');
  const prevented = await page.evaluate(() => {
    const events: boolean[] = [];
    document.addEventListener('click', (e) => events.push(e.defaultPrevented));
    return events;
  });
  expect(prevented).toEqual([]);
  await page.getByRole('link', { name: 'Go' }).click();
  await until(() => location.hash === '#target');
});

test('host.click() from code follows the link once and host listeners see one click', async () => {
  await mount('<glass-card href="#from-code">Go</glass-card>');
  const clicks = await page.evaluate(() => {
    const card = document.querySelector<HTMLElement>('glass-card')!;
    let count = 0;
    card.addEventListener('click', () => count++);
    card.click();
    return count;
  });
  expect(clicks).toBe(1);
  await until(() => location.hash === '#from-code');
});

test('target, rel, download, hreflang, type, referrerpolicy and ping are forwarded to the anchor', async () => {
  await mount(
    '<glass-card href="https://example.com/x" target="_blank" rel="noopener" download="f.txt" hreflang="nl" type="text/plain" referrerpolicy="no-referrer" ping="https://example.com/p">x</glass-card>',
  );
  const attrs = await page.evaluate(() => {
    const a = document.querySelector('glass-card')!.shadowRoot!.querySelector('a')!;
    return Object.fromEntries(['href', 'target', 'rel', 'download', 'hreflang', 'type', 'referrerpolicy', 'ping'].map((n) => [n, a.getAttribute(n)]));
  });
  expect(attrs).toEqual({
    href: 'https://example.com/x',
    target: '_blank',
    rel: 'noopener',
    download: 'f.txt',
    hreflang: 'nl',
    type: 'text/plain',
    referrerpolicy: 'no-referrer',
    ping: 'https://example.com/p',
  });
});

test('Tab focuses the card link and Enter follows it; Space does not', async () => {
  await mount('<button id="before">before</button><glass-card href="#by-key">Go</glass-card>');
  await page.locator('#before').focus();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.localName)).toBe('glass-card');
  expect(await page.evaluate(() => document.querySelector('glass-card')!.shadowRoot!.activeElement?.localName)).toBe('a');
  await page.keyboard.press('Space');
  expect(await page.evaluate(() => location.hash)).toBe('');
  await page.keyboard.press('Enter');
  await until(() => location.hash === '#by-key');
});

test('pressing Enter sets the pressed state and releasing it clears it', async () => {
  await mount('<glass-card href="#press">Go</glass-card>');
  await page.getByRole('link', { name: 'Go' }).focus();
  await page.keyboard.down('Enter');
  expect(await hasState('pressed')).toBe(true);
  await page.keyboard.up('Enter');
  expect(await hasState('pressed')).toBe(false);
});

test('a mouse press scales the card and does not dim it; releasing brings it back', async () => {
  await mount('<glass-card href="#a">Go</glass-card>');
  const box = (await page.getByRole('link', { name: 'Go' }).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  expect(await hasState('pressed')).toBe(true);
  // The scale runs on the anchor with the press animation: it ends at the press scale.
  await until(() => Math.abs(Number(getComputedStyle(document.querySelector('glass-card')!.shadowRoot!.querySelector('a')!).scale) - 0.96) < 0.005);
  expect(await style('opacity')).toBe('1');
  await page.mouse.up();
  await until(() => Math.abs(Number(getComputedStyle(document.querySelector('glass-card')!.shadowRoot!.querySelector('a')!).scale) - 1) < 0.005);
  expect(await hasState('pressed')).toBe(false);
});

test('Reduce Motion: the press scale jumps and the hover fill has no transition', async () => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mount('<glass-card href="#a">Go</glass-card>');
  expect(parseFloat(await style('transition-duration'))).toBe(0);
  const box = (await page.getByRole('link', { name: 'Go' }).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  // At once: no spring, so the scale is the press scale right after the press.
  expect(Number(await style('scale'))).toBe(0.96);
  await page.mouse.up();
  expect(Number(await style('scale'))).toBe(1);
});

test('a touch that drifts off the card and lifts there still follows the link: no click is cancelled', async () => {
  await mount('<glass-card href="#touched">Go</glass-card>');
  const result = await page.evaluate(async () => {
    const card = document.querySelector<HTMLElement>('glass-card')!;
    const anchor = card.shadowRoot!.querySelector('a')!;
    const box = card.getBoundingClientRect();
    const init = { pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0, bubbles: true, composed: true, cancelable: true };
    const at = (x: number, y: number) => ({ ...init, clientX: x, clientY: y });
    anchor.dispatchEvent(new PointerEvent('pointerdown', { ...at(box.left + 4, box.top + 4), buttons: 1 }));
    const pressed = card.matches(':state(pressed)');
    document.dispatchEvent(new PointerEvent('pointermove', { ...at(box.left + 4, box.bottom + 80), buttons: 1 }));
    document.dispatchEvent(new PointerEvent('pointerup', at(box.left + 4, box.bottom + 80)));
    const click = new MouseEvent('click', { detail: 1, bubbles: true, composed: true, cancelable: true });
    anchor.dispatchEvent(click);
    return { pressed, defaultPrevented: click.defaultPrevented, hash: location.hash, stillPressed: card.matches(':state(pressed)') };
  });
  expect(result).toEqual({ pressed: true, defaultPrevented: false, hash: '#touched', stillPressed: false });
});

test('aria-label on the host names the card link', async () => {
  await mount('<glass-card href="#a" aria-label="Open the pro plan"><svg width="8" height="8"></svg></glass-card>');
  expect(await page.getByRole('link', { name: 'Open the pro plan', exact: true }).count()).toBe(1);
});

// Modes, direction, events

test('Increase Contrast adds an outline to the card', async () => {
  await mount('<glass-card>x</glass-card>');
  expect(await style('outline-style')).toBe('none');
  await page.evaluate(() => window.glassBox.configure({ contrast: 'more' }));
  await until(() => document.querySelector('glass-card')!.matches(':state(more-contrast)'));
  expect(await style('outline-style')).toBe('solid');
});

test('RTL: the padding is logical and the text starts at the right edge', async () => {
  await mount('<glass-card platform="ios" dir="rtl" style="inline-size: 240px" id="c"><p style="margin: 0" id="p">Text</p></glass-card>');
  const gap = await page.evaluate(() => {
    const card = document.querySelector('glass-card')!.getBoundingClientRect();
    const p = document.querySelector('#p')!.getBoundingClientRect();
    return Math.round(card.right - p.right);
  });
  expect(gap).toBe(16);
});

test('the motion map declares press, enter and exit; no custom event is fired', async () => {
  await mount('<glass-card href="#a">x</glass-card>');
  const result = await page.evaluate(() => {
    const card = document.querySelector('glass-card') as HTMLElement & { constructor: { motion: Record<string, unknown> } };
    const names: string[] = [];
    for (const type of ['glass-press', 'glass-open', 'glass-change']) card.addEventListener(type, () => names.push(type));
    card.click();
    return { keys: Object.keys(card.constructor.motion), names };
  });
  expect(result.keys).toEqual(['press', 'enter', 'exit']);
  expect(result.names).toEqual([]);
});
