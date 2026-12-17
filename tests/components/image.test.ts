// glass-image (S03 part B): load fade, cache, error, src swap, stale results, events, alt warning, radius, forced colours, axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';

type ImageEl = HTMLElement & { updateComplete: Promise<unknown>; src: string | null; alt: string | null; currentSrc: string; complete: boolean; naturalWidth: number };

declare global {
  interface Window {
    /** Events the host got, in order. */
    log: string[];
  }
}

let browser: Browser;
let context: BrowserContext;
let page: Page;
let code: string;
let warnings: string[];
/** Paths the fake image server was asked for, in order. */
let requests: string[];
/** Paths that wait for `release()` before they answer. */
let gates: Map<string, { promise: Promise<void>; release: () => void }>;

/** A 1 x 1 PNG. */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
/** An SVG with a viewBox but no width or height: its naturalWidth is 0 in the HTML spec, yet it loads fine. */
const VIEWBOX_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="teal"/></svg>';
const URL_A = 'http://img.test/a.png';
const URL_B = 'http://img.test/b.png';

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./image-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  requests = [];
  gates = new Map();
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  // The fake image server: `/fail*` is a network error, any other path is the PNG, after its gate (if it has one) opens.
  await page.route('http://img.test/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    requests.push(pathname);
    await gates.get(pathname)?.promise;
    if (pathname.includes('fail')) {
      await route.abort('failed');
      return;
    }
    // A path with `once` answers the first request only and fails every later one: a reload of it fails, like a server that does not allow CORS.
    // (Playwright adds the CORS header to fulfilled answers itself, so the test cannot rely on a missing header.)
    if (pathname.includes('once') && requests.filter((path) => path === pathname).length > 1) {
      await route.abort('failed');
      return;
    }
    const headers: Record<string, string> = { 'cache-control': 'max-age=3600', 'access-control-allow-origin': '*' };
    if (pathname.endsWith('.svg')) {
      await route.fulfill({ status: 200, contentType: 'image/svg+xml', body: VIEWBOX_SVG, headers });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'image/png', body: PNG, headers });
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

/** Makes `path` wait. Call the result to answer it. Set it up before the image asks. */
function hold(path: string): () => void {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => (release = resolve));
  gates.set(path, { promise, release });
  return release;
}

/** Polls a condition on the test side (the network is not ours to time). */
async function until(condition: () => boolean | Promise<boolean>, what: string): Promise<void> {
  for (let attempt = 0; attempt < 500; attempt++) {
    if (await condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassImage.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('glass-image')].map((e) => (e as ImageEl).updateComplete));
  }, markup);
}

/** Creates a `glass-image` with listeners on its `load` and `error` (into `window.log`), then connects it. */
async function createLogged(attributes: Record<string, string>) {
  await page.evaluate(async (attrs) => {
    window.glassImage.defineAll();
    window.log = [];
    const element = document.createElement('glass-image') as ImageEl;
    element.addEventListener('load', () => window.log.push('load'));
    element.addEventListener('error', () => window.log.push('error'));
    for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, value);
    document.body.append(element);
    await element.updateComplete;
  }, attributes);
}

const states = () =>
  page.evaluate(() => {
    const element = document.querySelector('glass-image')!;
    return ['loading', 'loaded', 'error'].filter((name) => element.matches(`:state(${name})`));
  });

const untilState = (name: string) =>
  until(async () => (await states()).includes(name), `state ${name}`);

const log = () => page.evaluate(() => window.log.slice());

/** Lets a few animation frames run. */
const frames = (count = 3) =>
  page.evaluate(
    (n) =>
      new Promise<void>((resolve) => {
        let left = n;
        const step = () => (--left > 0 ? requestAnimationFrame(step) : resolve());
        requestAnimationFrame(step);
      }),
    count,
  );

const glassWarnings = () => warnings.filter((text) => text.startsWith('[glass]'));

test('I1: the image fades in: placeholder and a hidden image while loading, one animation at load, then fully shown', async () => {
  const release = hold('/a.png');
  await page.evaluate(async (url) => {
    window.glassImage.defineAll();
    window.log = [];
    const element = document.createElement('glass-image') as ImageEl;
    // The number of animations on the image at the moment the host gets `load`.
    element.addEventListener('load', () => window.log.push(String(element.shadowRoot!.querySelector('.image')!.getAnimations().length)));
    element.setAttribute('alt', 'A');
    element.setAttribute('src', url);
    document.body.append(element);
    await element.updateComplete;
  }, URL_A);
  await until(() => requests.includes('/a.png'), 'the request');
  expect(await states()).toEqual(['loading']);
  const while_loading = await page.evaluate(() => {
    const root = document.querySelector('glass-image')!.shadowRoot!;
    return {
      opacity: getComputedStyle(root.querySelector('.image')!).opacity,
      placeholder: getComputedStyle(root.querySelector('[part="fallback"]')!).display,
    };
  });
  expect(while_loading).toEqual({ opacity: '0', placeholder: 'block' });
  release();
  await untilState('loaded');
  expect(await log()).toEqual(['1']);
  await until(
    () =>
      page.evaluate(() => {
        const image = document.querySelector('glass-image')!.shadowRoot!.querySelector('.image')!;
        return getComputedStyle(image).opacity === '1' && image.getAnimations().length === 0;
      }),
    'the fade to end',
  );
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('glass-image')!.shadowRoot!.querySelector('[part="fallback"]')!).display)).toBe('none');
});

