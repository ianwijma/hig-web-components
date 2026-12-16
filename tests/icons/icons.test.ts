// Runs the icon components in real Chromium. Needs the Playwright browser (see test:browser).
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import { ICON_SCALES, TEXT_STYLES } from '../../packages/core/src/tokens/metrics';

let browser: Browser;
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
      lib: { entry: fileURLToPath(new URL('./fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
});

beforeEach(async () => {
  page = await browser.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await page.close();
});

/** Defines the elements, renders the markup, assigns the icons and waits for every update. */
async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassIcons.defineAll();
    document.body.innerHTML = m;
    window.glassIcons.assignIcons();
    await Promise.all(
      [...document.querySelectorAll('*')].map((e) => (e as HTMLElement & { updateComplete?: Promise<unknown> }).updateComplete),
    );
  }, markup);
}

/** Size of the host box, number of paths and the computed stroke width of the svg of one icon. */
function measure(selector: string) {
  return page.evaluate((s) => {
    const host = document.querySelector(s)!;
    const box = host.getBoundingClientRect();
    const svg = host.shadowRoot!.querySelector('svg');
    return {
      width: box.width,
      height: box.height,
      paths: host.shadowRoot!.querySelectorAll('path').length,
      stroke: svg ? parseFloat(getComputedStyle(svg).strokeWidth) : undefined,
      stroked: svg ? getComputedStyle(svg).stroke !== 'none' : undefined,
    };
  }, selector);
}

/** The computed transform of the icon box. */
function transform(selector: string) {
  return page.evaluate((s) => getComputedStyle(document.querySelector(s)!.shadowRoot!.querySelector('.base')!).transform, selector);
}

const MIRRORED = 'matrix(-1, 0, 0, 1, 0, 0)';

test('the icon box is the font size times the scale at every text style, on both platforms', async () => {
  const cases = (['ios', 'macos'] as const).flatMap((platform) =>
    TEXT_STYLES.flatMap((style) => ICON_SCALES.map((scale) => ({ platform, style: style.name, scale, size: style[platform].size }))),
  );
  await mount(
    cases
      .map(
        (c, i) =>
          `<glass-tabler-icon id="i${i}" data-icon="tablerHome" platform="${c.platform}" text-style="${c.style}" scale="${c.scale.name}"></glass-tabler-icon>`,
      )
      .join(''),
  );
  for (const [i, c] of cases.entries()) {
    const m = await measure(`#i${i}`);
    const expected = c.size * c.scale.value;
    // Layout snaps lengths to 1/64 px, so allow a small difference.
    expect(m.width, `${c.platform} ${c.style} ${c.scale.name}`).toBeCloseTo(expected, 1);
    expect(m.height, `${c.platform} ${c.style} ${c.scale.name}`).toBeCloseTo(expected, 1);
    expect(m.paths).toBeGreaterThan(0);
  }
});

test('importing registers nothing; define registers the two tags', async () => {
  const before = await page.evaluate(() => [customElements.get('glass-tabler-icon'), customElements.get('glass-svg-icon')]);
  expect(before).toEqual([undefined, undefined]);
  await mount('');
  const after = await page.evaluate(() => [!!customElements.get('glass-tabler-icon'), !!customElements.get('glass-svg-icon')]);
  expect(after).toEqual([true, true]);
});

test('the default text style is body at medium scale', async () => {
  await mount('<glass-tabler-icon id="a" data-icon="tablerHome" platform="ios"></glass-tabler-icon>');
  const m = await measure('#a');
  expect(m.width).toBeCloseTo(17, 2);
});

test('stroke is 1.5 for a regular style and 2 for headline (iOS weight 590)', async () => {
  await mount(`
    <glass-tabler-icon id="body" data-icon="tablerHome" platform="ios" text-style="body"></glass-tabler-icon>
    <glass-tabler-icon id="headline" data-icon="tablerHome" platform="ios" text-style="headline"></glass-tabler-icon>
    <glass-tabler-icon id="macos-headline" data-icon="tablerHome" platform="macos" text-style="headline"></glass-tabler-icon>
    <glass-tabler-icon id="macos-body" data-icon="tablerHome" platform="macos" text-style="body"></glass-tabler-icon>
    <glass-tabler-icon id="filled" data-icon="tablerHomeFilled" platform="ios"></glass-tabler-icon>`);
  expect((await measure('#body')).stroke).toBe(1.5);
  expect((await measure('#headline')).stroke).toBe(2);
  expect((await measure('#macos-headline')).stroke).toBe(2);
  expect((await measure('#macos-body')).stroke).toBe(1.5);
  // A filled icon has no stroke.
  expect((await measure('#filled')).stroked).toBe(false);
  expect((await measure('#body')).stroked).toBe(true);
});

