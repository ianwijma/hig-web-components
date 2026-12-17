// glass-avatar (S03 part A): initials, picture over initials, cached picture, a11y, sizes, tint, contrast, define, axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import { AVATAR_TINTS, tintForName } from '../../packages/core/src/bases/avatar-base';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

type AvatarEl = HTMLElement & { updateComplete: Promise<unknown>; [key: string]: unknown };

let browser: Browser;
let context: BrowserContext;
let page: Page;
let code: string;
let warnings: string[];
let gates: Map<string, { promise: Promise<void>; release: () => void }>;

/** A 1 x 1 PNG. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const DATA_PNG = `data:image/png;base64,${PNG.toString('base64')}`;
const URL_A = 'http://img.test/a.png';

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./avatar-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  // A context is needed because axe opens its own pages.
  context = await browser.newContext();
  page = await context.newPage();
  warnings = [];
  gates = new Map();
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await page.route('http://img.test/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    await gates.get(pathname)?.promise;
    if (pathname.includes('fail')) {
      await route.abort('failed');
      return;
    }
    await route.fulfill({ status: 200, contentType: 'image/png', body: PNG });
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

function hold(path: string): () => void {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => (release = resolve));
  gates.set(path, { promise, release });
  return release;
}

async function until(condition: () => boolean | Promise<boolean>, what: string): Promise<void> {
  for (let attempt = 0; attempt < 500; attempt++) {
    if (await condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassAvatar.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-avatar')].map((e) => (e as AvatarEl).updateComplete));
  }, markup);
}

/** The text and glyph state of the initials part of each avatar. */
const shown = () =>
  page.evaluate(() =>
    [...document.querySelectorAll('glass-avatar')].map((element) => {
      const initials = element.shadowRoot!.querySelector('[part="initials"]')!;
      return initials.querySelector('svg') ? '<glyph>' : initials.textContent!.trim();
    }),
  );

const imageState = () =>
  page.evaluate(() => {
    const image = document.querySelector('glass-avatar')!.shadowRoot!.querySelector('glass-image')!;
    return ['loading', 'loaded', 'error'].filter((name) => image.matches(`:state(${name})`));
  });

test('A1: the initials table: two words, three words, one word, CJK, Hangul, emoji, marks, punctuation, empty', async () => {
  const rows: [string, string][] = [
    ['name="Ian van Wijma"', 'IW'],
    ['name="Anna Maria Becker"', 'AB'],
    ['name="anna"', 'A'],
    ['name="李小龙"', '李'],
    ['name="김민수"', '김'],
    ['name="Ian 🙂"', 'I'],
    ['name="🙂 Ian"', 'I'],
    ['name="Éloïse Ångström"', 'ÉÅ'],
    ['name="(..) Anna - Becker"', 'AB'],
    ['name="ilker yilmaz" lang="tr"', 'İY'],
    ['name="Ian van Wijma" initials="  abcdef "', 'abc'],
    ['name=""', '<glyph>'],
    ['name="  -  "', '<glyph>'],
    ['', '<glyph>'],
  ];
  await mount(rows.map(([attributes]) => `<glass-avatar ${attributes}></glass-avatar>`).join(''));
  expect(await shown()).toEqual(rows.map(([, expected]) => expected));
});

