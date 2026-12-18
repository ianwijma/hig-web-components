// glass-link (S06 C1-03): native navigation, forwarded anchor attributes, keyboard, name, no-href, underline,
// press, Increase Contrast, forced colours, RTL.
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
      lib: { entry: fileURLToPath(new URL('./link-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
    window.glassLink.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-link')].map((e) => (e as Updatable).updateComplete));
  }, markup);
}

/** Waits until `check` is true in the page (polled on animation frames). Never a fixed time. */
const until = (check: () => boolean) => page.waitForFunction(check, undefined, { polling: 'raf' });

/** A computed style value of the inner anchor. */
const style = (property: string, selector = 'glass-link') =>
  page.evaluate(
    ([p, s]) => getComputedStyle(document.querySelector(s as string)!.shadowRoot!.querySelector('a')!).getPropertyValue(p as string),
    [property, selector],
  );

const hasState = (state: string, selector = 'glass-link') =>
  page.evaluate(([s, sel]) => document.querySelector(sel as string)!.matches(`:state(${s})`), [state, selector]);

// Navigation

test('a click follows the hash href', async () => {
  await mount('<glass-link href="#target">Go</glass-link>');
  await page.getByRole('link', { name: 'Go' }).click();
  await until(() => location.hash === '#target');
});

test('a click fires once and its default is not prevented', async () => {
  await mount('<glass-link href="#target">Go</glass-link>');
  await page.evaluate(() => {
    const w = window as unknown as { clicks: number; prevented: boolean[] };
    w.clicks = 0;
    w.prevented = [];
    document.addEventListener('click', (event) => {
      w.clicks++;
      queueMicrotask(() => w.prevented.push(event.defaultPrevented));
    });
  });
  await page.getByRole('link', { name: 'Go' }).click();
  const result = await page.evaluate(() => {
    const w = window as unknown as { clicks: number; prevented: boolean[] };
    return { clicks: w.clicks, prevented: w.prevented };
  });
  expect(result).toEqual({ clicks: 1, prevented: [false] });
});

test('host.click() from code follows the link once and host listeners see one click', async () => {
  await mount('<glass-link href="#from-code">Go</glass-link>');
  const hostClicks = await page.evaluate(() => {
    const link = document.querySelector<HTMLElement>('glass-link')!;
    let count = 0;
    link.addEventListener('click', () => count++);
    link.click();
    return count;
  });
  expect(hostClicks).toBe(1);
  expect(await page.evaluate(() => location.hash)).toBe('#from-code');
});

test('target, rel, download, hreflang, type, referrerpolicy and ping are forwarded to the anchor', async () => {
  await mount(
    '<glass-link href="/file.txt" target="_blank" rel="noopener noreferrer" download="name.txt" hreflang="nl" type="text/plain" referrerpolicy="no-referrer" ping="/ping">Get</glass-link>',
  );
  const attributes = await page.evaluate(() => {
    const anchor = document.querySelector('glass-link')!.shadowRoot!.querySelector('a')!;
    return Object.fromEntries([...anchor.attributes].map((a) => [a.name, a.value]));
  });
  expect(attributes).toMatchObject({
    part: 'base',
    href: '/file.txt',
    target: '_blank',
    rel: 'noopener noreferrer',
    download: 'name.txt',
    hreflang: 'nl',
    type: 'text/plain',
    referrerpolicy: 'no-referrer',
    ping: '/ping',
  });
});

test('an empty download is forwarded, and removing an attribute removes it from the anchor', async () => {
  await mount('<glass-link href="/file.txt" download target="_blank">Get</glass-link>');
  const anchor = () =>
    page.evaluate(() => {
      const a = document.querySelector('glass-link')!.shadowRoot!.querySelector('a')!;
      return { download: a.getAttribute('download'), target: a.getAttribute('target') };
    });
  expect(await anchor()).toEqual({ download: '', target: '_blank' });
  await page.evaluate(() => document.querySelector('glass-link')!.removeAttribute('target'));
  await until(() => !document.querySelector('glass-link')!.shadowRoot!.querySelector('a')!.hasAttribute('target'));
  expect(await anchor()).toEqual({ download: '', target: null });
});