test('I1: motion="none" shows the image at once, with no animation', async () => {
  await createLogged({ alt: 'A', src: URL_A, motion: 'none' });
  await untilState('loaded');
  expect(
    await page.evaluate(() => {
      const image = document.querySelector('glass-image')!.shadowRoot!.querySelector('.image')!;
      return [getComputedStyle(image).opacity, image.getAnimations().length];
    }),
  ).toEqual(['1', 0]);
});

test('I2: a cached image (the same src a second time) is loaded in the first frame: no fade, no placeholder', async () => {
  // A data URL: Playwright turns the HTTP cache of Firefox off while a route is set, but its image cache works.
  const data = `data:image/png;base64,${PNG.toString('base64')}`;
  await createLogged({ alt: 'A', src: data });
  await untilState('loaded');
  await until(() => page.evaluate(() => document.querySelector('glass-image')!.shadowRoot!.querySelector('.image')!.getAnimations().length === 0), 'the first fade');
  const second = await page.evaluate(async (url) => {
    const element = document.createElement('glass-image') as ImageEl;
    const events: string[] = [];
    window.log = events;
    element.addEventListener('load', () => events.push('load'));
    element.setAttribute('alt', 'B');
    element.setAttribute('src', url);
    document.body.append(element);
    await element.updateComplete;
    const image = element.shadowRoot!.querySelector('.image')!;
    return {
      loaded: element.matches(':state(loaded)'),
      loading: element.matches(':state(loading)'),
      opacity: getComputedStyle(image).opacity,
      animations: image.getAnimations().length,
      placeholder: getComputedStyle(element.shadowRoot!.querySelector('[part="fallback"]')!).display,
      events,
    };
  }, data);
  expect(second).toEqual({ loaded: true, loading: false, opacity: '1', animations: 0, placeholder: 'none', events: ['load'] });
  // The `load` of the cached image that the browser fires later changes nothing: no second event, no fade.
  await frames(5);
  expect(await log()).toEqual(['load']);
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-image')][1]!.shadowRoot!.querySelector('.image')!.getAnimations().length)).toBe(0);
});

test('I3: a failed image is in state error, shows the fallback, and keeps its alt in the accessibility tree', async () => {
  await mount('<glass-image src="http://img.test/fail.png" alt="A lighthouse"></glass-image>');
  await untilState('error');
  expect(await states()).toEqual(['error']);
  const look = await page.evaluate(() => {
    const root = document.querySelector('glass-image')!.shadowRoot!;
    const fallback = root.querySelector('[part="fallback"]')!;
    const image = root.querySelector('img')!;
    return {
      fallback: getComputedStyle(fallback).display,
      hiddenFromScreen: fallback.getAttribute('aria-hidden'),
      imageOpacity: getComputedStyle(image).opacity,
      alt: image.getAttribute('alt'),
      imageDisplay: getComputedStyle(image).display,
      imageVisibility: getComputedStyle(image).visibility,
    };
  });
  expect(look).toEqual({ fallback: 'block', hiddenFromScreen: 'true', imageOpacity: '0', alt: 'A lighthouse', imageDisplay: 'block', imageVisibility: 'visible' });
  // The browser's own tree (aria snapshot works in every engine and looks into the shadow root).
  const tree = await page.locator('glass-image').ariaSnapshot();
  expect(tree).toContain('A lighthouse');
});

test('I3: a new src leaves the error state', async () => {
  await mount('<glass-image src="http://img.test/fail.png" alt="A"></glass-image>');
  await untilState('error');
  await page.evaluate(async (url) => {
    const element = document.querySelector('glass-image') as ImageEl;
    element.src = url;
    await element.updateComplete;
  }, URL_A);
  await untilState('loaded');
  expect(await states()).toEqual(['loaded']);
});

test('I4: src changed during a load: the slow first result is ignored (one load, the latest src)', async () => {
  const releaseSlow = hold('/slow.png');
  await createLogged({ alt: 'A', src: 'http://img.test/slow.png' });
  await until(() => requests.includes('/slow.png'), 'the slow request');
  // The first image is dropped from the page, but its request goes on and its `load` comes later.
  const stale = await page.evaluate(() => {
    const element = document.querySelector('glass-image') as ImageEl;
    const first = element.shadowRoot!.querySelector('img')!;
    (window as unknown as { staleDone: Promise<void> }).staleDone = new Promise<void>((resolve) => first.addEventListener('load', () => resolve()));
    return true;
  });
  expect(stale).toBe(true);
  await page.evaluate(async (url) => {
    const element = document.querySelector('glass-image') as ImageEl;
    element.src = url;
    await element.updateComplete;
  }, URL_B);
  await untilState('loaded');
  expect(await log()).toEqual(['load']);
  releaseSlow();
  await page.evaluate(() => (window as unknown as { staleDone: Promise<void> }).staleDone);
  await frames(5);
  expect(await log()).toEqual(['load']);
  expect(await page.evaluate(() => (document.querySelector('glass-image') as ImageEl).currentSrc)).toBe(URL_B);
  expect(await states()).toEqual(['loaded']);
});

test('I4: src changed during a load: the slow first error is ignored too (no error, still loaded)', async () => {
  const releaseSlow = hold('/slow-fail.png');
  await createLogged({ alt: 'A', src: 'http://img.test/slow-fail.png' });
  await until(() => requests.includes('/slow-fail.png'), 'the slow request');
  await page.evaluate(() => {
    const element = document.querySelector('glass-image') as ImageEl;
    const first = element.shadowRoot!.querySelector('img')!;
    (window as unknown as { staleDone: Promise<void> }).staleDone = new Promise<void>((resolve) => first.addEventListener('error', () => resolve()));
  });
  await page.evaluate(async (url) => {
    const element = document.querySelector('glass-image') as ImageEl;
    element.src = url;
    await element.updateComplete;
  }, URL_B);
  await untilState('loaded');
  releaseSlow();
  await page.evaluate(() => (window as unknown as { staleDone: Promise<void> }).staleDone);
  await frames(5);
  expect(await log()).toEqual(['load']);
  expect(await states()).toEqual(['loaded']);
});