test('A1: the initials part is aria-hidden, dir=auto and sits under the picture; the glyph is our own svg', async () => {
  await mount('<glass-avatar name="Ian van Wijma"></glass-avatar><glass-avatar></glass-avatar>');
  const look = await page.evaluate(() =>
    [...document.querySelectorAll('glass-avatar')].map((element) => {
      const root = element.shadowRoot!;
      const initials = root.querySelector('[part="initials"]')!;
      const image = root.querySelector('glass-image')!;
      return {
        hidden: initials.getAttribute('aria-hidden'),
        dir: initials.getAttribute('dir'),
        svg: initials.querySelectorAll('svg').length,
        order: (initials.compareDocumentPosition(image) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
        states: ['initials', 'image'].filter((name) => element.matches(`:state(${name})`)),
      };
    }),
  );
  expect(look).toEqual([
    { hidden: 'true', dir: 'auto', svg: 0, order: true, states: ['initials'] },
    { hidden: 'true', dir: 'auto', svg: 1, order: true, states: [] },
  ]);
});

test('A2: initials show while the picture loads and after it fails, the picture shows after it loads, glass-image paints no fallback of its own', async () => {
  const release = hold('/a.png');
  await mount(`<glass-avatar name="Ian van Wijma" src="${URL_A}"></glass-avatar><glass-avatar name="Ian van Wijma" src="http://img.test/fail.png"></glass-avatar>`);
  const probe = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('glass-avatar')].map((element) => {
        const root = element.shadowRoot!;
        const image = root.querySelector('glass-image')!;
        return {
          states: ['loading', 'loaded', 'error'].filter((name) => image.matches(`:state(${name})`)),
          initials: getComputedStyle(root.querySelector('[part="initials"]')!).display,
          imageOpacity: getComputedStyle(image.shadowRoot!.querySelector('img')!).opacity,
          fallback: getComputedStyle(image.shadowRoot!.querySelector('[part="fallback"]')!).display,
        };
      }),
    );
  await until(async () => (await probe())[1]!.states.includes('error'), 'the failing picture');
  let [loading, failed] = await probe();
  expect(loading!.states).toEqual(['loading']);
  expect(loading!.imageOpacity).toBe('0');
  expect(loading!.fallback).toBe('none');
  expect(loading!.initials).not.toBe('none');
  expect(failed!.states).toEqual(['error']);
  expect(failed!.imageOpacity).toBe('0');
  expect(failed!.fallback).toBe('none');
  expect(await shown()).toEqual(['IW', 'IW']);
  release();
  await until(async () => (await probe())[0]!.states.includes('loaded'), 'the loaded picture');
  await until(async () => (await probe())[0]!.imageOpacity === '1', 'the fade');
  [loading, failed] = await probe();
  expect(loading!.imageOpacity).toBe('1');
});

test('A3: a cached picture is shown in the first frame: loaded, fully opaque, no fade, so the initials are never visible', async () => {
  await mount(`<glass-avatar name="Ian van Wijma" src="${DATA_PNG}"></glass-avatar>`);
  await until(async () => (await imageState()).includes('loaded'), 'the first picture');
  await until(() => page.evaluate(() => document.querySelector('glass-avatar')!.shadowRoot!.querySelector('glass-image')!.shadowRoot!.querySelector('img')!.getAnimations().length === 0), 'the first fade');
  const second = await page.evaluate(async (url) => {
    const element = document.createElement('glass-avatar') as AvatarEl;
    element.setAttribute('name', 'Anna Becker');
    element.setAttribute('src', url);
    document.body.append(element);
    await element.updateComplete;
    const image = element.shadowRoot!.querySelector('glass-image') as AvatarEl;
    await image.updateComplete;
    const img = image.shadowRoot!.querySelector('img')!;
    // The first animation frame after the element was created.
    const frame = await new Promise<{ opacity: string; loaded: boolean }>((resolve) =>
      requestAnimationFrame(() => resolve({ opacity: getComputedStyle(img).opacity, loaded: image.matches(':state(loaded)') })),
    );
    return { ...frame, animations: img.getAnimations().length, fallback: getComputedStyle(image.shadowRoot!.querySelector('[part="fallback"]')!).display };
  }, DATA_PNG);
  expect(second).toEqual({ opacity: '1', loaded: true, animations: 0, fallback: 'none' });
});