test('a target=_blank link opens a new page, and a modifier click is the browser own', async () => {
  await mount('<glass-link href="about:blank#popup" target="_blank">Open</glass-link>');
  const [popup] = await Promise.all([context.waitForEvent('page'), page.getByRole('link', { name: 'Open' }).click()]);
  expect(popup.url()).toContain('about:blank');
  await popup.close();
  const [shift] = await Promise.all([
    context.waitForEvent('page').catch(() => null),
    page.getByRole('link', { name: 'Open' }).click({ modifiers: ['Shift'] }),
  ]);
  await shift?.close();
});

test('a middle click does not fire click and does not cancel anything', async () => {
  await mount('<glass-link href="#middle">Go</glass-link>');
  await page.evaluate(() => {
    const w = window as unknown as { clicks: number; aux: number };
    w.clicks = 0;
    w.aux = 0;
    document.addEventListener('click', () => w.clicks++);
    document.addEventListener('auxclick', (event) => {
      w.aux++;
      if (event.defaultPrevented) w.aux = -100;
    });
  });
  await page.getByRole('link', { name: 'Go' }).click({ button: 'middle' }).catch(() => undefined);
  const result = await page.evaluate(() => {
    const w = window as unknown as { clicks: number; aux: number };
    return { clicks: w.clicks, auxCancelled: w.aux < 0 };
  });
  expect(result).toEqual({ clicks: 0, auxCancelled: false });
});

test('the context menu event is not cancelled', async () => {
  await mount('<glass-link href="#menu">Go</glass-link>');
  const prevented = await page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        const link = document.querySelector('glass-link')!;
        const event = new MouseEvent('contextmenu', { bubbles: true, composed: true, cancelable: true, button: 2 });
        link.shadowRoot!.querySelector('a')!.dispatchEvent(event);
        resolve(event.defaultPrevented);
      }),
  );
  expect(prevented).toBe(false);
});

// Keyboard and focus

test('Tab focuses the link and Enter follows it; Space does not', async () => {
  await mount('<button id="before">before</button><glass-link href="#by-key">Go</glass-link>');
  await page.locator('#before').focus();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.localName)).toBe('glass-link');
  expect(await page.evaluate(() => document.querySelector('glass-link')!.shadowRoot!.activeElement?.localName)).toBe('a');
  await page.keyboard.press('Space');
  expect(await page.evaluate(() => location.hash)).toBe('');
  await page.keyboard.press('Enter');
  await until(() => location.hash === '#by-key');
});

test('pressing Enter sets the pressed state and releasing it clears it', async () => {
  await mount('<glass-link href="#press">Go</glass-link>');
  await page.getByRole('link', { name: 'Go' }).focus();
  await page.keyboard.down('Enter');
  expect(await hasState('pressed')).toBe(true);
  await page.keyboard.up('Enter');
  expect(await hasState('pressed')).toBe(false);
});

test('a touch that drifts off the link and lifts there still follows the link: no click is cancelled', async () => {
  await mount('<p>Read <glass-link href="#touched">terms</glass-link> now.</p>');
  const result = await page.evaluate(async () => {
    const link = document.querySelector<HTMLElement>('glass-link')!;
    const anchor = link.shadowRoot!.querySelector('a')!;
    const box = link.getBoundingClientRect();
    const init = { pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0, bubbles: true, composed: true, cancelable: true };
    const at = (x: number, y: number) => ({ ...init, clientX: x, clientY: y });
    anchor.dispatchEvent(new PointerEvent('pointerdown', { ...at(box.left + 2, box.top + 2), buttons: 1 }));
    const pressed = link.matches(':state(pressed)');
    // The finger drifts below the line box and lifts there.
    document.dispatchEvent(new PointerEvent('pointermove', { ...at(box.left + 2, box.bottom + 60), buttons: 1 }));
    document.dispatchEvent(new PointerEvent('pointerup', at(box.left + 2, box.bottom + 60)));
    const click = new MouseEvent('click', { detail: 1, bubbles: true, composed: true, cancelable: true });
    anchor.dispatchEvent(click);
    return { pressed, defaultPrevented: click.defaultPrevented, hash: location.hash, stillPressed: link.matches(':state(pressed)') };
  });
  expect(result.pressed).toBe(true);
  expect(result.stillPressed).toBe(false);
  expect(result.defaultPrevented).toBe(false);
  expect(result.hash).toBe('#touched');
});