test('a Tabler icon and an own SVG icon sit side by side at the same text style', async () => {
  await mount(`
    <p style="font-size: 20px">
      <glass-tabler-icon id="t" data-icon="tablerStar" platform="ios" text-style="title-3"></glass-tabler-icon>
      <glass-svg-icon id="s" platform="ios" text-style="title-3"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="currentColor"></circle></svg></glass-svg-icon>
    </p>`);
  const tabler = await measure('#t');
  const own = await measure('#s');
  expect(tabler.paths).toBeGreaterThan(0);
  expect(tabler.width).toBeCloseTo(20, 2);
  expect(own.width).toBeCloseTo(tabler.width, 2);
  expect(own.height).toBeCloseTo(tabler.height, 2);
  const slotted = await page.evaluate(() => {
    const svg = document.querySelector('#s svg')!;
    const box = svg.getBoundingClientRect();
    return { width: box.width, height: box.height, assigned: (document.querySelector('#s')!.shadowRoot!.querySelector('slot') as HTMLSlotElement).assignedElements().length };
  });
  expect(slotted.assigned).toBe(1);
  expect(slotted.width).toBeCloseTo(20, 2);
  expect(slotted.height).toBeCloseTo(20, 2);
});

test('RTL: arrow-left mirrors, home does not; flip-rtl overrides; LTR never mirrors', async () => {
  await mount(`
    <div dir="rtl">
      <glass-tabler-icon id="arrow" data-icon="tablerArrowLeft"></glass-tabler-icon>
      <glass-tabler-icon id="home" data-icon="tablerHome"></glass-tabler-icon>
      <glass-tabler-icon id="arrow-off" data-icon="tablerArrowLeft" flip-rtl="false"></glass-tabler-icon>
      <glass-tabler-icon id="home-on" data-icon="tablerHome" flip-rtl></glass-tabler-icon>
      <glass-svg-icon id="svg" ><svg viewBox="0 0 24 24"></svg></glass-svg-icon>
      <glass-svg-icon id="svg-on" flip-rtl="true"><svg viewBox="0 0 24 24"></svg></glass-svg-icon>
    </div>
    <div dir="ltr">
      <glass-tabler-icon id="ltr-arrow" data-icon="tablerArrowLeft"></glass-tabler-icon>
      <glass-tabler-icon id="ltr-home-on" data-icon="tablerHome" flip-rtl></glass-tabler-icon>
    </div>`);
  expect(await transform('#arrow')).toBe(MIRRORED);
  expect(await transform('#home')).toBe('none');
  expect(await transform('#arrow-off')).toBe('none');
  expect(await transform('#home-on')).toBe(MIRRORED);
  expect(await transform('#svg')).toBe('none');
  expect(await transform('#svg-on')).toBe(MIRRORED);
  expect(await transform('#ltr-arrow')).toBe('none');
  expect(await transform('#ltr-home-on')).toBe('none');
});

test('RTL: the mirror follows a live change of flip-rtl and of the icon', async () => {
  await mount('<div dir="rtl"><glass-tabler-icon id="a" data-icon="tablerHome"></glass-tabler-icon></div>');
  expect(await transform('#a')).toBe('none');
  await page.evaluate(async () => {
    const el = document.querySelector('#a') as HTMLElement & { updateComplete: Promise<unknown> };
    el.setAttribute('flip-rtl', '');
    await el.updateComplete;
  });
  expect(await transform('#a')).toBe(MIRRORED);
  await page.evaluate(async () => {
    const el = document.querySelector('#a') as HTMLElement & { updateComplete: Promise<unknown> };
    el.removeAttribute('flip-rtl');
    await el.updateComplete;
  });
  expect(await transform('#a')).toBe('none');
  // Changing the icon itself changes the default: arrow-left mirrors, home does not.
  await page.evaluate(async () => {
    const el = document.querySelector('#a') as HTMLElement & { updateComplete: Promise<unknown> };
    window.glassIcons.setIcon('#a', 'tablerArrowLeft');
    await el.updateComplete;
  });
  expect(await transform('#a')).toBe(MIRRORED);
  await page.evaluate(async () => {
    const el = document.querySelector('#a') as HTMLElement & { updateComplete: Promise<unknown> };
    window.glassIcons.setIcon('#a', 'tablerHome');
    await el.updateComplete;
  });
  expect(await transform('#a')).toBe('none');
});