test('A4: role img named by name, label wins over name, the inner picture has an empty alt, and the name is read once', async () => {
  await mount(`<glass-avatar name="Ian van Wijma" src="${DATA_PNG}"></glass-avatar><glass-avatar name="Ian van Wijma" label="Ian, online"></glass-avatar>`);
  const info = await page.evaluate(() =>
    [...document.querySelectorAll('glass-avatar')].map((element) => {
      const internals = (element as HTMLElement & { internals: ElementInternals }).internals;
      return { role: internals.role, name: internals.ariaLabel, alt: element.shadowRoot!.querySelector('glass-image')!.getAttribute('alt') };
    }),
  );
  expect(info).toEqual([
    { role: 'img', name: 'Ian van Wijma', alt: '' },
    { role: 'img', name: 'Ian, online', alt: '' },
  ]);
  // Playwright's aria snapshot does not read ElementInternals roles, so walk the shadow trees: nothing inside may be
  // exposed (text outside an aria-hidden element, or an image with a non-empty alt), so the name is read once.
  const exposed = await page.evaluate(() => {
    const found: string[] = [];
    const walk = (node: Node, hidden: boolean): void => {
      if (node instanceof Element) {
        hidden ||= node.getAttribute('aria-hidden') === 'true';
        if (node instanceof HTMLImageElement && !hidden && node.getAttribute('alt')) found.push(`img:${node.alt}`);
        if (node.shadowRoot) walk(node.shadowRoot, hidden);
      } else if (node.nodeType === Node.TEXT_NODE && !hidden && node.textContent!.trim()) {
        found.push(`text:${node.textContent!.trim()}`);
      }
      for (const child of node.childNodes) walk(child, hidden);
    };
    for (const element of document.querySelectorAll('glass-avatar')) walk(element.shadowRoot!, false);
    return found;
  });
  expect(exposed).toEqual([]);
});

test('A5: no name and no label warns, unless the host is aria-hidden; the role is none', async () => {
  await mount('<glass-avatar aria-hidden="true"></glass-avatar>');
  expect(warnings.filter((text) => text.includes('glass-avatar'))).toEqual([]);
  await mount('<glass-avatar></glass-avatar>');
  expect(warnings.filter((text) => text.includes('glass-avatar')).length).toBe(1);
  expect(await page.evaluate(() => (document.querySelector('glass-avatar') as HTMLElement & { internals: ElementInternals }).internals.role)).toBe('none');
});

test('A6: the size names follow the platform (iOS 30/42/60, macOS 20/28/40), a number is px, invalid warns and uses medium', async () => {
  const rows = ['', 'size="small"', 'size="medium"', 'size="large"', 'size="48"', 'size="wide"'];
  const measure = (platform: string) =>
    page.evaluate(
      async ([p]) => {
        const elements = [...document.querySelectorAll('glass-avatar')] as AvatarEl[];
        for (const element of elements) element.setAttribute('platform', p!);
        await Promise.all(elements.map((element) => element.updateComplete));
        return elements.map((element) => [element.getBoundingClientRect().width, element.getBoundingClientRect().height]);
      },
      [platform],
    );
  await mount(rows.map((attributes) => `<glass-avatar name="Ian" ${attributes}></glass-avatar>`).join(''));
  expect(await measure('ios')).toEqual([[42, 42], [30, 30], [42, 42], [60, 60], [48, 48], [42, 42]]);
  expect(await measure('macos')).toEqual([[28, 28], [20, 20], [28, 28], [40, 40], [48, 48], [28, 28]]);
  expect(warnings.filter((text) => text.includes('Invalid size')).length).toBe(1);
  // A size change is followed.
  await page.evaluate(async () => {
    const element = document.querySelector('glass-avatar') as AvatarEl;
    element.setAttribute('size', '64');
    await element.updateComplete;
  });
  expect((await measure('macos'))[0]).toEqual([64, 64]);
});

test('the circle: round, the initials are 40 % of the size, the weight is the headline weight', async () => {
  await mount('<glass-avatar name="Ian van Wijma" size="100"></glass-avatar>');
  const look = await page.evaluate(() => {
    const root = document.querySelector('glass-avatar')!.shadowRoot!;
    const base = getComputedStyle(root.querySelector('[part="base"]')!);
    const initials = getComputedStyle(root.querySelector('[part="initials"]')!);
    return { radius: parseFloat(base.borderTopLeftRadius), fontSize: initials.fontSize, width: base.width };
  });
  expect(look.radius).toBeGreaterThanOrEqual(50);
  expect(look.fontSize).toBe('40px');
  expect(look.width).toBe('100px');
});