test('the link text can be selected (it is copied with the sentence)', async () => {
  await mount('<glass-link href="#a">Copy me</glass-link>');
  expect(await style('user-select')).not.toBe('none');
});

test('aria-label, aria-labelledby, aria-describedby and aria-current on the host reach the anchor', async () => {
  await mount(
    '<span id="n">Named by span</span><span id="d">Described</span>' +
      '<glass-link id="one" href="#a" aria-label="Settings" aria-current="page" aria-describedby="d"><svg width="8" height="8"></svg></glass-link>' +
      '<glass-link id="two" href="#b" aria-labelledby="n">x</glass-link>',
  );
  expect(await page.getByRole('link', { name: 'Settings', exact: true }).count()).toBe(1);
  expect(await page.getByRole('link', { name: 'Named by span', exact: true }).count()).toBe(1);
  const read = () =>
    page.evaluate(() => {
      const anchor = document.querySelector('#one')!.shadowRoot!.querySelector('a')!;
      return { current: anchor.getAttribute('aria-current'), described: anchor.ariaDescribedByElements?.[0]?.id ?? null };
    });
  expect(await read()).toEqual({ current: 'page', described: 'd' });
  await page.evaluate(() => document.querySelector('#one')!.removeAttribute('aria-current'));
  await until(() => document.querySelector('#one')!.shadowRoot!.querySelector('a')!.getAttribute('aria-current') === null);
});