test('I5: src set twice in one task: only the last one is requested and one result is honoured', async () => {
  await createLogged({ alt: 'A' });
  await page.evaluate(async ([first, second]) => {
    const element = document.querySelector('glass-image') as ImageEl;
    element.src = first!;
    element.src = second!;
    await element.updateComplete;
  }, [URL_A, URL_B]);
  await untilState('loaded');
  await frames(5);
  expect(requests).toEqual(['/b.png']);
  expect(await log()).toEqual(['load']);
  expect(await page.evaluate(() => (document.querySelector('glass-image') as ImageEl).currentSrc)).toBe(URL_B);
});

test('I6: src set as a property before define() is applied once the element is upgraded', async () => {
  await page.evaluate((url) => {
    window.log = [];
    const element = document.createElement('glass-image') as ImageEl;
    element.addEventListener('load', () => window.log.push('load'));
    element.src = url;
    document.body.append(element);
    window.glassImage.defineAll();
  }, URL_A);
  await untilState('loaded');
  expect(await page.evaluate(() => (document.querySelector('glass-image') as ImageEl).currentSrc)).toBe(URL_A);
  expect(await log()).toEqual(['load']);
  expect(requests).toEqual(['/a.png']);
});

test('I6: src set as a property before the element is connected is loaded once', async () => {
  await page.evaluate(async (url) => {
    window.glassImage.defineAll();
    window.log = [];
    const element = document.createElement('glass-image') as ImageEl;
    element.addEventListener('load', () => window.log.push('load'));
    element.alt = 'A';
    element.src = url;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    document.body.append(element);
  }, URL_A);
  await untilState('loaded');
  await frames(3);
  expect(requests).toEqual(['/a.png']);
  expect(await log()).toEqual(['load']);
});

test('I7: a src swap keeps the old image on screen until the new one is decoded: there is never a frame with neither', async () => {
  await createLogged({ alt: 'A', src: URL_A, motion: 'none' });
  await untilState('loaded');
  const releaseB = hold('/b.png');
  // Every frame: the highest opacity among the images. 1 means one image is fully on screen.
  await page.evaluate(() => {
    const element = document.querySelector('glass-image') as ImageEl;
    const seen: number[] = [];
    (window as unknown as { seen: number[]; sampling: boolean }).seen = seen;
    (window as unknown as { sampling: boolean }).sampling = true;
    const step = () => {
      const images = [...element.shadowRoot!.querySelectorAll('.image')];
      seen.push(Math.max(0, ...images.map((image) => parseFloat(getComputedStyle(image).opacity))));
      if ((window as unknown as { sampling: boolean }).sampling) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    element.src = 'http://img.test/b.png';
  });
  await until(() => requests.includes('/b.png'), 'the request for B');
  await frames(3);
  const while_waiting = await page.evaluate(() => {
    const element = document.querySelector('glass-image') as ImageEl;
    return {
      images: element.shadowRoot!.querySelectorAll('.image').length,
      state: element.matches(':state(loaded)'),
      // Not the old image: the browser sets currentSrc of the new one when it is ready (it differs per engine), never A.
      oldSrc: element.currentSrc === 'http://img.test/a.png',
      complete: element.complete,
      naturalWidth: element.naturalWidth,
    };
  });
  // The old image and the new one that is not loaded yet. Like a native <img>, the getters follow the new src (still pending).
  expect(while_waiting).toEqual({ images: 2, state: true, oldSrc: false, complete: false, naturalWidth: 0 });
  releaseB();
  await until(() => page.evaluate(() => window.log.length === 2), 'the swap');
  await frames(3);
  const result = await page.evaluate(() => {
    (window as unknown as { sampling: boolean }).sampling = false;
    const element = document.querySelector('glass-image') as ImageEl;
    return { seen: (window as unknown as { seen: number[] }).seen, images: element.shadowRoot!.querySelectorAll('.image').length };
  });
  expect(result.images).toBe(1);
  expect(Math.min(...result.seen)).toBe(1);
  expect(await log()).toEqual(['load', 'load']);
});

test('I7: with motion the new image fades in over the old one, and the old one goes after the fade', async () => {
  await createLogged({ alt: 'A', src: URL_A });
  await untilState('loaded');
  await until(() => page.evaluate(() => document.querySelector('glass-image')!.shadowRoot!.querySelector('.image')!.getAnimations().length === 0), 'the first fade');
  const releaseB = hold('/b.png');
  await page.evaluate(() => ((document.querySelector('glass-image') as ImageEl).src = 'http://img.test/b.png'));
  await until(() => requests.includes('/b.png'), 'the request for B');
  releaseB();
  await until(() => page.evaluate(() => (window.log.length === 2)), 'the second load');
  // At the second `load` both images are there: the old one under the new one, which is fading in.
  expect(
    await page.evaluate(() => {
      const images = [...document.querySelector('glass-image')!.shadowRoot!.querySelectorAll('.image')];
      return { count: images.length, incoming: images.map((image) => image.classList.contains('incoming')) };
    }),
  ).toEqual({ count: 2, incoming: [false, true] });
  await until(() => page.evaluate(() => document.querySelector('glass-image')!.shadowRoot!.querySelectorAll('.image').length === 1), 'the old image to go');
  expect(await page.evaluate(() => document.querySelector('glass-image')!.shadowRoot!.querySelector('.image')!.classList.contains('incoming'))).toBe(false);
});

test('I7: the old image stays until the new one is DECODED (decode() is waited for)', async () => {
  await createLogged({ alt: 'A', src: URL_A, motion: 'none' });
  await untilState('loaded');
  await frames(2);
  // decode() of the next image waits for the test.
  await page.evaluate(() => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    (window as unknown as { releaseDecode: () => void }).releaseDecode = release;
    HTMLImageElement.prototype.decode = () => gate;
  });
  await page.evaluate(() => ((document.querySelector('glass-image') as ImageEl).src = 'http://img.test/b.png'));
  // The new image has loaded (the network is done), but is not decoded.
  await until(
    () =>
      page.evaluate(() => {
        const images = document.querySelector('glass-image')!.shadowRoot!.querySelectorAll('img');
        return images.length === 2 && images[1]!.complete && images[1]!.naturalWidth > 0;
      }),
    'B to load',
  );
  await frames(3);
  const waiting = await page.evaluate(() => {
    const images = [...document.querySelector('glass-image')!.shadowRoot!.querySelectorAll('img')];
    return { opacities: images.map((image) => getComputedStyle(image).opacity), log: window.log.slice() };
  });
  expect(waiting).toEqual({ opacities: ['1', '0'], log: ['load'] });
  await page.evaluate(() => (window as unknown as { releaseDecode: () => void }).releaseDecode());
  await until(() => page.evaluate(() => window.log.length === 2), 'the swap after decode');
  await until(() => page.evaluate(() => document.querySelector('glass-image')!.shadowRoot!.querySelectorAll('.image').length === 1), 'the old image to go');
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('glass-image')!.shadowRoot!.querySelector('.image')!).opacity)).toBe('1');
});