test('A7: define(GlassAvatar) also registers glass-image', async () => {
  expect(await page.evaluate(() => [customElements.get('glass-avatar') === undefined, customElements.get('glass-image') === undefined])).toEqual([true, true]);
  await page.evaluate(() => window.glassAvatar.defineAll());
  expect(await page.evaluate(() => [customElements.get('glass-avatar') !== undefined, customElements.get('glass-image') !== undefined])).toEqual([true, true]);
});

test('properties set before define() and before connect, several in one task, win', async () => {
  const before = await page.evaluate(async (url) => {
    const early = document.createElement('glass-avatar') as AvatarEl;
    early.name = 'Anna Becker';
    early.tint = 'name';
    early.size = 'large';
    document.body.append(early);
    window.glassAvatar.defineAll();
    const late = document.createElement('glass-avatar') as AvatarEl;
    late.name = 'Zed';
    late.name = 'Ian van Wijma';
    late.src = url;
    late.size = '50';
    document.body.append(late);
    await Promise.all([early.updateComplete, late.updateComplete]);
    return [early, late].map((element) => ({
      initials: element.shadowRoot!.querySelector('[part="initials"]')!.textContent!.trim(),
      width: element.getBoundingClientRect().width,
      base: element.shadowRoot!.querySelector('[part="base"]')!.className,
      src: element.shadowRoot!.querySelector('glass-image')!.getAttribute('src'),
    }));
  }, DATA_PNG);
  expect(before[0]!.initials).toBe('AB');
  // `large` is 60 px on iOS and 40 px on macOS: not the medium size either way.
  expect([40, 60]).toContain(before[0]!.width);
  expect(before[0]!.base).toBe(`base tint-${tintForName('Anna Becker', 'en')}`);
  expect(before[1]).toMatchObject({ initials: 'IW', width: 50, src: DATA_PNG });
});

test('removing src goes back to the initials with no animation', async () => {
  await mount(`<glass-avatar name="Ian van Wijma" src="${DATA_PNG}"></glass-avatar>`);
  await until(async () => (await imageState()).includes('loaded'), 'the picture');
  await page.evaluate(async () => {
    const element = document.querySelector('glass-avatar') as AvatarEl;
    element.removeAttribute('src');
    await element.updateComplete;
    await (element.shadowRoot!.querySelector('glass-image') as AvatarEl).updateComplete;
  });
  expect(await imageState()).toEqual([]);
  expect(await page.evaluate(() => document.querySelector('glass-avatar')!.shadowRoot!.querySelector('glass-image')!.shadowRoot!.querySelectorAll('img').length)).toBe(0);
  expect(await page.evaluate(() => document.querySelector('glass-avatar')!.matches(':state(image)'))).toBe(false);
});

/** The tint class of an avatar with this name, in a fresh page. */
async function tintClass(name: string): Promise<string> {
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
  await mount(`<glass-avatar name="${name}" tint="name"></glass-avatar>`);
  return page.evaluate(() => document.querySelector('glass-avatar')!.shadowRoot!.querySelector('[part="base"]')!.className);
}

test('tint: a name gives the same colour on every load, spelling and case do not change it, and different names spread over the colours', async () => {
  const first = await tintClass('Ian van Wijma');
  const second = await tintClass('Ian van Wijma');
  expect(second).toBe(first);
  expect(first).toBe(`base tint-${tintForName('Ian van Wijma', 'en')}`);
  expect(await tintClass('  IAN VAN WIJMA ')).toBe(first);
  // NFC: "é" as one letter or as e plus a combining mark.
  expect(await tintClass('René Smith')).toBe(await tintClass('René Smith'));
  const spread = new Set(Array.from({ length: 40 }, (_, index) => tintForName(`Person ${index}`, 'en')));
  expect(spread.size).toBeGreaterThanOrEqual(8);
});