test('RTL: the dir setting from configure() wins over the page direction', async () => {
  await mount(`
    <div dir="ltr"><glass-tabler-icon id="ltr-page" data-icon="tablerArrowLeft"></glass-tabler-icon></div>
    <div dir="rtl"><glass-tabler-icon id="rtl-page" data-icon="tablerArrowLeft"></glass-tabler-icon></div>`);
  expect(await transform('#ltr-page')).toBe('none');
  expect(await transform('#rtl-page')).toBe(MIRRORED);
  const update = () =>
    page.evaluate(async () => {
      await Promise.all(
        [...document.querySelectorAll('glass-tabler-icon')].map((e) => (e as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete),
      );
    });
  await page.evaluate(() => window.glassIcons.configure({ dir: 'rtl' }));
  await update();
  expect(await transform('#ltr-page')).toBe(MIRRORED);
  expect(await transform('#rtl-page')).toBe(MIRRORED);
  await page.evaluate(() => window.glassIcons.configure({ dir: 'ltr' }));
  await update();
  expect(await transform('#ltr-page')).toBe('none');
  expect(await transform('#rtl-page')).toBe('none');
  await page.evaluate(() => window.glassIcons.resetConfig());
  await update();
  expect(await transform('#rtl-page')).toBe(MIRRORED);
});

test('RTL: a later change of the page direction flips the icon when no dir setting is set', async () => {
  await mount('<div id="page" dir="ltr"><glass-tabler-icon id="a" data-icon="tablerArrowLeft"></glass-tabler-icon></div>');
  expect(await transform('#a')).toBe('none');
  await page.evaluate(() => document.querySelector('#page')!.setAttribute('dir', 'rtl'));
  expect(await transform('#a')).toBe(MIRRORED);
  await page.evaluate(() => document.querySelector('#page')!.setAttribute('dir', 'ltr'));
  expect(await transform('#a')).toBe('none');
});

test('RTL: with an explicit dir setting a later change of the page direction is ignored', async () => {
  await mount(`
    <div id="page" dir="ltr">
      <glass-tabler-icon id="ltr-set" dir="ltr" data-icon="tablerArrowLeft"></glass-tabler-icon>
      <glass-tabler-icon id="rtl-set" dir="rtl" data-icon="tablerArrowLeft"></glass-tabler-icon>
    </div>`);
  expect(await transform('#ltr-set')).toBe('none');
  expect(await transform('#rtl-set')).toBe(MIRRORED);
  await page.evaluate(() => document.querySelector('#page')!.setAttribute('dir', 'rtl'));
  expect(await transform('#ltr-set')).toBe('none');
  expect(await transform('#rtl-set')).toBe(MIRRORED);
});

test('RTL: a dir setting from configure() set while the page is ltr still wins after the page turns rtl', async () => {
  await mount('<div id="page" dir="ltr"><glass-tabler-icon id="a" data-icon="tablerArrowLeft"></glass-tabler-icon></div>');
  await page.evaluate(async () => {
    window.glassIcons.configure({ dir: 'ltr' });
    await (document.querySelector('#a') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
  });
  expect(await transform('#a')).toBe('none');
  await page.evaluate(() => document.querySelector('#page')!.setAttribute('dir', 'rtl'));
  expect(await transform('#a')).toBe('none');
});

/** Waits until every icon has finished its update. */
const settle = () =>
  page.evaluate(async () => {
    // Media query change events arrive a frame or two after the change.
    await new Promise((resolve) => setTimeout(resolve, 100));
    await Promise.all(
      [...document.querySelectorAll('glass-tabler-icon')].map((e) => (e as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete),
    );
  });

test('Increase Contrast: the contrast setting gives the bold stroke and turning it off restores the text style stroke', async () => {
  await mount(`
    <glass-tabler-icon id="body" data-icon="tablerHome"></glass-tabler-icon>
    <glass-tabler-icon id="title" data-icon="tablerHome" text-style="title-1"></glass-tabler-icon>`);
  expect((await measure('#body')).stroke).toBe(1.5);
  await page.evaluate(() => window.glassIcons.configure({ contrast: 'more' }));
  await settle();
  expect((await measure('#body')).stroke).toBe(2);
  expect((await measure('#title')).stroke).toBe(2);
  await page.evaluate(() => window.glassIcons.configure({ contrast: 'auto' }));
  await settle();
  expect((await measure('#body')).stroke).toBe(1.5);
  expect((await measure('#title')).stroke).toBe(1.5);
});

test('Increase Contrast: the browser media query gives the bold stroke live', async () => {
  await mount('<glass-tabler-icon id="a" data-icon="tablerHome"></glass-tabler-icon>');
  expect((await measure('#a')).stroke).toBe(1.5);
  await page.emulateMedia({ contrast: 'more' });
  await settle();
  expect((await measure('#a')).stroke).toBe(2);
  await page.emulateMedia({ contrast: 'no-preference' });
  await settle();
  expect((await measure('#a')).stroke).toBe(1.5);
});

test('Increase Contrast: a stroke width set on the icon from outside still wins', async () => {
  await mount(`
    <style>#set { --glass-icon-stroke-width: 1; }</style>
    <glass-tabler-icon id="set" data-icon="tablerHome"></glass-tabler-icon>`);
  expect((await measure('#set')).stroke).toBe(1);
  await page.evaluate(() => window.glassIcons.configure({ contrast: 'more' }));
  await settle();
  expect((await measure('#set')).stroke).toBe(1);
});

/** Role and name of an element in the browser's accessibility tree. */
async function accessibility(selector: string) {
  const cdp = await page.context().newCDPSession(page);
  const { root } = await cdp.send('DOM.getDocument');
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
  const { nodes } = await cdp.send('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false });
  const node = nodes[0]!;
  return { role: node.role?.value, name: node.name?.value, ignored: node.ignored };
}

test('label: role img with the name when labelled; decorative otherwise', async () => {
  await mount(`
    <glass-tabler-icon id="named" data-icon="tablerHome" label="Home"></glass-tabler-icon>
    <glass-tabler-icon id="plain" data-icon="tablerHome"></glass-tabler-icon>
    <glass-svg-icon id="svg-named" label="Logo"><svg viewBox="0 0 24 24"></svg></glass-svg-icon>`);
  // Chromium names the img role "image" in its accessibility tree.
  expect(await accessibility('#named')).toMatchObject({ role: 'image', name: 'Home' });
  expect(await accessibility('#svg-named')).toMatchObject({ role: 'image', name: 'Logo' });
  expect((await accessibility('#plain')).role).not.toBe('image');
  expect(
    await page.evaluate(() => document.querySelector('#plain')!.shadowRoot!.querySelector('.base')!.getAttribute('aria-hidden')),
  ).toBe('true');
  expect(
    await page.evaluate(() => document.querySelector('#named')!.shadowRoot!.querySelector('.base')!.getAttribute('aria-hidden')),
  ).toBe('true');
  // The labelled host is the only image in the tree: its inner svg is hidden, so no unnamed `image` child.
  const cdp = await page.context().newCDPSession(page);
  const { root } = await cdp.send('DOM.getDocument');
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#named' });
  const { nodes } = await cdp.send('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: true });
  const images = nodes.filter((node) => node.role?.value === 'image' && !node.ignored);
  expect(images.map((node) => node.name?.value)).toContain('Home');
  expect(images.filter((node) => !node.name?.value)).toEqual([]);
  // Removing the label makes the icon decorative again.
  await page.evaluate(async () => {
    const el = document.querySelector('#named') as HTMLElement & { updateComplete: Promise<unknown> };
    el.removeAttribute('label');
    await el.updateComplete;
  });
  expect((await accessibility('#named')).role).not.toBe('image');
});

test('a slotted svg in a decorative glass-svg-icon is hidden from assistive technology', async () => {
  await mount(`
    <glass-svg-icon id="deco"><svg id="deco-svg" viewBox="0 0 24 24" role="img" aria-label="Own shape"><circle cx="12" cy="12" r="10"></circle></svg></glass-svg-icon>
    <glass-svg-icon id="named" label="Logo"><svg id="named-svg" viewBox="0 0 24 24" role="img" aria-label="Own shape"><circle cx="12" cy="12" r="10"></circle></svg></glass-svg-icon>`);
  // The slot sits inside the aria-hidden box, so the svg is out of the accessibility tree even with its own role and name.
  expect(
    await page.evaluate(() => document.querySelector('#deco')!.shadowRoot!.querySelector('.base')!.contains(document.querySelector('#deco')!.shadowRoot!.querySelector('slot'))),
  ).toBe(true);
  expect((await accessibility('#deco-svg')).ignored).toBe(true);
  // With a label the icon is an image and its svg is not hidden by the icon.
  expect((await accessibility('#named')).role).toBe('image');
});

test('many icons share one observer and one set of preference listeners, released with the last icon', async () => {
  const result = await page.evaluate(async () => {
    const preference = /transparency|contrast|forced-colors/;
    const counts = { observers: 0, disconnects: 0, listeners: 0, queries: 0 };
    const observe = MutationObserver.prototype.observe;
    MutationObserver.prototype.observe = function (this: MutationObserver, ...args: Parameters<MutationObserver['observe']>) {
      if (args[0] === document.documentElement) counts.observers++;
      return observe.apply(this, args);
    };
    const disconnect = MutationObserver.prototype.disconnect;
    MutationObserver.prototype.disconnect = function (this: MutationObserver) {
      counts.disconnects++;
      return disconnect.call(this);
    };
    const add = MediaQueryList.prototype.addEventListener as (this: MediaQueryList, ...args: unknown[]) => void;
    const remove = MediaQueryList.prototype.removeEventListener as (this: MediaQueryList, ...args: unknown[]) => void;
    MediaQueryList.prototype.addEventListener = function (this: MediaQueryList, ...args: unknown[]) {
      if (preference.test(this.media)) counts.listeners++;
      return add.apply(this, args);
    } as MediaQueryList['addEventListener'];
    MediaQueryList.prototype.removeEventListener = function (this: MediaQueryList, ...args: unknown[]) {
      if (preference.test(this.media)) counts.listeners--;
      return remove.apply(this, args);
    } as MediaQueryList['removeEventListener'];
    const match = window.matchMedia.bind(window);
    window.matchMedia = (query: string) => {
      if (preference.test(query)) counts.queries++;
      return match(query);
    };
    window.glassIcons.defineAll();
    document.body.innerHTML = Array.from({ length: 12 }, () => '<glass-tabler-icon data-icon="tablerHome"></glass-tabler-icon>').join('');
    window.glassIcons.assignIcons();
    const icons = [...document.querySelectorAll<HTMLElement & { updateComplete: Promise<unknown> }>('glass-tabler-icon')];
    await Promise.all(icons.map((icon) => icon.updateComplete));
    const connected = { ...counts };
    // Updating every icon again reads the preferences without a single `matchMedia` call.
    counts.queries = 0;
    for (const icon of icons) icon.setAttribute('label', 'x');
    await Promise.all(icons.map((icon) => icon.updateComplete));
    const updated = counts.queries;
    document.body.innerHTML = '';
    return { connected, updated, after: { ...counts } };
  });
  expect(result.connected.observers).toBe(1);
  // Transparency, contrast and forced colours: one listener each, whatever the number of icons.
  expect(result.connected.listeners).toBe(3);
  expect(result.updated).toBe(0);
  expect(result.after.listeners).toBe(0);
  expect(result.after.disconnects).toBeGreaterThanOrEqual(1);
});

test('parser-created icons with every setting attribute upgrade without an error', async () => {
  const thrown = await page.evaluate(async () => {
    const attributes = ['renderer', 'glass-level', 'platform', 'control-size', 'color-scheme', 'accent', 'scrolling', 'sheet-by', 'motion', 'motion-enter', 'motion-exit', 'motion-press', 'motion-state', 'motion-drag', 'motion-scroll', 'motion-morph', 'motion-loop', 'lang', 'dir']
      .map((name) => `${name}="auto"`)
      .join(' ');
    document.body.innerHTML = `<glass-tabler-icon id="a" ${attributes}></glass-tabler-icon><glass-svg-icon id="b" ${attributes}><svg viewBox="0 0 24 24"></svg></glass-svg-icon>`;
    const errors: string[] = [];
    window.addEventListener('error', (event) => errors.push(event.message));
    try {
      window.glassIcons.defineAll();
    } catch (error) {
      errors.push(String(error));
    }
    await Promise.all([...document.querySelectorAll<HTMLElement & { updateComplete: Promise<unknown> }>('#a, #b')].map((el) => el.updateComplete));
    return errors;
  });
  expect(thrown).toEqual([]);
});