test('I7: a rejected decode() does not stop the image: it shows and the state is loaded', async () => {
  await page.evaluate(() => {
    HTMLImageElement.prototype.decode = () => Promise.reject(new DOMException('no', 'EncodingError'));
  });
  await createLogged({ alt: 'A', src: URL_A, motion: 'none' });
  await untilState('loaded');
  await until(() => page.evaluate(() => getComputedStyle(document.querySelector('glass-image')!.shadowRoot!.querySelector('.image')!).opacity === '1'), 'the image to show');
  expect(await states()).toEqual(['loaded']);
  expect(await log()).toEqual(['load']);
});

test('the getters follow the new src: at the host load event they hold the new image', async () => {
  await createLogged({ alt: 'A', src: URL_A });
  await untilState('loaded');
  await page.evaluate(() => {
    const element = document.querySelector('glass-image') as ImageEl & { naturalHeight: number };
    const win = window as unknown as { atLoad: unknown[] };
    win.atLoad = [];
    element.addEventListener('load', () => win.atLoad.push([element.currentSrc, element.complete, element.naturalWidth, element.naturalHeight]));
    element.src = 'http://img.test/b.png';
  });
  await until(() => page.evaluate(() => (window as unknown as { atLoad: unknown[] }).atLoad.length === 1), 'the second load');
  expect(await page.evaluate(() => (window as unknown as { atLoad: unknown[] }).atLoad[0])).toEqual([URL_B, true, 1, 1]);
});

test('disconnect and reconnect during a load: it ends loaded, with one load event', async () => {
  const release = hold('/a.png');
  await createLogged({ alt: 'A', src: URL_A, motion: 'none' });
  await until(() => requests.includes('/a.png'), 'the request');
  await page.evaluate(async () => {
    const element = document.querySelector('glass-image') as ImageEl;
    element.remove();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    document.body.append(element);
    await element.updateComplete;
  });
  release();
  await untilState('loaded');
  await frames(5);
  expect(await log()).toEqual(['load']);
  expect(requests).toEqual(['/a.png']);
  expect(await states()).toEqual(['loaded']);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('glass-image')!.shadowRoot!.querySelector('.image')!).opacity)).toBe('1');
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('glass-image')!.shadowRoot!.querySelector('[part="fallback"]')!).display)).toBe('none');
});

test('a src change in the middle of the first fade keeps the placeholder until the new image is committed', async () => {
  const releaseB = hold('/b.png');
  await page.evaluate(async (url) => {
    window.glassImage.defineAll();
    const element = document.createElement('glass-image') as ImageEl;
    element.setAttribute('alt', 'A');
    element.setAttribute('src', url);
    // At the first `load` the fade has just begun: change src right now.
    element.addEventListener('load', () => ((element as ImageEl).src = 'http://img.test/b.png'), { once: true });
    document.body.append(element);
    await element.updateComplete;
  }, URL_A);
  await untilState('loaded');
  await until(() => requests.includes('/b.png'), 'the request for B');
  const placeholder = () => page.evaluate(() => getComputedStyle(document.querySelector('glass-image')!.shadowRoot!.querySelector('[part="fallback"]')!).display);
  expect(await placeholder()).toBe('block');
  await frames(3);
  expect(await placeholder()).toBe('block');
  releaseB();
  await until(() => page.evaluate(() => document.querySelector('glass-image')!.shadowRoot!.querySelectorAll('.image').length === 1 && getComputedStyle(document.querySelector('glass-image')!.shadowRoot!.querySelector('[part="fallback"]')!).display === 'none'), 'B to be committed');
});