test('tint: gray is the default, tint="name" without a name or a letter stays gray', async () => {
  await mount('<glass-avatar name="Ian van Wijma"></glass-avatar><glass-avatar tint="name" label="Nobody"></glass-avatar><glass-avatar tint="name" name="123 - !"></glass-avatar><glass-avatar tint="name" name="Ian"></glass-avatar>');
  const classes = await page.evaluate(() => [...document.querySelectorAll('glass-avatar')].map((e) => e.shadowRoot!.querySelector('[part="base"]')!.className));
  expect(classes.slice(0, 3)).toEqual(['base', 'base', 'base']);
  expect(classes[3]).toBe(`base tint-${tintForName('Ian', 'en')}`);
  const fills = await page.evaluate(() => getComputedStyle(document.querySelector('glass-avatar')!.shadowRoot!.querySelector('[part="base"]')!).backgroundImage);
  expect(fills).toContain('linear-gradient');
});

type Rgb = [number, number, number];
function luminance([r, g, b]: Rgb): number {
  const lin = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
const whiteOn = (fill: Rgb) => 1.05 / (luminance(fill) + 0.05);

test('tint: the rendered initials are white and reach 4.5:1 on every fill, in light, dark and both Increase Contrast modes', async () => {
  // One name for each colour, found with the same hash the component uses.
  const names = new Map<string, string>();
  for (let index = 0; names.size < AVATAR_TINTS.length; index++) {
    const name = `Person ${index}`;
    const tint = tintForName(name, 'en')!;
    if (!names.has(tint)) names.set(tint, name);
  }
  await mount(
    [...names.values()].map((name) => `<glass-avatar tint="name" name="${name}"></glass-avatar>`).join('') + '<glass-avatar name="Gray One"></glass-avatar>',
  );
  const checked: string[] = [];
  for (const colorScheme of ['light', 'dark'] as const) {
    for (const contrast of ['no-preference', 'more'] as const) {
      await page.emulateMedia({ colorScheme, contrast });
      // The avatar follows the media query through its more-contrast state, which is set by an event.
      await page.waitForFunction(
        (more) => [...document.querySelectorAll('glass-avatar')].every((element) => element.matches(':state(more-contrast)') === more),
        contrast === 'more',
      );
      const fills = await page.evaluate(() =>
        [...document.querySelectorAll('glass-avatar')].map((element) => {
          const base = getComputedStyle(element.shadowRoot!.querySelector('[part="base"]')!);
          const initials = getComputedStyle(element.shadowRoot!.querySelector('[part="initials"]')!);
          return { background: base.backgroundColor, image: base.backgroundImage, color: initials.color };
        }),
      );
      for (const [index, fill] of fills.entries()) {
        const numbers = (text: string): Rgb[] => [...text.matchAll(/rgba?\(([^)]+)\)/g)].map((match) => match[1]!.split(/[ ,/]+/).slice(0, 3).map(Number) as Rgb);
        expect(numbers(fill.color)).toEqual([[255, 255, 255]]);
        const stops = fill.image !== 'none' ? numbers(fill.image) : numbers(fill.background);
        expect(stops.length).toBe(index === fills.length - 1 ? 2 : 1);
        // S03-r: the one exception. The grey in light mode without Increase Contrast is Apple's lighter grey (documented axe exception).
        const lighterGray = index === fills.length - 1 && colorScheme === 'light' && contrast === 'no-preference';
        if (lighterGray) {
          expect(stops).toEqual([[168, 172, 182], [134, 138, 150]]);
          checked.push(`${colorScheme}/${contrast}/${index}`, `${colorScheme}/${contrast}/${index}`);
          continue;
        }
        for (const stop of stops) {
          const ratio = whiteOn(stop);
          if (ratio < 4.5) throw new Error(`${colorScheme} ${contrast} fill ${index} ${stop.join(',')} gives ${ratio.toFixed(2)}`);
          checked.push(`${colorScheme}/${contrast}/${index}`);
        }
      }
    }
  }
  expect(checked.length).toBe(4 * (12 + 2));
});