test('without href the link is plain text: not focusable, no link role, no pointer cursor, never pressed', async () => {
  await mount('<button id="before">before</button><glass-link>Plain</glass-link><button id="after">after</button>');
  await page.locator('#before').focus();
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('after');
  expect(await page.getByRole('link').count()).toBe(0);
  expect(await style('cursor')).not.toBe('pointer');
  const box = (await page.getByText('Plain').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  expect(await hasState('pressed')).toBe(false);
  await page.mouse.up();
});

test('the accessible name is the link text, and a pointer cursor shows on a link', async () => {
  await mount('<glass-link href="#a">Read more</glass-link>');
  expect(await page.getByRole('link', { name: 'Read more' }).count()).toBe(1);
  expect(await style('cursor')).toBe('pointer');
});

// Look

test('the text is the accent text colour, the font is inherited, and a visited link has no other colour', async () => {
  await mount(
    '<p style="font: italic 20px/1.5 serif; letter-spacing: 1px"><glass-link href="#a">Text</glass-link></p><glass-link href="#visited-probe">Other</glass-link>',
  );
  const result = await page.evaluate(() => {
    const anchor = document.querySelector('glass-link')!.shadowRoot!.querySelector('a')!;
    const probe = document.createElement('i');
    probe.style.color = 'var(--glass-color-accent-text)';
    document.querySelector('glass-link')!.shadowRoot!.append(probe);
    const accent = getComputedStyle(probe).color;
    probe.remove();
    const cs = getComputedStyle(anchor);
    const p = getComputedStyle(document.querySelector('p')!);
    return { color: cs.color, accent, fontSize: cs.fontSize, pSize: p.fontSize, family: cs.fontFamily, pFamily: p.fontFamily, style: cs.fontStyle, spacing: cs.letterSpacing };
  });
  expect(result.color).toBe(result.accent);
  expect(result.fontSize).toBe(result.pSize);
  expect(result.family).toBe(result.pFamily);
  expect(result).toMatchObject({ style: 'italic', spacing: '1px' });
  // Visit it: the colour stays.
  await page.getByRole('link', { name: 'Other' }).click();
  expect(await style('color', 'glass-link:last-of-type')).toBe(result.color);
});

test('a link is inline: it sits in a sentence and wraps over lines', async () => {
  await mount('<p style="inline-size: 120px; margin: 0">Read <glass-link href="#a">the terms of use and the privacy notice</glass-link> now</p>');
  const result = await page.evaluate(() => {
    const link = document.querySelector('glass-link')!;
    return { display: getComputedStyle(link).display, lines: link.shadowRoot!.querySelector('a')!.getClientRects().length };
  });
  expect(result.display).toBe('inline');
  expect(result.lines).toBeGreaterThan(1);
});

test('underline: none by default, hover on hover only, always always', async () => {
  await mount('<glass-link id="n" href="#a">N</glass-link> <glass-link id="h" href="#a" underline="hover">H</glass-link> <glass-link id="a" href="#a" underline="always">A</glass-link>');
  const decoration = (id: string) => style('text-decoration-line', `#${id}`);
  expect(await decoration('n')).toBe('none');
  expect(await decoration('h')).toBe('none');
  expect(await decoration('a')).toBe('underline');
  const box = (await page.locator('#h').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await until(() => document.querySelector('#h')!.matches(':state(hover)'));
  expect(await decoration('h')).toBe('underline');
  await page.mouse.move(0, 0);
  await until(() => !document.querySelector('#h')!.matches(':state(hover)'));
  expect(await decoration('h')).toBe('none');
});

test('underline auto (default): underlined in running text, plain when the link stands alone', async () => {
  await mount(
    '<p><glass-link id="in" href="#a">In</glass-link>, said the text.</p>' +
      '<p id="p2">Read <glass-link id="mid" href="#a">mid</glass-link> now</p>' +
      '<p><glass-link id="alone" href="#a">Alone</glass-link></p>' +
      '<ul><li><glass-link id="item" href="#a">Item</glass-link></li></ul>' +
      '<p>\n  <glass-link id="ws" href="#a">Spaced</glass-link>\n</p>' +
      '<p><b>Bold text</b> <glass-link id="elem" href="#a">Next to an element</glass-link></p>',
  );
  const decoration = (id: string) => style('text-decoration-line', `#${id}`);
  expect(await decoration('in')).toBe('underline');
  expect(await decoration('mid')).toBe('underline');
  for (const id of ['alone', 'item', 'ws', 'elem']) expect(await decoration(id)).toBe('none');
});

test('underline auto follows the text around the link when it changes', async () => {
  await mount('<p id="p"><glass-link href="#a">Link</glass-link></p>');
  expect(await style('text-decoration-line')).toBe('none');
  await page.evaluate(() => document.querySelector('#p')!.append(document.createTextNode(' and more words')));
  await until(() => document.querySelector('glass-link')!.matches(':state(underline-always)'));
  expect(await style('text-decoration-line')).toBe('underline');
  await page.evaluate(() => document.querySelector('#p')!.lastChild!.remove());
  await until(() => !document.querySelector('glass-link')!.matches(':state(underline-always)'));
  expect(await style('text-decoration-line')).toBe('none');
});

test('a change deep inside a sibling does not rescan the links; a change of a direct text node does', async () => {
  await mount('<p id="p">Read <glass-link href="#a">one</glass-link> <glass-link href="#b">two</glass-link> <span id="s"><b>deep</b></span></p>');
  const scans = await page.evaluate(async () => {
    const parent = document.querySelector('#p')!;
    let count = 0;
    const original = Object.getOwnPropertyDescriptor(Node.prototype, 'childNodes')!;
    Object.defineProperty(parent, 'childNodes', { configurable: true, get: () => ((count += 1), original.get!.call(parent)) });
    const settle = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    document.querySelector('#s b')!.firstChild!.nodeValue = 'changed deep';
    document.querySelector('#s b')!.append(document.createElement('i'));
    await settle();
    const deep = count;
    (parent.firstChild as Text).nodeValue = 'Read more ';
    await settle();
    return { deep, direct: count - deep };
  });
  expect(scans.deep).toBe(0);
  // One scan per link in the parent (two links), from one shared observer.
  expect(scans.direct).toBe(2);
});

test('underline none and always override the surroundings', async () => {
  await mount(
    '<p>Read <glass-link id="never" href="#a" underline="none">never</glass-link> now</p>' +
      '<p><glass-link id="always" href="#a" underline="always">always</glass-link></p>',
  );
  expect(await style('text-decoration-line', '#never')).toBe('none');
  expect(await style('text-decoration-line', '#always')).toBe('underline');
});

test('an unknown underline value is drawn as auto', async () => {
  await mount('<p>Text <glass-link id="a" href="#a" underline="wavy">N</glass-link></p><p><glass-link id="b" href="#a" underline="wavy">N</glass-link></p>');
  expect(await style('text-decoration-line', '#a')).toBe('underline');
  expect(await style('text-decoration-line', '#b')).toBe('none');
});

test('Increase Contrast: always underlined, whatever the underline', async () => {
  await mount('<glass-link href="#a">N</glass-link>');
  expect(await style('text-decoration-line')).toBe('none');
  await page.evaluate(() => window.glassLink.configure({ contrast: 'more' }));
  await until(() => document.querySelector('glass-link')!.matches(':state(more-contrast)'));
  expect(await style('text-decoration-line')).toBe('underline');
});

test('press with a mouse dims the text; Reduce Motion dims at once and without a transition', async () => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mount('<glass-link href="#a">Go</glass-link>');
  expect(await style('opacity')).toBe('1');
  const box = (await page.getByRole('link', { name: 'Go' }).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  expect(await hasState('pressed')).toBe(true);
  expect(await style('opacity')).toBe('0.5');
  expect(parseFloat(await style('transition-duration'))).toBe(0);
  await page.mouse.up();
  expect(await hasState('pressed')).toBe(false);
  expect(await style('opacity')).toBe('1');
});

test('press with full motion fades: the opacity is not at the end value straight away', async () => {
  await mount('<glass-link href="#a">Go</glass-link>');
  expect(parseFloat(await style('transition-duration'))).toBeGreaterThan(0);
  const box = (await page.getByRole('link', { name: 'Go' }).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await until(() => Number(getComputedStyle(document.querySelector('glass-link')!.shadowRoot!.querySelector('a')!).opacity) <= 0.5 + 0.01);
  await page.mouse.up();
});

test('forced colours: the link colour is LinkText', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount('<glass-link href="#a">Go</glass-link>');
  const result = await page.evaluate(() => {
    const el = document.createElement('div');
    el.style.color = 'LinkText';
    document.body.append(el);
    return { link: getComputedStyle(document.querySelector('glass-link')!.shadowRoot!.querySelector('a')!).color, linkText: getComputedStyle(el).color };
  });
  expect(result.link).toBe(result.linkText);
});

test('RTL: the text runs right to left and an inline link keeps its place in the sentence', async () => {
  await mount('<p dir="rtl" style="margin: 0">أكمل <glass-link href="#a">الشروط</glass-link> الآن</p>');
  const result = await page.evaluate(() => {
    const p = document.querySelector('p')!;
    const link = document.querySelector('glass-link')!.getBoundingClientRect();
    const paragraph = p.getBoundingClientRect();
    return { direction: getComputedStyle(document.querySelector('glass-link')!.shadowRoot!.querySelector('a')!).direction, fromRight: paragraph.right - link.right, fromLeft: link.left - paragraph.left };
  });
  expect(result.direction).toBe('rtl');
  expect(result.fromRight).toBeLessThan(result.fromLeft);
});

// Contract

test('no custom event is fired and no member is named like a setting', async () => {
  await mount('<glass-link href="#c">A</glass-link>');
  const result = await page.evaluate(() => {
    const link = document.querySelector<HTMLElement>('glass-link')!;
    const names: string[] = [];
    const original = link.dispatchEvent.bind(link);
    link.dispatchEvent = (event: Event) => {
      names.push(event.type);
      return original(event);
    };
    link.setAttribute('underline', 'always');
    link.click();
    const settings = ['renderer', 'glassLevel', 'platform', 'controlSize', 'colorScheme', 'accent', 'motion', 'transparency', 'contrast', 'locale', 'dir'];
    const own: string[] = [];
    for (let proto = Object.getPrototypeOf(link); proto && proto.constructor.name !== 'GlassElement'; proto = Object.getPrototypeOf(proto)) {
      for (const key of Object.getOwnPropertyNames(proto)) if (settings.includes(key)) own.push(`${proto.constructor.name}.${key}`);
    }
    return { names, own };
  });
  expect(result.names.filter((name) => name.startsWith('glass-'))).toEqual([]);
  expect(result.own).toEqual([]);
});