test('a src change in the middle of the fade of a swap keeps the newest loaded picture, never the older one', async () => {
  await createLogged({ alt: 'A', src: URL_A });
  await untilState('loaded');
  const pictures = () =>
    page.evaluate(() =>
      [...document.querySelector('glass-image')!.shadowRoot!.querySelectorAll<HTMLImageElement>('.image')].map((image) => ({
        src: image.currentSrc.replace('http://img.test', ''),
        opacity: parseFloat(getComputedStyle(image).opacity),
      })),
    );
  await until(async () => (await pictures()).every((picture) => picture.opacity === 1), 'A to be fully faded in');
  const releaseC = hold('/c.png');
  await page.evaluate(() => {
    const element = document.querySelector('glass-image') as ImageEl;
    // At the `load` of B the fade of B has just begun, A is still on show: ask for C right now.
    element.addEventListener('load', () => (element.src = 'http://img.test/c.png'), { once: true });
    element.src = 'http://img.test/b.png';
  });
  await until(() => requests.includes('/c.png'), 'the request for C');
  for (let frame = 0; frame < 8; frame += 1) {
    await frames(1);
    const shown = (await pictures()).filter((picture) => picture.opacity > 0).map((picture) => picture.src);
    // B is on screen (maybe still fading), the older A is not.
    expect(shown).toContain('/b.png');
    expect(shown).not.toContain('/a.png');
  }
  releaseC();
  await until(async () => {
    const left = await pictures();
    return left.length === 1 && left[0]!.src === '/c.png' && left[0]!.opacity === 1;
  }, 'C to replace B');
});

/** Makes every engine report what the HTML spec says: naturalWidth 0 for an SVG without width and height (Chromium reports 300). */
const reportZeroSizeSvg = () =>
  page.evaluate(() => {
    const original = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'naturalWidth')!;
    Object.defineProperty(HTMLImageElement.prototype, 'naturalWidth', {
      configurable: true,
      get(this: HTMLImageElement) {
        return this.currentSrc.endsWith('.svg') ? 0 : (original.get!.call(this) as number);
      },
    });
  });

test('a viewBox-only SVG (naturalWidth 0) is a loaded image: state loaded, one load, no error', async () => {
  await reportZeroSizeSvg();
  await createLogged({ alt: 'Logo', src: 'http://img.test/logo.svg', motion: 'none' });
  await untilState('loaded');
  await frames(5);
  expect(await log()).toEqual(['load']);
  expect(await states()).toEqual(['loaded']);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('glass-image')!.shadowRoot!.querySelector('.image')!).opacity)).toBe('1');
});

test('a viewBox-only SVG that is already cached is loaded too', async () => {
  await reportZeroSizeSvg();
  await createLogged({ alt: 'Logo', src: 'http://img.test/logo.svg', motion: 'none' });
  await untilState('loaded');
  await page.evaluate(() => document.body.replaceChildren());
  await createLogged({ alt: 'Logo', src: 'http://img.test/logo.svg', motion: 'none' });
  await untilState('loaded');
  await frames(5);
  expect(await log()).toEqual(['load']);
  expect(await states()).toEqual(['loaded']);
});

test('sizes without srcset changes nothing; crossorigin and referrerpolicy reload like a new src: one more load, still loaded', async () => {
  await createLogged({ alt: 'A', src: URL_A, motion: 'none' });
  await untilState('loaded');
  await frames(3);
  await page.evaluate(async () => {
    const element = document.querySelector('glass-image') as ImageEl;
    element.setAttribute('sizes', '40px');
    await element.updateComplete;
  });
  await frames(10);
  expect(await log()).toEqual(['load']);
  await page.evaluate(async () => {
    const element = document.querySelector('glass-image') as ImageEl;
    element.setAttribute('crossorigin', 'anonymous');
    element.setAttribute('referrerpolicy', 'no-referrer');
    await element.updateComplete;
  });
  await until(async () => (await log()).length === 2, 'the load of the reload');
  await frames(10);
  expect(await log()).toEqual(['load', 'load']);
  expect(await states()).toEqual(['loaded']);
  expect(
    await page.evaluate(() => {
      const images = document.querySelector('glass-image')!.shadowRoot!.querySelectorAll('img');
      const image = images[0]!;
      return { count: images.length, sizes: image.getAttribute('sizes'), crossorigin: image.getAttribute('crossorigin'), referrerpolicy: image.getAttribute('referrerpolicy') };
    }),
  ).toEqual({ count: 1, sizes: '40px', crossorigin: 'anonymous', referrerpolicy: 'no-referrer' });
});

test('a crossorigin change whose reload fails ends in the error state with an error event', async () => {
  await createLogged({ alt: 'A', src: 'http://img.test/once.png', motion: 'none' });
  await untilState('loaded');
  await frames(3);
  expect(await log()).toEqual(['load']);
  await page.evaluate(async () => {
    const element = document.querySelector('glass-image') as ImageEl;
    element.setAttribute('crossorigin', 'anonymous');
    await element.updateComplete;
  });
  await untilState('error');
  await frames(5);
  expect(await log()).toEqual(['load', 'error']);
  expect(await states()).toEqual(['error']);
});

test('I8: the host gets load once and error once, and neither bubbles', async () => {
  await createLogged({ alt: 'A', src: URL_A });
  await untilState('loaded');
  await frames(5);
  expect(await log()).toEqual(['load']);
  await page.evaluate(async () => {
    const element = document.querySelector('glass-image') as ImageEl;
    element.src = 'http://img.test/fail.png';
    await element.updateComplete;
  });
  await untilState('error');
  await frames(5);
  expect(await log()).toEqual(['load', 'error']);
  const bubbles = await page.evaluate(async () => {
    const element = document.querySelector('glass-image') as ImageEl;
    const seen: boolean[] = [];
    document.body.addEventListener('load', () => seen.push(true));
    document.body.addEventListener('error', () => seen.push(true));
    element.src = 'http://img.test/c.png';
    await element.updateComplete;
    await new Promise((resolve) => element.addEventListener('load', resolve, { once: true }));
    return seen;
  });
  expect(bubbles).toEqual([]);
});