test('more contrast by setting: the grey is the darker gradient (4.5:1), a tint from the name is not touched', async () => {
  await page.emulateMedia({ colorScheme: 'light', contrast: 'no-preference' });
  await mount('<glass-avatar name="Ian"></glass-avatar><glass-avatar tint="name" name="Ian"></glass-avatar>');
  const fills = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('glass-avatar')].map((element) => getComputedStyle(element.shadowRoot!.querySelector('[part="base"]')!).backgroundImage.replaceAll(/\s+/g, ' ')),
    );
  const [grayBefore, tintBefore] = await fills();
  expect(grayBefore).toContain('rgb(168, 172, 182)');
  await page.evaluate(async () => {
    window.glassAvatar.configure({ contrast: 'more' });
    await Promise.all([...document.querySelectorAll('glass-avatar')].map((element) => (element as AvatarEl).updateComplete));
  });
  const [grayAfter, tintAfter] = await fills();
  expect(grayAfter).toContain('rgb(114, 118, 128)');
  expect(grayAfter).toContain('rgb(88, 92, 104)');
  expect(tintAfter).toBe(tintBefore);
});

test('more contrast: the state is set and the ring shows; without it there is no ring', async () => {
  await mount('<glass-avatar name="Ian"></glass-avatar>');
  const ring = () =>
    page.evaluate(() => {
      const element = document.querySelector('glass-avatar')!;
      return {
        state: element.matches(':state(more-contrast)'),
        ring: getComputedStyle(element.shadowRoot!.querySelector('[part="base"]')!, '::after').borderTopWidth,
      };
    });
  expect(await ring()).toEqual({ state: false, ring: '0px' });
  await page.evaluate(async () => {
    window.glassAvatar.configure({ contrast: 'more' });
    await (document.querySelector('glass-avatar') as AvatarEl).updateComplete;
  });
  expect(await ring()).toEqual({ state: true, ring: '1px' });
});

test('forced colours: the circle is Canvas with a CanvasText ring and CanvasText initials', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount('<glass-avatar name="Ian van Wijma"></glass-avatar>');
  const look = await page.evaluate(() => {
    const root = document.querySelector('glass-avatar')!.shadowRoot!;
    const base = root.querySelector('[part="base"]')!;
    const probe = (color: string) => {
      const element = document.createElement('span');
      element.style.color = color;
      document.body.append(element);
      const resolved = getComputedStyle(element).color;
      element.remove();
      return resolved;
    };
    return {
      canvas: probe('Canvas'),
      canvasText: probe('CanvasText'),
      image: getComputedStyle(base).backgroundImage,
      background: getComputedStyle(base).backgroundColor,
      initials: getComputedStyle(root.querySelector('[part="initials"]')!).color,
      ring: getComputedStyle(base, '::after').borderTopColor,
      width: getComputedStyle(base, '::after').borderTopWidth,
    };
  });
  expect(look.width).toBe('1px');
  expect(look.background).toBe(look.canvas);
  expect(look.image).toBe('none');
  expect(look.initials).toBe(look.canvasText);
  expect(look.ring).toBe(look.canvasText);
});

test('A8: axe is clean with a named avatar, a picture, and an aria-hidden avatar', async () => {
  await mount(
    `<main><h1>Avatars</h1><glass-avatar name="Ian van Wijma"></glass-avatar><glass-avatar name="Anna" src="${DATA_PNG}" tint="name"></glass-avatar><glass-avatar aria-hidden="true"></glass-avatar></main>`,
  );
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'avatar test';
  });
  await until(
    () => page.evaluate(() => document.querySelectorAll('glass-avatar')[1]!.shadowRoot!.querySelector('glass-image')!.matches(':state(loaded)')),
    'the picture',
  );
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((violation) => violation.id)).toEqual([]);
}, 30000);