test('I9: a missing alt warns once, alt="" does not', async () => {
  await mount('<glass-image src="http://img.test/a.png"></glass-image>');
  expect(glassWarnings().filter((text) => text.includes('<glass-image> has no alt'))).toHaveLength(1);
  warnings.length = 0;
  await mount('<glass-image src="http://img.test/b.png" alt=""></glass-image>');
  expect(glassWarnings()).toEqual([]);
  await mount('<glass-image src="http://img.test/b.png" alt="A"></glass-image>');
  expect(glassWarnings()).toEqual([]);
});

test('alt, size and the other attributes reach the inner image, and a change reaches it too', async () => {
  await mount(
    '<glass-image src="http://img.test/a.png" alt="A" width="40" height="20" loading="lazy" fetchpriority="low" crossorigin="anonymous" referrerpolicy="no-referrer" sizes="40px" srcset="http://img.test/a.png 1x"></glass-image>',
  );
  const attributes = () =>
    page.evaluate(() => {
      const image = document.querySelector('glass-image')!.shadowRoot!.querySelector('img')!;
      return Object.fromEntries(['alt', 'width', 'height', 'loading', 'decoding', 'fetchpriority', 'crossorigin', 'referrerpolicy', 'sizes'].map((name) => [name, image.getAttribute(name)]));
    });
  expect(await attributes()).toEqual({
    alt: 'A',
    width: '40',
    height: '20',
    loading: 'lazy',
    decoding: 'async',
    fetchpriority: 'low',
    crossorigin: 'anonymous',
    referrerpolicy: 'no-referrer',
    sizes: '40px',
  });
  await page.evaluate(async () => {
    const element = document.querySelector('glass-image') as ImageEl;
    element.setAttribute('alt', 'Changed');
    await element.updateComplete;
  });
  expect((await attributes()).alt).toBe('Changed');
  // width and height give the box its aspect ratio.
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('glass-image')!).aspectRatio)).toBe('40 / 20');
});

test('fit and position reach the picture', async () => {
  await mount('<glass-image src="http://img.test/a.png" alt="A" fit="cover" position="top left" style="inline-size: 40px; block-size: 20px"></glass-image>');
  const look = () =>
    page.evaluate(() => {
      const style = getComputedStyle(document.querySelector('glass-image')!.shadowRoot!.querySelector('img')!);
      return { fit: style.objectFit, position: style.objectPosition };
    });
  expect(await look()).toEqual({ fit: 'cover', position: '0% 0%' });
  await mount('<glass-image src="http://img.test/a.png" alt="A"></glass-image>');
  expect(await look()).toEqual({ fit: 'fill', position: '50% 50%' });
});

test('I10: radius names follow the platform, a number is px, capsule is round', async () => {
  const cases = [
    ['ios', 'control', '1000px'],
    ['ios', 'field', '26px'],
    ['ios', 'menu', '34px'],
    ['ios', 'small', '12px'],
    ['ios', 'medium', '26px'],
    ['ios', 'large', '38px'],
    ['macos', 'control', '6px'],
    ['macos', 'field', '6px'],
    ['macos', 'menu', '12px'],
    ['macos', 'small', '6px'],
    ['macos', 'medium', '12px'],
    ['macos', 'large', '20px'],
    ['ios', 'capsule', '1000px'],
    ['ios', '24', '24px'],
  ] as const;
  await mount(cases.map(([platform, radius]) => `<glass-image alt="" platform="${platform}" radius="${radius}"></glass-image>`).join('') + '<glass-image alt=""></glass-image>');
  const radii = await page.evaluate(() => [...document.querySelectorAll('glass-image')].map((element) => getComputedStyle(element).borderTopLeftRadius));
  expect(radii).toEqual([...cases.map(([, , px]) => px), '0px']);
  expect(glassWarnings()).toEqual([]);
});

test('I10: an invalid radius warns and uses 0', async () => {
  await mount('<glass-image alt="" radius="huge"></glass-image>');
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('glass-image')!).borderTopLeftRadius)).toBe('0px');
  expect(glassWarnings().filter((text) => text.includes('Invalid radius "huge"'))).toHaveLength(1);
});

test('I10: a radius change moves the corners, also on a platform change', async () => {
  await mount('<glass-image alt="" platform="ios" radius="field"></glass-image>');
  const radius = () => page.evaluate(() => getComputedStyle(document.querySelector('glass-image')!).borderTopLeftRadius);
  expect(await radius()).toBe('26px');
  await page.evaluate(async () => {
    const element = document.querySelector('glass-image') as ImageEl;
    element.setAttribute('platform', 'macos');
    await element.updateComplete;
  });
  expect(await radius()).toBe('6px');
});

test('I11: forced colours: the placeholder is Canvas with a CanvasText border', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  hold('/a.png');
  await mount('<glass-image src="http://img.test/a.png" alt="A"></glass-image><span id="probe" style="color: CanvasText; background: Canvas">x</span>');
  await untilState('loading');
  const result = await page.evaluate(() => {
    const fallback = getComputedStyle(document.querySelector('glass-image')!.shadowRoot!.querySelector('[part="fallback"]')!);
    const probe = getComputedStyle(document.querySelector('#probe')!);
    return {
      background: fallback.backgroundColor === probe.backgroundColor,
      border: fallback.borderTopColor === probe.color,
      width: fallback.borderTopWidth,
      display: fallback.display,
    };
  });
  expect(result).toEqual({ background: true, border: true, width: '1px', display: 'block' });
});

const FAIL = 'http://img.test/fail.png';

/** What the error look shows: the resolved states, which of the two looks are visible, and the copy of the alt. */
const errorLook = () =>
  page.evaluate(() => {
    const element = document.querySelector('glass-image')!;
    const root = element.shadowRoot!;
    const visible = (selector: string) => getComputedStyle(root.querySelector(selector)!).display !== 'none';
    return {
      states: ['loading', 'loaded', 'error', 'fallback-text', 'fallback-icon'].filter((name) => element.matches(`:state(${name})`)),
      text: visible('.fallback-text'),
      icon: visible('.fallback-icon'),
      copy: root.querySelector('.fallback-copy')!.textContent,
      hidden: root.querySelector('.fallback')!.getAttribute('aria-hidden'),
    };
  });

test('E1: a failed image with alt shows the alt text: states error and fallback-text, copy hidden from screen readers', async () => {
  await mount(`<glass-image src="${FAIL}" alt="A lighthouse at dusk" style="inline-size: 160px; block-size: 100px"></glass-image>`);
  await untilState('error');
  expect(await errorLook()).toEqual({ states: ['error', 'fallback-text'], text: true, icon: false, copy: 'A lighthouse at dusk', hidden: 'true' });
  const style = await page.evaluate(() => {
    const root = document.querySelector('glass-image')!.shadowRoot!;
    // The tokens are defined for the shadow tree, so the probe goes into it.
    const probe = document.createElement('span');
    probe.style.color = 'var(--glass-color-label)';
    root.querySelector('.fallback')!.append(probe);
    const copy = getComputedStyle(root.querySelector('.fallback-copy')!);
    return { color: copy.color === getComputedStyle(probe).color, textAlign: getComputedStyle(root.querySelector('.fallback-text')!).textAlign, align: getComputedStyle(root.querySelector('.fallback-text')!).alignItems };
  });
  expect(style).toEqual({ color: true, textAlign: 'center', align: 'center' });
});

test('E2: fallback="icon" shows our own inline SVG icon even with alt text', async () => {
  await mount(`<glass-image src="${FAIL}" alt="A lighthouse" fallback="icon" style="inline-size: 160px; block-size: 100px"></glass-image>`);
  await untilState('error');
  expect(await errorLook()).toMatchObject({ states: ['error', 'fallback-icon'], text: false, icon: true, hidden: 'true' });
  const icon = await page.evaluate(() => {
    const svg = document.querySelector('glass-image')!.shadowRoot!.querySelector<SVGElement>('.fallback-icon svg')!;
    const rect = svg.getBoundingClientRect();
    return { visible: rect.width > 0 && rect.height > 0, stroke: svg.getAttribute('stroke'), image: document.querySelector('glass-image')!.shadowRoot!.querySelectorAll('.fallback img').length };
  });
  expect(icon).toEqual({ visible: true, stroke: 'currentColor', image: 0 });
});

test('E3: alt="" and a missing alt give the icon, and alt="" announces nothing', async () => {
  await mount(`<glass-image src="${FAIL}" alt="" style="inline-size: 80px; block-size: 80px"></glass-image>`);
  await untilState('error');
  expect(await errorLook()).toMatchObject({ states: ['error', 'fallback-icon'], text: false, icon: true });
  expect(await page.locator('glass-image').ariaSnapshot()).not.toContain('img');
  await mount(`<glass-image src="${FAIL}" style="inline-size: 80px; block-size: 80px"></glass-image>`);
  await untilState('error');
  expect(await errorLook()).toMatchObject({ states: ['error', 'fallback-icon'], text: false, icon: true });
});

test('E4: the alt is read once: only the inner img carries it, the visible copy is aria-hidden', async () => {
  await mount(`<glass-image src="${FAIL}" alt="A lighthouse at dusk" style="inline-size: 160px; block-size: 100px"></glass-image>`);
  await untilState('error');
  const tree = await page.locator('glass-image').ariaSnapshot();
  expect(tree.split('A lighthouse at dusk').length - 1).toBe(1);
  expect(await page.evaluate(() => document.querySelector('glass-image')!.shadowRoot!.querySelector('.fallback-copy')!.closest('[aria-hidden="true"]') !== null)).toBe(true);
});

test('E5: a 40 x 40 box with a 300 character alt: nothing is outside the box, and no word spills sideways', async () => {
  const alt = `${'Supercalifragilistic '.repeat(14)}${'x'.repeat(20)}`.slice(0, 300);
  expect(alt.length).toBe(300);
  await mount(`<glass-image src="${FAIL}" alt="${alt}" style="display: block; inline-size: 40px; block-size: 40px"></glass-image>`);
  await untilState('error');
  await frames();
  const result = await page.evaluate(() => {
    const element = document.querySelector('glass-image')!;
    const box = element.getBoundingClientRect();
    const copy = element.shadowRoot!.querySelector('.fallback-copy')!;
    const range = document.createRange();
    range.selectNodeContents(copy);
    // Every line box the text makes that is painted (the clamp hides the rest from layout of lines, not from the range).
    const copyRect = copy.getBoundingClientRect();
    const inside = (rect: DOMRect) => rect.left >= box.left - 0.5 && rect.right <= box.right + 0.5 && rect.top >= box.top - 0.5 && rect.bottom <= box.bottom + 0.5;
    return {
      box: [box.width, box.height],
      copyInside: inside(copyRect),
      hostOverflow: [element.scrollWidth - element.clientWidth, element.scrollHeight - element.clientHeight],
      lines: getComputedStyle(copy).getPropertyValue('--_glass-image-lines'),
      lineClamp: getComputedStyle(copy).webkitLineClamp || getComputedStyle(copy).getPropertyValue('line-clamp'),
      clipped: getComputedStyle(element.shadowRoot!.querySelector('.fallback')!).overflow,
    };
  });
  expect(result.box).toEqual([40, 40]);
  expect(result.copyInside).toBe(true);
  expect(result.hostOverflow).toEqual([0, 0]);
  expect(result.clipped).toBe('hidden');
  expect(Number(result.lines)).toBeGreaterThanOrEqual(1);
  expect(Number(result.lines)).toBeLessThanOrEqual(3);
});

test('E5: a taller box allows more lines: the clamp follows the box height', async () => {
  const alt = 'word '.repeat(80);
  await mount(`<glass-image src="${FAIL}" alt="${alt}" style="display: block; inline-size: 120px; block-size: 40px"></glass-image>`);
  await untilState('error');
  await frames();
  const lines = () => page.evaluate(() => Number(getComputedStyle(document.querySelector('glass-image')!.shadowRoot!.querySelector('.fallback-copy')!).getPropertyValue('--_glass-image-lines')));
  const small = await lines();
  await page.evaluate(() => ((document.querySelector('glass-image') as HTMLElement).style.blockSize = '160px'));
  await frames(5);
  expect(await lines()).toBeGreaterThan(small);
});

test('E6: properties set before the element is defined and connected, and several in one task, give the right look', async () => {
  await page.evaluate((url) => {
    const element = document.createElement('glass-image') as ImageEl & { fallback: string };
    document.body.append(element);
    // Upgraded from a plain element: the properties are own properties on it before `define()`.
    element.fallback = 'icon';
    element.alt = 'Before define';
    element.src = url;
    element.style.cssText = 'inline-size: 100px; block-size: 60px';
    window.glassImage.defineAll();
  }, FAIL);
  await page.evaluate(() => (document.querySelector('glass-image') as ImageEl).updateComplete);
  await untilState('error');
  expect(await errorLook()).toMatchObject({ states: ['error', 'fallback-icon'], icon: true, text: false, copy: 'Before define' });
});

test('E7: fallback, alt and src changes update the look live, and a new src leaves the error look', async () => {
  await mount(`<glass-image src="${FAIL}" alt="First" style="inline-size: 100px; block-size: 60px"></glass-image>`);
  await untilState('error');
  const set = (patch: Record<string, string>) =>
    page.evaluate(async (values) => {
      const element = document.querySelector('glass-image') as ImageEl;
      Object.assign(element, values);
      await element.updateComplete;
    }, patch);
  expect((await errorLook()).states).toEqual(['error', 'fallback-text']);
  await set({ fallback: 'icon' });
  expect((await errorLook()).states).toEqual(['error', 'fallback-icon']);
  await set({ fallback: 'text', alt: '' });
  expect((await errorLook()).states).toEqual(['error', 'fallback-icon']);
  await set({ alt: 'Second' });
  expect(await errorLook()).toMatchObject({ states: ['error', 'fallback-text'], copy: 'Second' });
  await set({ src: URL_A });
  await untilState('loaded');
  expect(await errorLook()).toMatchObject({ states: ['loaded'], text: false, icon: false });
});

test('E8: an invalid fallback value warns and uses text', async () => {
  await mount(`<glass-image src="${FAIL}" alt="A" fallback="banner" style="inline-size: 100px; block-size: 60px"></glass-image>`);
  await untilState('error');
  expect((await errorLook()).states).toEqual(['error', 'fallback-text']);
  expect(glassWarnings().some((text) => text.includes('Invalid fallback "banner"'))).toBe(true);
});

test('E9: forced colours: the error icon and the alt text are CanvasText on a Canvas box', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount(
    `<glass-image id="t" src="${FAIL}" alt="Text look" style="inline-size: 100px; block-size: 60px"></glass-image><glass-image id="i" src="${FAIL}" alt="Icon" fallback="icon" style="inline-size: 100px; block-size: 60px"></glass-image><span id="probe" style="color: CanvasText; background: Canvas">x</span>`,
  );
  await until(() => page.evaluate(() => [...document.querySelectorAll('glass-image')].every((element) => element.matches(':state(error)'))), 'both to fail');
  const result = await page.evaluate(() => {
    const probe = getComputedStyle(document.querySelector('#probe')!);
    const color = (id: string, selector: string) => getComputedStyle(document.querySelector(id)!.shadowRoot!.querySelector(selector)!).color === probe.color;
    const box = getComputedStyle(document.querySelector('#t')!.shadowRoot!.querySelector('.fallback')!);
    return { text: color('#t', '.fallback-copy'), icon: color('#i', '.fallback-icon svg'), background: box.backgroundColor === probe.backgroundColor, border: box.borderTopWidth };
  });
  expect(result).toEqual({ text: true, icon: true, background: true, border: '1px' });
});

test('the parts: base, image and fallback', async () => {
  await mount('<glass-image alt="A" src="http://img.test/a.png"></glass-image>');
  const parts = await page.evaluate(() => {
    const root = document.querySelector('glass-image')!.shadowRoot!;
    return ['base', 'image', 'fallback'].map((name) => root.querySelectorAll(`[part="${name}"]`).length);
  });
  expect(parts).toEqual([1, 1, 1]);
});

test('I12: axe is clean with a loaded image and a failed image', async () => {
  await mount(
    '<main><h1>Test page</h1><glass-image src="http://img.test/a.png" alt="A lighthouse" width="40" height="20"></glass-image><glass-image src="http://img.test/fail.png" alt="A broken picture"></glass-image><glass-image src="http://img.test/b.png" alt=""></glass-image></main>',
  );
  await until(() => page.evaluate(() => [...document.querySelectorAll('glass-image')].every((element) => element.matches(':state(loaded), :state(error)'))), 'every image to settle');
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'image test';
  });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
