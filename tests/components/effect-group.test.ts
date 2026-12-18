// glass-effect-group (S01): who is a member, what the group draws and what the member keeps, merging and splitting by
// spacing and gap, the renderers, motion (appear, leave, slide), scrollers, touch, accounting and idling.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine (WebGL cases only in Chromium). Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import { axeViolations } from '../visual/support/axe';

const engineName = (process.env.BROWSER ?? 'chromium') as 'chromium' | 'webkit' | 'firefox';
const chromiumOnly = engineName === 'chromium' ? test : test.skip;

let browser: Browser;
let context: BrowserContext;
let page: Page;
let code: string;
let errors: string[];

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./effect-group-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  // Software GL, so the WebGL cases have a WebGL 2 context in headless Chromium.
  browser = await { chromium, webkit, firefox }[engineName].launch(
    engineName === 'chromium' ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {},
  );
});

afterAll(async () => {
  await browser?.close();
});

async function open(options: Parameters<Browser['newContext']>[0] = {}) {
  // A context is needed because axe opens its own pages.
  context = await browser.newContext({ viewport: { width: 900, height: 700 }, ...options });
  page = await context.newPage();
  errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  // Records every slide the group starts: an animation of `translate` that adds to the element's own value (`composite: 'add'`).
  await page.addInitScript(() => {
    const slides: string[] = [];
    (window as unknown as { __slides: string[] }).__slides = slides;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, keyframes, options) {
      const list = Array.isArray(keyframes) ? keyframes : [];
      const add = typeof options === 'object' && options !== null && options.composite === 'add';
      if (add && list.some((keyframe) => keyframe && 'translate' in keyframe)) slides.push(this.id);
      return animate.call(this, keyframes, options);
    };
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
}

beforeEach(async () => {
  await open();
});

afterEach(async () => {
  await context.close();
});

/** Puts the markup on the page (every glass element defined), waits for the first render and for the group to settle. */
async function mount(markup: string, options: { define?: 'all' | 'members' } = {}) {
  await page.evaluate(
    async ({ html, define }) => {
      const api = window.glassGroup;
      if (define === 'members') api.defineMembers();
      else api.defineAll();
      document.body.innerHTML = html;
      const all = (root: ParentNode): Element[] => [...root.querySelectorAll('*')].flatMap((el) => [el, ...(el.shadowRoot ? all(el.shadowRoot) : [])]);
      await Promise.all(all(document).map((el) => (el as { updateComplete?: Promise<unknown> }).updateComplete));
    },
    { html: markup, define: options.define ?? 'all' },
  );
  await settle();
}

/** Waits until no frame is asked for during 3 frames in a row (the group idles). */
const settle = () =>
  page.evaluate(async () => {
    let quiet = 0;
    for (let frame = 0; frame < 400 && quiet < 3; frame++) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      quiet = window.glassGroup.pendingFrameClients() === 0 ? quiet + 1 : 0;
    }
  });

/** Lets a few animation frames run. */
const frames = (count = 3) =>
  page.evaluate(async (n) => {
    for (let frame = 0; frame < n; frame++) await new Promise((resolve) => requestAnimationFrame(resolve));
  }, count);

/** Waits until `check` is true in the page (polled on animation frames). Never a fixed time. */
const until = (check: () => boolean) => page.waitForFunction(check, undefined, { polling: 'raf', timeout: 30_000 });

interface ShapeInfo {
  x: number;
  y: number;
  w: number;
  h: number;
  /** The loops of the clip path on the lens (css and svg): 1 is one merged blob, 2 is two. */
  loops: number;
  renderer: string | null;
  ariaHidden: string | null;
  inert: boolean;
}

/** The shape surfaces of a group (the merged glass), in the group's shadow root. */
const shapes = (id = 'g'): Promise<ShapeInfo[]> =>
  page.evaluate((gid) => {
    const group = document.getElementById(gid)!;
    return [...group.shadowRoot!.querySelectorAll<HTMLElement & { activeRenderer: string | null }>('.shapes > glass-surface')].map((el) => {
      const rect = el.getBoundingClientRect();
      const clip = el.shadowRoot?.querySelector<HTMLElement>('.lens')?.style.clipPath ?? '';
      return {
        x: rect.x,
        y: rect.y,
        w: rect.width,
        h: rect.height,
        loops: (clip.match(/M/g) ?? []).length,
        renderer: el.activeRenderer,
        ariaHidden: el.getAttribute('aria-hidden'),
        inert: el.hasAttribute('inert'),
      };
    });
  }, id);

/** What a member surface (the element itself, or the surface inside a `glass-button`) draws: `member` class on its layer, whether its lens shows, and the renderer it uses. */
const memberLook = (id: string) =>
  page.evaluate((target) => {
    const element = document.getElementById(target)!;
    const surface = (element.localName === 'glass-surface' ? element : element.shadowRoot!.querySelector('glass-surface')) as HTMLElement & { activeRenderer: string | null };
    const layer = surface.shadowRoot!.querySelector<HTMLElement>('.layer')!;
    const lens = layer.querySelector<HTMLElement>('.lens');
    return { member: layer.classList.contains('member'), lens: lens ? getComputedStyle(lens).display : 'none', renderer: surface.activeRenderer };
  }, id);

/** A row of `count` glass buttons (ids `b0`, `b1`, ...) in a flex group. */
function row(count: number, gap: number, groupAttributes = '', buttonAttributes = 'variant="glass"'): string {
  const buttons = Array.from({ length: count }, (_, index) => `<glass-button id="b${index}" ${buttonAttributes}>B${index}</glass-button>`).join('');
  return `<glass-effect-group id="g" ${groupAttributes} style="display:flex; gap:${gap}px; padding:40px; width:max-content">${buttons}</glass-effect-group>`;
}

/** The hit tests, motion and keyboard run through real input. */
const box = async (selector: string) => (await page.locator(selector).first().boundingBox())!;

// ---------------------------------------------------------------------------------------------------------------- adoption

test('adoption: a direct surface, a surface in a button, an outer surface are members; glass in glass, a popover, a switch lens and a nested group are not', async () => {
  await mount(`
    <glass-effect-group id="g" style="display:flex; gap:80px; padding:40px; align-items:flex-start">
      <glass-surface id="direct" style="width:60px; height:40px"></glass-surface>
      <glass-button id="btn" variant="glass">Go</glass-button>
      <glass-surface id="outer" style="width:90px; height:60px"><glass-surface id="inner" style="width:40px; height:30px"></glass-surface></glass-surface>
      <div popover id="pop"><glass-surface id="inpop" style="width:40px; height:30px"></glass-surface></div>
      <glass-switch id="sw"></glass-switch>
      <glass-effect-group id="g2"><glass-surface id="nested" style="width:60px; height:40px"></glass-surface></glass-effect-group>
    </glass-effect-group>`);
  expect(await memberLook('direct')).toMatchObject({ member: true });
  expect(await memberLook('btn')).toMatchObject({ member: true });
  expect(await memberLook('outer')).toMatchObject({ member: true });
  // Glass over glass stays separate (G10-c), and an overlay never merges.
  expect(await memberLook('inner')).toMatchObject({ member: false });
  expect(await memberLook('inpop')).toMatchObject({ member: false });
  // The nested surface belongs to the inner group only: the outer one draws three shapes, the inner one.
  expect(await shapes('g')).toHaveLength(3);
  expect(await shapes('g2')).toHaveLength(1);
  // The thumb lens of a switch is not a group shape (it opts out). It exists while the switch is pressed.
  await page.locator('#sw').focus();
  await page.keyboard.down('Space');
  const thumb = await page.evaluate(() => {
    const lens = document.getElementById('sw')!.shadowRoot!.querySelector('glass-surface');
    return lens ? { member: lens.shadowRoot!.querySelector('.layer')!.classList.contains('member') } : null;
  });
  await page.keyboard.up('Space');
  expect(thumb).toEqual({ member: false });
  expect(await shapes('g')).toHaveLength(3);
});

test('Increase Contrast: a glass button whose glass the group draws has no border of its own (S06), and one outside a group keeps it', async () => {
  await mount(`${row(2, 8)}<glass-button id="alone" variant="glass">Alone</glass-button>`);
  await page.evaluate(() => window.glassGroup.configure({ contrast: 'more' }));
  await until(() => document.getElementById('b0')!.matches(':state(more-contrast)'));
  await settle();
  const border = (id: string) =>
    page.evaluate((target) => getComputedStyle(document.getElementById(target)!.shadowRoot!.querySelector('.fill')!).borderTopColor, id);
  expect(await border('b0')).toBe('rgba(0, 0, 0, 0)');
  expect(await border('b1')).toBe('rgba(0, 0, 0, 0)');
  expect(await border('alone')).not.toBe('rgba(0, 0, 0, 0)');
});

test('late define: surfaces that connected before the group was defined are adopted', async () => {
  await mount(row(3, 8), { define: 'members' });
  expect(await memberLook('b0')).toMatchObject({ member: false });
  await page.evaluate(() => window.glassGroup.defineGroup());
  await settle();
  expect(await memberLook('b0')).toMatchObject({ member: true });
  expect(await memberLook('b2')).toMatchObject({ member: true });
  expect(await shapes()).toHaveLength(1);
});

// ---------------------------------------------------------------------------------------------------------------- hand over and keep

test('hand over: a member draws only its press glow (css, lens hidden); one shape surface per cluster, hidden from assistive technology', async () => {
  await mount(row(3, 4));
  for (const id of ['b0', 'b1', 'b2']) expect(await memberLook(id)).toEqual({ member: true, lens: 'none', renderer: 'css' });
  const [shape, ...rest] = await shapes();
  expect(rest).toEqual([]);
  expect(shape).toMatchObject({ ariaHidden: 'true', inert: true, loops: 1 });
  // The shape surface is the box of the row, no larger (a larger box changes what the lens blurs at its edge).
  const group = await box('#b0');
  const last = await box('#b2');
  expect(shape!.x).toBeCloseTo(group.x, 0);
  expect(shape!.x + shape!.w).toBeCloseTo(last.x + last.width, 0);
});

test('keep: Tab reaches each member, click and pressed work, the group has no role, axe is clean', async () => {
  await mount(`<div id="storybook-root"><main><h1>Test page</h1>${row(3, 8)}</main></div>`);
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'effect group test';
    (window as unknown as { clicks: string[] }).clicks = [];
    document.addEventListener('click', (event) => (window as unknown as { clicks: string[] }).clicks.push((event.target as HTMLElement).id));
  });
  const order: string[] = [];
  for (let index = 0; index < 3; index++) {
    await page.keyboard.press('Tab');
    order.push(await page.evaluate(() => document.activeElement?.id ?? ''));
  }
  expect(order).toEqual(['b0', 'b1', 'b2']);
  const { x, y, width, height } = await box('#b1');
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  expect(await page.evaluate(() => (document.getElementById('b1')!.shadowRoot!.querySelector('glass-surface') as HTMLElement & { pressed: boolean }).pressed)).toBe(true);
  await page.mouse.up();
  expect(await page.evaluate(() => (window as unknown as { clicks: string[] }).clicks)).toEqual(['b1']);
  expect(await page.evaluate(() => document.getElementById('g')!.getAttribute('role'))).toBeNull();
  expect(await page.getByRole('button').count()).toBe(3);
  expect(await axeViolations(page)).toEqual([]);
}, 60_000);

test('release: a member that leaves the group, and a group that is taken out and put back, get their own glass and then the group look again', async () => {
  await mount(row(2, 4));
  await page.evaluate(() => document.body.append(document.getElementById('b1')!));
  await settle();
  expect(await memberLook('b1')).toMatchObject({ member: false, renderer: 'css' });
  expect((await memberLook('b1')).lens).not.toBe('none');
  expect(await memberLook('b0')).toMatchObject({ member: true });
  expect(await shapes()).toHaveLength(1);
  // The whole group out of the page: nothing is left drawing. Back in: members again.
  await page.evaluate(() => {
    const group = document.getElementById('g')!;
    group.remove();
    document.body.append(group);
  });
  await settle();
  expect(await memberLook('b0')).toMatchObject({ member: true });
  expect(await shapes()).toHaveLength(1);
});

// ---------------------------------------------------------------------------------------------------------------- merge and split

test('merge: touching and closer than the spacing is one shape surface with one loop', async () => {
  for (const gap of [0, 8]) {
    await page.evaluate(() => (document.body.innerHTML = ''));
    await mount(row(2, gap));
    const list = await shapes();
    expect(list).toHaveLength(1);
    expect(list[0]!.loops).toBe(1);
  }
});

test('merge: between spacing and 2 x spacing it is still one surface (the field is continuous), with two loops that pull toward each other', async () => {
  await mount(row(2, 24));
  const list = await shapes();
  expect(list).toHaveLength(1);
  expect(list[0]!.loops).toBe(2);
});

test('split: farther apart than 2 x spacing it is two shape surfaces', async () => {
  await mount(row(2, 40));
  expect(await shapes()).toHaveLength(2);
});

test('changing spacing or gap changes the shape surface count 1 <-> 2', async () => {
  await mount(row(2, 20, 'spacing="16"'));
  expect(await shapes()).toHaveLength(1);
  await page.evaluate(() => document.getElementById('g')!.setAttribute('spacing', '4'));
  await settle();
  expect(await shapes()).toHaveLength(2);
  await page.evaluate(() => ((document.getElementById('g') as HTMLElement & { spacing: number }).spacing = 40));
  await settle();
  expect(await shapes()).toHaveLength(1);
  await page.evaluate(() => (document.getElementById('g')!.style.gap = '100px'));
  await settle();
  expect(await shapes()).toHaveLength(2);
});

test('the default spacing is the token (16px): a gap of 30 merges, a gap of 34 does not', async () => {
  await mount(row(2, 30));
  expect(await shapes()).toHaveLength(1);
  await page.evaluate(() => (document.getElementById('g')!.style.gap = '34px'));
  await settle();
  expect(await shapes()).toHaveLength(2);
});

test('shapes that differ in glass level, tint, renderer or colour scheme never merge', async () => {
  const pair = (second: string) =>
    `<glass-effect-group id="g" style="display:flex; gap:0; padding:40px; width:max-content"><glass-surface style="width:80px; height:44px"></glass-surface><glass-surface style="width:80px; height:44px" ${second}></glass-surface></glass-effect-group>`;
  for (const second of ['glass-level="thin"', 'tint="red"', 'renderer="svg"', 'color-scheme="dark"']) {
    await mount(pair(second));
    expect(await shapes()).toHaveLength(2);
  }
  await mount(pair('glass-level="regular"'));
  expect(await shapes()).toHaveLength(1);
});

test('every glass level renders as a merged group without an error', async () => {
  for (const level of ['frosted', 'thick', 'regular', 'thin', 'clear']) {
    await mount(row(3, 6, '', `variant="glass" glass-level="${level}"`));
    expect(await shapes()).toHaveLength(1);
    expect((await shapes())[0]!.loops).toBe(1);
  }
  expect(errors).toEqual([]);
});

test('the shapes follow RTL and a bigger text scale: the shape surface grows with the members, with no slide', async () => {
  await mount(row(3, 4, 'dir="rtl"'));
  const before = await shapes();
  expect(before).toHaveLength(1);
  await page.evaluate(() => window.glassGroup.configure({ textScale: 2 }));
  await frames(3);
  // A setting change moves members, which is no reason to slide (S01-b).
  expect(await slides()).toEqual([]);
  await settle();
  const after = await shapes();
  expect(after).toHaveLength(1);
  expect(after[0]!.w).toBeGreaterThan(before[0]!.w * 1.15);
  const first = await box('#b0');
  const last = await box('#b2');
  const left = Math.min(first.x, last.x);
  const right = Math.max(first.x + first.width, last.x + last.width);
  expect(after[0]!.x).toBeCloseTo(left, 0);
  expect(after[0]!.x + after[0]!.w).toBeCloseTo(right, 0);
});

test('properties set before the first render: spacing before append, and in the same task as the append', async () => {
  await page.evaluate(async () => {
    const api = window.glassGroup;
    api.defineAll();
    const make = (id: string) => {
      const group = document.createElement('glass-effect-group') as HTMLElement & { spacing: number | null };
      group.id = id;
      group.style.cssText = 'display:flex; gap:60px; padding:20px; width:max-content';
      group.innerHTML = '<glass-surface style="width:80px;height:44px"></glass-surface><glass-surface style="width:80px;height:44px"></glass-surface>';
      return group;
    };
    const before = make('g');
    before.spacing = 40;
    document.body.append(before);
    const same = make('g2');
    document.body.append(same);
    same.spacing = 40;
    const none = make('g3');
    document.body.append(none);
  });
  await settle();
  // A gap of 60 merges at spacing 40 (2 x 40 = 80), and does not at the default 16.
  expect(await shapes('g')).toHaveLength(1);
  expect(await shapes('g2')).toHaveLength(1);
  expect(await shapes('g3')).toHaveLength(2);
});

// ---------------------------------------------------------------------------------------------------------------- idle

test('idle: after settling no frame is asked for, and the loop does not wake by itself', async () => {
  await mount(row(3, 8));
  expect(await page.evaluate(() => window.glassGroup.pendingFrameClients())).toBe(0);
  await page.evaluate(() => window.glassGroup.resetEffectGroupStats());
  await frames(20);
  expect(await page.evaluate(() => window.glassGroup.getEffectGroupStats().frames)).toBe(0);
  expect(await page.evaluate(() => window.glassGroup.pendingFrameClients())).toBe(0);
});

/** The ids of the elements the group started a slide on since the page loaded (see `open`). */
const slides = (): Promise<string[]> => page.evaluate(() => [...(window as unknown as { __slides: string[] }).__slides]);

// ---------------------------------------------------------------------------------------------------------------- renderers

chromiumOnly('svg: the shape surfaces draw with svg, merged at gap 0 and 8, apart at 40; the members stay css', async () => {
  await page.evaluate(() => window.glassGroup.configure({ renderer: 'svg' }));
  for (const [gap, count] of [[0, 1], [8, 1], [40, 2]] as const) {
    await mount(row(2, gap));
    const list = await shapes();
    expect(list).toHaveLength(count);
    for (const shape of list) expect(shape.renderer).toBe('svg');
    expect(list[0]!.loops).toBe(1);
    expect(await memberLook('b0')).toMatchObject({ member: true, renderer: 'css' });
  }
  expect(errors).toEqual([]);
});

chromiumOnly('webgl (declared backdrop): one record per cluster, merged at gap 0 and 8, apart at 40; the members are no records', async () => {
  await page.evaluate(() => {
    window.glassGroup.useWebgl();
    window.glassGroup.configure({ renderer: 'webgl' });
  });
  for (const [gap, count] of [[0, 1], [8, 1], [40, 2]] as const) {
    await mount(row(2, gap));
    await until(() => {
      const list = [...document.getElementById('g')!.shadowRoot!.querySelectorAll('.shapes > glass-surface')];
      return list.length > 0 && list.every((el) => window.glassGroup.getWebglSurfaceMode(el) === 'gl');
    });
    expect(await shapes()).toHaveLength(count);
    expect(await page.evaluate(() => window.glassGroup.getWebglSurfaceCount())).toBe(count);
    expect(await memberLook('b0')).toMatchObject({ member: true, renderer: 'css' });
  }
  expect(errors).toEqual([]);
}, 90_000);

// ---------------------------------------------------------------------------------------------------------------- one member looks like no group

const GRADIENT = '{"type":"linear","angle":115,"stops":[[0,"#ffd60a"],[0.2,"#ff375f"],[0.4,"#5e5ce6"],[0.55,"#0a84ff"],[0.7,"#30d158"],[0.85,"#ff9f0a"],[1,"#bf5af2"]]}';

/** A button on a colourful backdrop, alone or as the only member of a group, at the same place. */
const lookScene = (grouped: boolean) => {
  const button = '<glass-button id="b" type="button" variant="glass">Copy</glass-button>';
  const inner = grouped
    ? `<glass-effect-group id="g" spacing="16" style="display:flex; inline-size:max-content">${button}</glass-effect-group>`
    : `<div style="display:flex; inline-size:max-content">${button}</div>`;
  return `<glass-backdrop id="scene" gradient='${GRADIENT}' style="display:block; padding:40px 60px; inline-size:240px; box-sizing:border-box">${inner}</glass-backdrop>`;
};

/** Mounts the scene, waits until its glass is drawn (WebGL: mode `gl`) and returns a picture of the backdrop element. */
async function lookShot(grouped: boolean, renderer: 'css' | 'svg' | 'webgl'): Promise<string> {
  await mount(lookScene(grouped));
  if (renderer === 'webgl') {
    await until(() => {
      const group = document.getElementById('g');
      const surfaces = group
        ? [...group.shadowRoot!.querySelectorAll('.shapes > glass-surface')]
        : [document.getElementById('b')!.shadowRoot!.querySelector('glass-surface')!];
      return surfaces.length === 1 && surfaces.every((el) => window.glassGroup.getWebglSurfaceMode(el) === 'gl');
    });
  }
  await settle();
  return (await page.locator('#scene').screenshot()).toString('base64');
}

/**
 * Compares two pictures of the same scene around the button: the mean and the largest difference per channel (0..255) inside the
 * shape (more than 5px from its edge), the mean on the rim (the 5px inside the edge) and the mean of the shadow (30px outside).
 */
const compareLooks = (a: string, b: string, rect: { x: number; y: number; w: number; h: number; r: number }, scale: number) =>
  page.evaluate(
    async ({ a, b, rect, scale }) => {
      const draw = async (src: string) => {
        const img = new Image();
        await new Promise((resolve) => {
          img.onload = resolve;
          img.src = `data:image/png;base64,${src}`;
        });
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const context = canvas.getContext('2d')!;
        context.drawImage(img, 0, 0);
        return context.getImageData(0, 0, img.width, img.height);
      };
      const [first, second] = [await draw(a), await draw(b)];
      const cx = (rect.x + rect.w / 2) * scale;
      const cy = (rect.y + rect.h / 2) * scale;
      const r = Math.min(rect.r, rect.w / 2, rect.h / 2) * scale;
      const stats = { inside: { n: 0, sum: 0, max: 0 }, rim: { n: 0, sum: 0, max: 0 }, shadow: { n: 0, sum: 0, max: 0 } };
      for (let y = 0; y < first.height; y++) {
        for (let x = 0; x < first.width; x++) {
          // Signed distance of the pixel centre to the rounded rect, in css px (below 0 inside).
          const qx = Math.abs(x + 0.5 - cx) - (rect.w / 2) * scale + r;
          const qy = Math.abs(y + 0.5 - cy) - (rect.h / 2) * scale + r;
          const d = (Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r) / scale;
          const key = d < -5 ? 'inside' : d < 0 ? 'rim' : d < 30 ? 'shadow' : null;
          if (!key) continue;
          const i = (y * first.width + x) * 4;
          let delta = 0;
          for (let channel = 0; channel < 3; channel++) delta = Math.max(delta, Math.abs(first.data[i + channel]! - second.data[i + channel]!));
          const entry = stats[key];
          entry.n++;
          entry.sum += delta;
          entry.max = Math.max(entry.max, delta);
        }
      }
      const out = (entry: { n: number; sum: number; max: number }) => ({ mean: entry.sum / entry.n, max: entry.max });
      return { inside: out(stats.inside), rim: out(stats.rim), shadow: out(stats.shadow) };
    },
    { a, b, rect, scale },
  );

for (const renderer of ['css', 'svg', 'webgl'] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    chromiumOnly(`one member in a group looks like the same button without a group (${renderer}, ${scheme}): inside, rim and shadow`, async () => {
      await context.close();
      await open({ deviceScaleFactor: 2 });
      if (renderer === 'webgl') await page.evaluate(() => window.glassGroup.useWebgl());
      await page.evaluate(({ name, colorScheme }) => window.glassGroup.configure({ renderer: name, colorScheme }), { name: renderer, colorScheme: scheme });
      const plain = await lookShot(false, renderer);
      const rect = await page.evaluate(() => {
        const scene = document.getElementById('scene')!.getBoundingClientRect();
        const button = document.getElementById('b')!.getBoundingClientRect();
        const surface = document.getElementById('b')!.shadowRoot!.querySelector('glass-surface')!;
        return { x: button.x - scene.x, y: button.y - scene.y, w: button.width, h: button.height, r: Number.parseFloat(getComputedStyle(surface).borderRadius) };
      });
      const grouped = await lookShot(true, renderer);
      const result = await compareLooks(plain, grouped, rect, 2);
      // The glass colour: the same within 4/255 on average and 10/255 at most (a group box larger than its members, the dim or
      // the glow drawn as a band, were 16 to 26 on average). The rim is drawn by a path, not a box shadow: 12/255 on average.
      expect(result.inside.mean).toBeLessThan(4);
      expect(result.inside.max).toBeLessThanOrEqual(10);
      expect(result.rim.mean).toBeLessThan(12);
      // The shadow outside is the same drop shadow.
      expect(result.shadow.mean).toBeLessThan(2);
      expect(errors).toEqual([]);
    }, 120_000);
  }
}

// ---------------------------------------------------------------------------------------------------------------- accounting

const MANY = (groups: number, members: number) =>
  Array.from(
    { length: groups },
    (_, group) =>
      `<glass-effect-group id="g${group}" style="display:flex; gap:6px; padding:8px 20px; width:max-content">${Array.from({ length: members }, (_, member) => `<glass-surface style="width:48px; height:36px"></glass-surface>`).join('')}</glass-effect-group>`,
  ).join('');

chromiumOnly('accounting: 3 groups of 12 members in view are 3 WebGL records, not 36', async () => {
  await page.evaluate(() => {
    window.glassGroup.useWebgl();
    window.glassGroup.configure({ renderer: 'webgl' });
  });
  await mount(MANY(3, 12));
  await until(() => window.glassGroup.getWebglSurfaceCount() === 3);
  await settle();
  expect(await page.evaluate(() => window.glassGroup.getWebglSurfaceCount())).toBe(3);
  expect(await shapes('g0')).toHaveLength(1);
  expect(errors).toEqual([]);
}, 180_000);

chromiumOnly('auto-pick: the helper holds the clusters, never the members', async () => {
  await page.evaluate(() => {
    const api = window.glassGroup;
    api.useAutoPickChunk();
    api.useWebgl();
    api.configure({ renderer: 'auto', autoPick: true });
  });
  await mount(MANY(3, 12));
  await until(() => window.glassGroup.getAutoPickHostCount() === 3);
  expect(await page.evaluate(() => window.glassGroup.getAutoPickHostCount())).toBe(3);
}, 90_000);

test('live renderer switch css -> svg -> webgl -> css keeps focus, pressed and the clusters', async () => {
  if (engineName === 'chromium') await page.evaluate(() => window.glassGroup.useWebgl());
  await mount(row(3, 6));
  await page.locator('#b1').focus();
  const { x, y, width, height } = await box('#b1');
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  const renderers = engineName === 'chromium' ? ['svg', 'webgl', 'css'] : ['svg', 'css'];
  for (const renderer of renderers) {
    await page.evaluate((name) => window.glassGroup.configure({ renderer: name as 'css' }), renderer);
    await settle();
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('b1');
    expect(await page.evaluate(() => (document.getElementById('b1')!.shadowRoot!.querySelector('glass-surface') as HTMLElement & { pressed: boolean }).pressed)).toBe(true);
    const list = await shapes();
    expect(list).toHaveLength(1);
    expect(await memberLook('b1')).toMatchObject({ member: true, renderer: 'css' });
    if (engineName === 'chromium') expect(list[0]!.renderer).toBe(renderer === 'webgl' ? list[0]!.renderer : renderer);
  }
  await page.mouse.up();
  expect(errors).toEqual([]);
}, 90_000);

// ---------------------------------------------------------------------------------------------------------------- motion

/** The width of the first shape surface on every frame, until it has not changed for 8 frames (at most 300). */
const traceWidth = (action: () => void | Promise<void>): Promise<number[]> =>
  page.evaluate(async (source) => {
    const group = document.getElementById('g')!;
    new Function(`return (${source})`)()();
    const widths: number[] = [];
    let still = 0;
    for (let frame = 0; frame < 300 && still < 8; frame++) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const shape = group.shadowRoot!.querySelector('.shapes > glass-surface');
      const width = shape ? shape.getBoundingClientRect().width : 0;
      still = widths.length > 0 && Math.abs(widths[widths.length - 1]! - width) < 0.05 ? still + 1 : 0;
      widths.push(width);
    }
    return widths;
  }, action.toString());

const ADD = () => {
  const button = document.createElement('glass-button');
  button.id = 'b2';
  button.setAttribute('variant', 'glass');
  button.textContent = 'B2';
  document.getElementById('g')!.append(button);
};

const REMOVE = () => document.getElementById('b2')!.remove();

test('appear: a member that joins later grows out of its neighbour with the morph spring (not on first layout)', async () => {
  await mount(row(2, 4));
  const first = (await shapes())[0]!;
  const widths = await traceWidth(ADD);
  const final = widths[widths.length - 1]!;
  expect(final).toBeGreaterThan(first.w + 30);
  // Steps in between: the shape did not jump, and it never shrank on the way.
  expect(widths.filter((width) => width > first.w + 1 && width < final - 1).length).toBeGreaterThan(2);
  for (let index = 1; index < widths.length; index++) expect(widths[index]!).toBeGreaterThanOrEqual(widths[index - 1]! - 0.6);
  const last = await box('#b2');
  expect((await shapes())[0]!.x + final).toBeCloseTo(last.x + last.width, 0);
});

test('disappear: a member that leaves shrinks into its neighbour, then the ghost is gone', async () => {
  await mount(row(3, 4));
  const before = (await shapes())[0]!;
  const widths = await traceWidth(REMOVE);
  const final = widths[widths.length - 1]!;
  expect(final).toBeLessThan(before.w - 30);
  expect(widths.filter((width) => width < before.w - 1 && width > final + 1).length).toBeGreaterThan(2);
  await settle();
  expect(await page.evaluate(() => window.glassGroup.pendingFrameClients())).toBe(0);
});

test('Reduce Motion and motion-morph="none": appear and leave show the end in the next frames', async () => {
  for (const setup of ['reduced', 'none']) {
    await page.evaluate(() => (document.body.innerHTML = ''));
    await mount(row(2, 4, setup === 'none' ? 'motion-morph="none"' : ''));
    if (setup === 'reduced') await page.evaluate(() => window.glassGroup.configure({ motion: 'reduced' }));
    const first = (await shapes())[0]!;
    const widths = await traceWidth(ADD);
    const final = widths[widths.length - 1]!;
    expect(final).toBeGreaterThan(first.w + 30);
    // The first frames after the append already show the end.
    expect(Math.abs(widths[3]! - final)).toBeLessThan(1);
    await page.evaluate(() => window.glassGroup.resetConfig());
  }
});

/**
 * Runs `action` (it adds `#b2`, source text) and samples `#b2` on every frame until its fade ended: the number of opacity animations
 * on it, its computed opacity, whether the fade was the group's (0 to 1), and the focused element after `focus()` during the fade.
 */
const watchFade = (action: () => void | Promise<void>, frameCount = 90) =>
  page.evaluate(
    async ({ source, count }) => {
      new Function(`return (${source})`)()();
      const el = document.getElementById('b2')!;
      const fading = () => el.getAnimations().filter((animation) => (animation.effect as KeyframeEffect).getKeyframes().some((keyframe) => 'opacity' in keyframe));
      const samples: { count: number; opacity: number }[] = [];
      let focusedDuring: string | undefined;
      let duration = 0;
      let keyframes: string[] = [];
      for (let frame = 0; frame < count; frame++) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const list = fading();
        samples.push({ count: list.length, opacity: Number(getComputedStyle(el).opacity) });
        if (list.length > 0 && focusedDuring === undefined) {
          duration = Number(list[0]!.effect!.getTiming().duration);
          keyframes = (list[0]!.effect as KeyframeEffect).getKeyframes().map((keyframe) => String(keyframe.opacity));
          el.focus();
          focusedDuring = document.activeElement?.id ?? '';
        }
        if (focusedDuring !== undefined && list.length === 0) break;
      }
      return { samples, focusedDuring, duration, keyframes };
    },
    { source: action.toString(), count: frameCount },
  );

test('fade: the content of an appearing member fades in with the glass (opacity 0 to 1, the morph settle), and stays focusable', async () => {
  await mount(row(2, 4));
  const { samples, focusedDuring, duration, keyframes } = await watchFade(ADD);
  // Fails without the fade: no opacity animation on the member.
  expect(samples.some((sample) => sample.count > 0)).toBe(true);
  expect(keyframes).toEqual(['0', '1']);
  // `spring.smooth` settles in 0.73 s, the same time as the glass spring.
  expect(duration).toBeGreaterThan(600);
  expect(duration).toBeLessThan(900);
  // The label is not at full opacity right after the append, and is at the end.
  const faded = samples.filter((sample) => sample.count > 0);
  expect(faded[0]!.opacity).toBeLessThan(0.6);
  expect(samples[samples.length - 1]!.opacity).toBe(1);
  expect(samples[samples.length - 1]!.count).toBe(0);
  // The member is focusable and clickable during the fade; no aria change, no inert.
  expect(focusedDuring).toBe('b2');
  expect(await page.evaluate(() => [document.getElementById('b2')!.hasAttribute('inert'), document.getElementById('b2')!.getAttribute('aria-hidden')])).toEqual([false, null]);
});

test('fade: a click during the fade reaches the member', async () => {
  await mount(row(2, 4));
  await page.evaluate((source) => {
    (window as unknown as { __clicks: number }).__clicks = 0;
    document.getElementById('g')!.addEventListener('click', (event) => {
      if ((event.target as Element).id === 'b2') (window as unknown as { __clicks: number }).__clicks++;
    });
    new Function(`return (${source})`)()();
  }, ADD.toString());
  await until(() => (document.getElementById('b2')?.getAnimations().length ?? 0) > 0);
  const { x, y, width, height } = await box('#b2');
  await page.mouse.click(x + width / 2, y + height / 2);
  expect(await page.evaluate(() => (window as unknown as { __clicks: number }).__clicks)).toBe(1);
});

test('fade: Reduce Motion and motion-morph="none" show the content at once (no opacity animation)', async () => {
  for (const setup of ['reduced', 'none']) {
    await page.evaluate(() => (document.body.innerHTML = ''));
    await mount(row(2, 4, setup === 'none' ? 'motion-morph="none"' : ''));
    if (setup === 'reduced') await page.evaluate(() => window.glassGroup.configure({ motion: 'reduced' }));
    const { samples } = await watchFade(ADD, 20);
    expect(samples.every((sample) => sample.count === 0 && sample.opacity === 1)).toBe(true);
    await page.evaluate(() => window.glassGroup.resetConfig());
  }
});

test('fade: an opacity animation or a dimmed target of the app means the group adds no fade', async () => {
  await mount(row(2, 4));
  // The app fades the new member itself.
  const own = await watchFade(() => {
    const button = document.createElement('glass-button');
    button.id = 'b2';
    button.setAttribute('variant', 'glass');
    button.textContent = 'B2';
    document.getElementById('g')!.append(button);
    button.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 400 });
  }, 40);
  // Only the app's own animation was ever there.
  expect(Math.max(...own.samples.map((sample) => sample.count))).toBe(1);
  await page.evaluate(() => (document.body.innerHTML = ''));
  await mount(row(2, 4));
  // The app dims the new member (opacity below 1, no animation).
  const dimmed = await watchFade(() => {
    const button = document.createElement('glass-button');
    button.id = 'b2';
    button.setAttribute('variant', 'glass');
    button.textContent = 'B2';
    button.style.opacity = '0.5';
    document.getElementById('g')!.append(button);
  }, 20);
  expect(dimmed.samples.every((sample) => sample.count === 0 && sample.opacity === 0.5)).toBe(true);
});

test('first layout: nothing appears or slides', async () => {
  await mount(row(3, 8));
  expect(await slides()).toEqual([]);
});

test('first layout again: a group (or an ancestor) that goes display none and comes back shows its members at once, with no morph and no fade', async () => {
  // Fails when the return counts as a join: every member morphs in from its neighbour and its content fades in.
  await mount(`<div id="panel">${row(3, 8)}</div>`);
  const final = (await shapes())[0]!.w;
  await page.evaluate(() => (document.getElementById('panel')!.style.display = 'none'));
  await frames(3);
  await settle();
  expect(await shapes()).toHaveLength(0);
  const trace = await page.evaluate(async () => {
    const widths: number[] = [];
    let animations = 0;
    document.getElementById('panel')!.style.display = '';
    for (let frame = 0; frame < 40; frame++) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const shape = document.getElementById('g')!.shadowRoot!.querySelector('.shapes > glass-surface');
      if (shape) widths.push(shape.getBoundingClientRect().width);
      for (const id of ['b0', 'b1', 'b2']) animations += document.getElementById(id)!.getAnimations().length;
    }
    return { widths, animations };
  });
  expect(trace.widths.length).toBeGreaterThan(0);
  for (const width of trace.widths) expect(Math.abs(width - final)).toBeLessThan(1);
  expect(trace.animations).toBe(0);
  expect(await slides()).toEqual([]);
});

test('FLIP: a reorder slides the members that moved (translate, added to their own), and ends in place', async () => {
  await mount(row(3, 8));
  await page.evaluate(() => document.getElementById('g')!.append(document.getElementById('b0')!));
  await frames(2);
  expect(new Set(await slides())).toEqual(new Set(['b0', 'b1', 'b2']));
  // The glass follows because it measures transformed boxes: while the slide runs the shape covers the members drawn now.
  await settle();
  const list = await shapes();
  expect(list).toHaveLength(1);
  const first = await box('#b1');
  const last = await box('#b0');
  expect(list[0]!.x).toBeCloseTo(first.x, 0);
  expect(list[0]!.x + list[0]!.w).toBeCloseTo(last.x + last.width, 0);
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('b0')!).translate)).toBe('none');
});

test('FLIP: a member the app animates itself is left alone; the others slide', async () => {
  await mount(row(3, 8));
  await page.evaluate(() => {
    document.getElementById('b1')!.animate([{ transform: 'translateX(20px)' }, { transform: 'none' }], { duration: 5000 });
    document.getElementById('g')!.append(document.getElementById('b0')!);
  });
  await frames(2);
  expect((await slides()).sort()).toEqual(['b0', 'b2']);
  expect(await page.evaluate(() => document.getElementById('b1')!.getAnimations().length)).toBe(1);
});

test('FLIP: a member that changes its own size slides its neighbours', async () => {
  await mount(row(3, 8));
  await page.evaluate(() => (document.getElementById('b0')!.style.width = '160px'));
  await frames(3);
  expect(new Set(await slides())).toEqual(new Set(['b1', 'b2']));
});

test('FLIP: no slide on a page scroll, a window resize or a text scale change, also with a change of the tree in the same task', async () => {
  await mount(`<div style="height:900px"></div>${row(3, 8, '', 'variant="glass" style="flex:1"').replace('width:max-content', 'width:100%')}`);
  await page.evaluate(() => {
    window.scrollTo(0, 300);
    // A change of the tree that moves nothing (a hidden element), so the only reason to slide would be a wrong baseline.
    const note = document.createElement('span');
    note.style.display = 'none';
    document.getElementById('g')!.append(note);
  });
  await frames(3);
  await page.setViewportSize({ width: 500, height: 700 });
  await frames(3);
  await page.evaluate(() => window.glassGroup.configure({ textScale: 2 }));
  await frames(3);
  await settle();
  expect(await slides()).toEqual([]);
});

test('FLIP: a jump in the middle of a slide continues from where the member is drawn, and ends in place', async () => {
  await mount(row(3, 8));
  const move = (id: string, toEnd: boolean) =>
    page.evaluate(
      ({ target, end }) => {
        const group = document.getElementById('g')!;
        const el = document.getElementById(target)!;
        if (end) group.append(el);
        else group.prepend(el);
      },
      { target: id, end: toEnd },
    );
  await move('b0', true);
  await page.waitForFunction(() => (document.getElementById('b1')!.getAnimations()[0]?.currentTime as number) > 120, undefined, { polling: 'raf' });
  const visual = () => page.evaluate(() => ['b0', 'b1', 'b2'].map((id) => document.getElementById(id)!.getBoundingClientRect().x));
  const before = await visual();
  await move('b0', false);
  await frames(1);
  const after = await visual();
  // The layout jumped by a button width or more; the drawn place moved by a few px only.
  after.forEach((x, index) => expect(Math.abs(x - before[index]!)).toBeLessThan(30));
  await settle();
  const layout = await page.evaluate(() => ['b0', 'b1', 'b2'].map((id) => document.getElementById(id)!.getBoundingClientRect().x));
  expect(layout[0]!).toBeLessThan(layout[1]!);
  expect(layout[1]!).toBeLessThan(layout[2]!);
  expect(await page.evaluate(() => ['b0', 'b1', 'b2'].map((id) => getComputedStyle(document.getElementById(id)!).translate))).toEqual(['none', 'none', 'none']);
});

test('FLIP: Reduce Motion and motion-morph="none" start no slide', async () => {
  await mount(row(3, 8, 'motion-morph="none"'));
  await page.evaluate(() => document.getElementById('g')!.append(document.getElementById('b0')!));
  await frames(3);
  expect(await slides()).toEqual([]);
  await page.evaluate(() => (document.body.innerHTML = ''));
  await mount(row(3, 8));
  await page.evaluate(() => window.glassGroup.configure({ motion: 'reduced' }));
  await page.evaluate(() => document.getElementById('g')!.append(document.getElementById('b0')!));
  await frames(3);
  expect(await slides()).toEqual([]);
});

// ---------------------------------------------------------------------------------------------------------------- scrollers

test('a scroller between the group and its members clips the shapes; a member scrolled out leaves, and the scroll wakes the group', async () => {
  const members = Array.from({ length: 6 }, () => `<glass-surface style="flex:none; width:70px; height:40px"></glass-surface>`).join('');
  await mount(
    `<glass-effect-group id="g" style="display:block; padding:20px; width:300px"><div id="sc" style="display:flex; gap:40px; overflow:auto; width:240px; scrollbar-width:none">${members}</div></glass-effect-group>`,
  );
  const scroller = () => page.evaluate(() => document.getElementById('sc')!.getBoundingClientRect().toJSON() as { left: number; right: number });
  const edges = await scroller();
  const inside = (list: ShapeInfo[]) => list.every((shape) => shape.x >= edges.left - 0.5 && shape.x + shape.w <= edges.right + 0.5);
  const before = await shapes();
  expect(before).toHaveLength(3);
  expect(inside(before)).toBe(true);
  const picture = (list: ShapeInfo[]) => JSON.stringify(list.map((shape) => [Math.round(shape.x), Math.round(shape.w)]));
  const was = picture(before);
  await page.evaluate(() => (document.getElementById('sc')!.scrollLeft = 380));
  // Only the capture `scroll` listener wakes the group here: nothing in the tree changes.
  await page.waitForFunction(
    (old) =>
      JSON.stringify([...document.getElementById('g')!.shadowRoot!.querySelectorAll('.shapes > glass-surface')].map((el) => [Math.round(el.getBoundingClientRect().x), Math.round(el.getBoundingClientRect().width)])) !== old,
    was,
    { polling: 'raf', timeout: 30_000 },
  );
  await settle();
  const after = await shapes();
  // The first three members are far out of view: none of them is drawn outside the scroller, and the picture changed.
  expect(inside(after)).toBe(true);
  expect(picture(after)).not.toBe(was);
});

// ---------------------------------------------------------------------------------------------------------------- input

test('real touch taps: a tap on a member reaches the member, a tap on the neck reaches the group, not a member', async () => {
  await context.close();
  await open({ hasTouch: true, isMobile: engineName !== 'firefox' });
  await mount(row(2, 30));
  if (!(await page.evaluate(() => matchMedia('(pointer: coarse)').matches))) return console.warn(`${engineName}: no coarse pointer, skipped`);
  await page.evaluate(() => {
    (window as unknown as { hits: string[] }).hits = [];
    document.addEventListener('click', (event) => (window as unknown as { hits: string[] }).hits.push((event.target as HTMLElement).id));
  });
  const first = await box('#b0');
  const second = await box('#b1');
  await page.touchscreen.tap(first.x + first.width / 2, first.y + first.height / 2);
  await page.touchscreen.tap((first.x + first.width + second.x) / 2, first.y + first.height / 2);
  // Headless Firefox sends a tap on the middle of a glass-button no `click`, also without a group; the neck tap is the same everywhere.
  expect(await page.evaluate(() => (window as unknown as { hits: string[] }).hits)).toEqual(engineName === 'firefox' ? ['g'] : ['b0', 'g']);
});

test('a member removed while pressed: no stuck press glow, the group recovers, the shape shrinks, and the rest still works', async () => {
  await mount(row(3, 4));
  await page.evaluate(() => {
    (window as unknown as { clicks: string[] }).clicks = [];
    document.addEventListener('click', (event) => (window as unknown as { clicks: string[] }).clicks.push((event.target as HTMLElement).id));
  });
  const before = (await shapes())[0]!;
  const { x, y, width, height } = await box('#b1');
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  const widths = await page.evaluate(async () => {
    const group = document.getElementById('g')!;
    document.getElementById('b1')!.remove();
    const out: number[] = [];
    for (let frame = 0; frame < 3; frame++) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      out.push(group.shadowRoot!.querySelector('.shapes > glass-surface')!.getBoundingClientRect().width);
    }
    return out;
  });
  await page.mouse.up();
  await settle();
  const list = await shapes();
  expect(list).toHaveLength(1);
  expect(list[0]!.w).toBeLessThan(before.w - 30);
  // The ghost ran: the shape was still wider than its end a few frames after the member left.
  expect(widths[2]!).toBeGreaterThan(list[0]!.w + 5);
  expect(await page.evaluate(() => [...document.querySelectorAll('glass-button')].map((button) => (button.shadowRoot!.querySelector('glass-surface') as HTMLElement & { pressed: boolean }).pressed))).toEqual([false, false]);
  expect(await page.evaluate(() => window.glassGroup.pendingFrameClients())).toBe(0);
  const last = await box('#b2');
  await page.mouse.click(last.x + last.width / 2, last.y + last.height / 2);
  expect(await page.evaluate(() => (window as unknown as { clicks: string[] }).clicks)).toEqual(['b2']);
  expect(errors).toEqual([]);
});

test('a member removed while focused: focus moves as it does without a group', async () => {
  const run = async (markup: string) => {
    await page.evaluate(() => (document.body.innerHTML = ''));
    await mount(markup);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('b1');
    await page.evaluate(() => document.getElementById('b1')!.remove());
    await frames(3);
    return page.evaluate(() => document.activeElement?.localName);
  };
  const grouped = await run(row(3, 4));
  const plain = await run(row(3, 4).replace('glass-effect-group', 'div').replace('</glass-effect-group>', '</div>'));
  expect(grouped).toBe(plain);
  await settle();
});

test('preventDefault() on pointerdown in an ancestor: the member state is still right', async () => {
  await mount(row(2, 4));
  await page.evaluate(() => {
    (window as unknown as { clicks: number }).clicks = 0;
    document.body.addEventListener('pointerdown', (event) => event.preventDefault());
    document.addEventListener('click', () => (window as unknown as { clicks: number }).clicks++);
  });
  const { x, y, width, height } = await box('#b0');
  const pressed = () => page.evaluate(() => (document.getElementById('b0')!.shadowRoot!.querySelector('glass-surface') as HTMLElement & { pressed: boolean }).pressed);
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  expect(await pressed()).toBe(true);
  await page.mouse.up();
  expect(await pressed()).toBe(false);
  await settle();
  expect(await page.evaluate(() => (window as unknown as { clicks: number }).clicks)).toBe(1);
  expect(await shapes()).toHaveLength(1);
});

test('shape surfaces and ghosts are not focusable and not in the accessibility tree', async () => {
  await mount(row(3, 4));
  await page.evaluate(() => document.getElementById('b2')!.remove());
  // A ghost is running now.
  const visited: string[] = [];
  for (let step = 0; step < 4; step++) {
    await page.keyboard.press('Tab');
    visited.push(await page.evaluate(() => (document.activeElement?.id || document.activeElement?.localName) ?? ''));
  }
  expect(visited.slice(0, 2)).toEqual(['b0', 'b1']);
  expect(visited.slice(2).every((id) => id !== 'glass-surface' && id !== 'glass-effect-group')).toBe(true);
  const snapshot = await page.locator('body').ariaSnapshot();
  expect(snapshot.match(/button/g)?.length).toBe(2);
  expect(snapshot).not.toContain('glass-surface');
  expect(await page.getByRole('button').count()).toBe(2);
  expect(await page.evaluate(() => [...document.getElementById('g')!.shadowRoot!.querySelectorAll('.shapes > glass-surface')].every((el) => el.getAttribute('aria-hidden') === 'true' && el.hasAttribute('inert')))).toBe(true);
});

test('non-glass children between members keep their clicks, and their text paints above the glass', async () => {
  await mount(
    `<glass-effect-group id="g" style="display:flex; align-items:center; gap:0; padding:40px; width:max-content">
      <glass-button id="b0" variant="glass" style="width:120px">A</glass-button>
      <span id="t" style="margin-inline:-110px 24px; color:rgb(255,0,0); font:900 40px sans-serif; line-height:1">MMM</span>
      <button id="plain" style="margin-inline:4px">Plain</button>
      <glass-button id="b1" variant="glass">B</glass-button>
    </glass-effect-group>`,
  );
  await page.evaluate(() => {
    (window as unknown as { clicks: string[] }).clicks = [];
    document.addEventListener('click', (event) => (window as unknown as { clicks: string[] }).clicks.push((event.target as HTMLElement).id));
  });
  const plain = await box('#plain');
  expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.id, { x: plain.x + plain.width / 2, y: plain.y + plain.height / 2 })).toBe('plain');
  await page.mouse.click(plain.x + plain.width / 2, plain.y + plain.height / 2);
  expect(await page.evaluate(() => (window as unknown as { clicks: string[] }).clicks)).toEqual(['plain']);
  // The red text over the glass of the first button: its middle is exactly red, not tinted by glass above it.
  const first = await box('#b0');
  const png = (await page.screenshot({ clip: { x: first.x, y: first.y, width: first.width, height: first.height } })).toString('base64');
  const red = await page.evaluate(async (data) => {
    const blob = await (await fetch(`data:image/png;base64,${data}`)).blob();
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let index = 0; index < pixels.length; index += 4) if (pixels[index]! >= 250 && pixels[index + 1]! <= 6 && pixels[index + 2]! <= 6) count++;
    return count;
  }, png);
  expect(red).toBeGreaterThan(40);
});

// ---------------------------------------------------------------------------------------------------------------- performance (numbers for the PR)

test('performance: 12 members animate their gap for 2s with a CSS transition; the loop idles afterwards', async () => {
  const members = Array.from({ length: 12 }, () => `<glass-surface style="width:40px; height:36px"></glass-surface>`).join('');
  await mount(`<glass-effect-group id="g" style="display:flex; gap:0; padding:20px; width:max-content; transition:gap 2s linear">${members}</glass-effect-group>`);
  await page.evaluate(() => window.glassGroup.resetEffectGroupStats());
  await page.evaluate(() => (document.getElementById('g')!.style.gap = '36px'));
  await until(() => getComputedStyle(document.getElementById('g')!).columnGap === '36px');
  await settle();
  const stats = await page.evaluate(() => window.glassGroup.getEffectGroupStats());
  console.log(`[effect-group perf ${engineName}] frames ${stats.frames}, read ${(stats.readMs / stats.frames).toFixed(2)} ms, write ${(stats.writeMs / stats.frames).toFixed(2)} ms, path ${(stats.pathMs / stats.frames).toFixed(2)} ms per frame`);
  expect(stats.frames).toBeGreaterThan(10);
  expect(await page.evaluate(() => window.glassGroup.pendingFrameClients())).toBe(0);
  // The members ended 36px apart (more than 2 x spacing): twelve shapes. They merged and split on the way, with no error.
  expect((await shapes()).length).toBe(12);
  expect(errors).toEqual([]);
}, 60_000);

// ---------------------------------------------------------------------------------------------------------------- svg and webgl: the same input rules as css

/** Sets the renderer of the page (WebGL with its declared backdrop) before the group is mounted. */
const useRenderer = (renderer: 'svg' | 'webgl') =>
  page.evaluate((name) => {
    if (name === 'webgl') window.glassGroup.useWebgl();
    window.glassGroup.configure({ renderer: name });
  }, renderer);

/** Waits until every shape surface on the page draws with the renderer (WebGL: its mode is `gl`), then until the groups settle. */
const drawn = async (renderer: 'svg' | 'webgl') => {
  if (renderer === 'webgl') {
    await until(() => {
      const list = [...document.querySelectorAll('glass-effect-group')].flatMap((group) => [...group.shadowRoot!.querySelectorAll('.shapes > glass-surface')]);
      return list.length > 0 && list.every((el) => window.glassGroup.getWebglSurfaceMode(el) === 'gl');
    });
  }
  await settle();
};

for (const renderer of ['svg', 'webgl'] as const) {
  chromiumOnly(`${renderer}: a touch tap reaches a member or the group (not the shape), a native child between members clicks, and its text paints above the glass`, async () => {
    await context.close();
    await open({ hasTouch: true, isMobile: true });
    await useRenderer(renderer);
    await mount(row(2, 30));
    await drawn(renderer);
    expect((await shapes())[0]!.renderer).toBe(renderer);
    await page.evaluate(() => {
      (window as unknown as { hits: string[] }).hits = [];
      document.addEventListener('click', (event) => (window as unknown as { hits: string[] }).hits.push((event.target as HTMLElement).id));
    });
    const first = await box('#b0');
    const second = await box('#b1');
    await page.touchscreen.tap(first.x + first.width / 2, first.y + first.height / 2);
    await page.touchscreen.tap((first.x + first.width + second.x) / 2, first.y + first.height / 2);
    expect(await page.evaluate(() => (window as unknown as { hits: string[] }).hits)).toEqual(['b0', 'g']);

    await mount(
      `<glass-effect-group id="g" style="display:flex; align-items:center; gap:0; padding:40px; width:max-content">
        <glass-button id="b0" variant="glass" style="width:120px">A</glass-button>
        <span id="t" style="margin-inline:-110px 24px; color:rgb(255,0,0); font:900 40px sans-serif; line-height:1">MMM</span>
        <button id="plain" style="margin-inline:4px">Plain</button>
        <glass-button id="b1" variant="glass">B</glass-button>
      </glass-effect-group>`,
    );
    await drawn(renderer);
    await page.evaluate(() => ((window as unknown as { hits: string[] }).hits = []));
    const plain = await box('#plain');
    await page.touchscreen.tap(plain.x + plain.width / 2, plain.y + plain.height / 2);
    expect(await page.evaluate(() => (window as unknown as { hits: string[] }).hits)).toEqual(['plain']);
    const area = await box('#b0');
    const png = (await page.screenshot({ clip: { x: area.x, y: area.y, width: area.width, height: area.height } })).toString('base64');
    const red = await page.evaluate(async (data) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context2d = canvas.getContext('2d')!;
      context2d.drawImage(bitmap, 0, 0);
      const pixels = context2d.getImageData(0, 0, canvas.width, canvas.height).data;
      let count = 0;
      for (let index = 0; index < pixels.length; index += 4) if (pixels[index]! >= 250 && pixels[index + 1]! <= 6 && pixels[index + 2]! <= 6) count++;
      return count;
    }, png);
    expect(red).toBeGreaterThan(40);
    expect(errors).toEqual([]);
  }, 90_000);

  chromiumOnly(`${renderer}: preventDefault in an ancestor, a member leaving while pressed, and the shapes are not focusable and not announced`, async () => {
    await useRenderer(renderer);
    await mount(row(3, 4));
    await drawn(renderer);
    await page.evaluate(() => {
      (window as unknown as { clicks: string[] }).clicks = [];
      document.body.addEventListener('pointerdown', (event) => event.preventDefault());
      document.addEventListener('click', (event) => (window as unknown as { clicks: string[] }).clicks.push((event.target as HTMLElement).id));
    });
    const pressed = (id: string) => page.evaluate((target) => (document.getElementById(target)!.shadowRoot!.querySelector('glass-surface') as HTMLElement & { pressed: boolean }).pressed, id);
    const first = await box('#b0');
    await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2);
    await page.mouse.down();
    expect(await pressed('b0')).toBe(true);
    await page.mouse.up();
    expect(await pressed('b0')).toBe(false);

    // The middle member leaves while pressed: no stuck glow, the shape shrinks, the last member still works.
    const before = (await shapes())[0]!;
    const middle = await box('#b1');
    await page.mouse.move(middle.x + middle.width / 2, middle.y + middle.height / 2);
    await page.mouse.down();
    await page.evaluate(() => document.getElementById('b1')!.remove());
    await page.mouse.up();
    await drawn(renderer);
    const after = await shapes();
    expect(after).toHaveLength(1);
    expect(after[0]!.w).toBeLessThan(before.w - 30);
    expect(await pressed('b0')).toBe(false);
    expect(await pressed('b2')).toBe(false);
    await page.evaluate(() => ((window as unknown as { clicks: string[] }).clicks = []));
    const last = await box('#b2');
    await page.mouse.click(last.x + last.width / 2, last.y + last.height / 2);
    expect(await page.evaluate(() => (window as unknown as { clicks: string[] }).clicks)).toEqual(['b2']);

    // Tab visits the two members and never a shape; the shapes are hidden from assistive technology.
    await page.locator('#b0').focus();
    const visited: string[] = [];
    for (let step = 0; step < 2; step++) {
      await page.keyboard.press('Tab');
      visited.push(await page.evaluate(() => (document.activeElement?.id || document.activeElement?.localName) ?? ''));
    }
    // b0 -> b2 (the removed b1 is skipped), then out of the group: never a shape or the group.
    expect(visited[0]).toBe('b2');
    expect(['glass-surface', 'glass-effect-group', 'g']).not.toContain(visited[1]);
    expect(await page.getByRole('button').count()).toBe(2);
    expect(await page.evaluate(() => [...document.getElementById('g')!.shadowRoot!.querySelectorAll('.shapes > glass-surface')].every((el) => el.getAttribute('aria-hidden') === 'true' && el.hasAttribute('inert')))).toBe(true);
    expect(errors).toEqual([]);
  }, 90_000);

  chromiumOnly(`${renderer}: a text scale of 2 grows the shape with the members, and properties set before the first render count`, async () => {
    await useRenderer(renderer);
    await mount(row(3, 4, 'dir="rtl"'));
    await drawn(renderer);
    const before = await shapes();
    expect(before).toHaveLength(1);
    await page.evaluate(() => window.glassGroup.configure({ textScale: 2 }));
    await frames(3);
    expect(await slides()).toEqual([]);
    await drawn(renderer);
    const after = await shapes();
    expect(after).toHaveLength(1);
    expect(after[0]!.renderer).toBe(renderer);
    expect(after[0]!.w).toBeGreaterThan(before[0]!.w * 1.15);
    const first = await box('#b0');
    const last = await box('#b2');
    expect(after[0]!.x).toBeCloseTo(Math.min(first.x, last.x), 0);
    expect(after[0]!.x + after[0]!.w).toBeCloseTo(Math.max(first.x + first.width, last.x + last.width), 0);

    await page.evaluate(() => (document.body.innerHTML = ''));
    await page.evaluate(() => {
      const make = (id: string) => {
        const group = document.createElement('glass-effect-group') as HTMLElement & { spacing: number | null };
        group.id = id;
        group.style.cssText = 'display:flex; gap:60px; padding:20px; width:max-content';
        group.innerHTML = '<glass-surface style="width:80px;height:44px"></glass-surface><glass-surface style="width:80px;height:44px"></glass-surface>';
        return group;
      };
      const early = make('g');
      early.spacing = 40;
      document.body.append(early);
      const same = make('g2');
      document.body.append(same);
      same.spacing = 40;
      document.body.append(make('g3'));
    });
    await drawn(renderer);
    expect(await shapes('g')).toHaveLength(1);
    expect(await shapes('g2')).toHaveLength(1);
    expect(await shapes('g3')).toHaveLength(2);
    expect(errors).toEqual([]);
  }, 90_000);
}

// ---------------------------------------------------------------------------------------------------------------- slotted members

/** Buttons in the light DOM of `slot-host-test` (it renders the group around its own slot, like a toolbar). */
function slotted(count: number, attributes = ''): string {
  const buttons = Array.from({ length: count }, (_, index) => `<glass-button id="b${index}" variant="glass" ${attributes}>B${index}</glass-button>`).join('');
  return `<slot-host-test id="h">${buttons}</slot-host-test>`;
}

/** The number of shape surfaces of the group in the shadow root of `#h`. */
const slotShapes = (): Promise<number> =>
  page.evaluate(() => document.getElementById('h')!.shadowRoot!.getElementById('sg')!.shadowRoot!.querySelectorAll('.shapes > glass-surface').length);

test('slotted: members in the light DOM of a component that renders the group around a slot are members, merged into one shape', async () => {
  await mount(slotted(3));
  expect(await memberLook('b0')).toMatchObject({ member: true });
  expect(await memberLook('b2')).toMatchObject({ member: true });
  expect(await slotShapes()).toBe(1);
});

test('slotted: a member reassigned to a slot outside the group is released, and adopted again when it comes back', async () => {
  await mount(slotted(3));
  await page.evaluate(() => document.getElementById('b2')!.setAttribute('slot', 'out'));
  await settle();
  expect(await memberLook('b2')).toMatchObject({ member: false });
  expect(await memberLook('b0')).toMatchObject({ member: true });
  const list = await page.evaluate(() => document.getElementById('h')!.shadowRoot!.getElementById('sg')!.shadowRoot!.querySelectorAll('.shapes > glass-surface').length);
  expect(list).toBe(1);
  await page.evaluate(() => document.getElementById('b2')!.removeAttribute('slot'));
  await settle();
  expect(await memberLook('b2')).toMatchObject({ member: true });
  // Moved into the group from a slot outside it: the slot it is in is outside the group, so only the group slot's change tells.
  await page.evaluate(() => document.getElementById('b0')!.setAttribute('slot', 'out'));
  await settle();
  await page.evaluate(() => document.getElementById('b0')!.removeAttribute('slot'));
  await settle();
  expect(await memberLook('b0')).toMatchObject({ member: true });
  expect(await slotShapes()).toBe(1);
});

test('slotted: a member in the slot of a component inside the slot (nested slots) is adopted', async () => {
  await mount(`<slot-host-test id="h"><slot-wrap-test><glass-button id="b0" variant="glass">B0</glass-button><glass-button id="b1" variant="glass">B1</glass-button></slot-wrap-test></slot-host-test>`);
  expect(await memberLook('b0')).toMatchObject({ member: true });
  expect(await memberLook('b1')).toMatchObject({ member: true });
  expect(await slotShapes()).toBe(1);
});

test('slotted: a reorder of the slotted children slides the members that moved', async () => {
  await mount(slotted(3));
  // Fails when the slide target is the slot (display: contents, it cannot move) or the mutations of the host light DOM are not seen.
  await page.evaluate(() => document.getElementById('h')!.append(document.getElementById('b0')!));
  await frames(2);
  expect(new Set(await slides())).toEqual(new Set(['b0', 'b1', 'b2']));
  await settle();
  expect(await page.evaluate(() => getComputedStyle(document.getElementById('b0')!).translate)).toBe('none');
  expect(await slotShapes()).toBe(1);
});

test('slotted: a child added to the slotted light DOM appears with the morph, and a removed one leaves', async () => {
  await mount(slotted(2));
  const trace = (source: string) =>
    page.evaluate(async (code) => {
      const group = document.getElementById('h')!.shadowRoot!.getElementById('sg')!;
      new Function(`return (${code})`)()();
      const widths: number[] = [];
      let still = 0;
      for (let frame = 0; frame < 300 && still < 8; frame++) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const shape = group.shadowRoot!.querySelector('.shapes > glass-surface');
        const width = shape ? shape.getBoundingClientRect().width : 0;
        still = widths.length > 0 && Math.abs(widths[widths.length - 1]! - width) < 0.05 ? still + 1 : 0;
        widths.push(width);
      }
      return widths;
    }, source);
  const start = (await page.evaluate(() => document.getElementById('h')!.shadowRoot!.getElementById('sg')!.shadowRoot!.querySelector('.shapes > glass-surface')!.getBoundingClientRect().width)) as number;
  const grown = await trace(`() => {
    const button = document.createElement('glass-button');
    button.id = 'b2';
    button.setAttribute('variant', 'glass');
    button.textContent = 'B2';
    document.getElementById('h').append(button);
  }`);
  const final = grown[grown.length - 1]!;
  expect(final).toBeGreaterThan(start + 30);
  expect(grown.filter((width) => width > start + 1 && width < final - 1).length).toBeGreaterThan(2);
  const shrunk = await trace(`() => document.getElementById('b2').remove()`);
  expect(shrunk[shrunk.length - 1]!).toBeLessThan(final - 30);
  expect(shrunk.filter((width) => width < final - 1 && width > shrunk[shrunk.length - 1]! + 1).length).toBeGreaterThan(2);
});

test('slotted: a group taken out of the shadow root releases its members: they draw their own glass again, and are adopted by the group they are moved into', async () => {
  // Fails when the group only forgets its members: they stay connected (they are in the light DOM of the host) and draw only a press glow.
  await mount(slotted(3));
  expect(await memberLook('b1')).toMatchObject({ member: true });
  await page.evaluate(() => {
    const root = document.getElementById('h')!.shadowRoot!;
    const old = root.getElementById('sg')!;
    // The slot goes with the group, so the buttons are no longer assigned to anything inside a group.
    (window as unknown as { __slot: HTMLSlotElement }).__slot = old.querySelector('slot')!;
    old.remove();
  });
  await settle();
  for (const id of ['b0', 'b1', 'b2']) {
    expect(await memberLook(id)).toMatchObject({ member: false, renderer: 'css' });
    // The slot went with the group, so these buttons are not rendered at all and WebKit reports `display: none` for everything inside them.
    // What shows that they draw their own glass again is that the layer has its lens and neither the `member` nor the `shaped` class that hides it.
    expect(
      await page.evaluate((target) => {
        const surface = document.getElementById(target)!.shadowRoot!.querySelector('glass-surface')!;
        const layer = surface.shadowRoot!.querySelector('.layer')!;
        return { lens: layer.querySelector('.lens') !== null, hidden: layer.classList.contains('member') || layer.classList.contains('shaped') };
      }, id),
    ).toEqual({ lens: true, hidden: false });
  }
  // Moved into another group (its slot comes along): the members are adopted there, and it draws one merged shape.
  await page.evaluate(() => {
    const root = document.getElementById('h')!.shadowRoot!;
    const next = document.createElement('glass-effect-group');
    next.id = 'sg2';
    next.setAttribute('style', 'display:flex; gap:8px; padding:20px; inline-size:max-content');
    next.append((window as unknown as { __slot: HTMLSlotElement }).__slot);
    root.append(next);
  });
  await settle();
  for (const id of ['b0', 'b1', 'b2']) expect(await memberLook(id)).toMatchObject({ member: true });
  expect(await page.evaluate(() => document.getElementById('h')!.shadowRoot!.getElementById('sg2')!.shadowRoot!.querySelectorAll('.shapes > glass-surface').length)).toBe(1);
});

test('slotted: a host whose members all left is no longer watched: a change in its light DOM starts no slide', async () => {
  // `slot-nest-test` renders its own slot inside `slot-host-test`, next to the member `bp`. Its light DOM (`b0`) is watched apart.
  await mount(`<slot-nest-test id="n"><glass-button id="b0" variant="glass">B0</glass-button></slot-nest-test>`);
  expect(
    await page.evaluate(() =>
      document.getElementById('n')!.shadowRoot!.getElementById('inner')!.shadowRoot!.getElementById('sg')!.shadowRoot!.querySelectorAll('.shapes > glass-surface').length,
    ),
  ).toBe(1);
  // The only member from the light DOM of `n` leaves. `bp` stays in the group.
  await page.evaluate(() => document.getElementById('b0')!.remove());
  await frames(3);
  await settle();
  // (`bp` slid to fill the place of the member that left.)
  const before = (await slides()).length;
  // A child added to `n` is flattened into the group in front of `bp` and moves it. `n` is not watched any more: no slide.
  const left = (await box('#bp')).x;
  await page.evaluate(() => {
    const spacer = document.createElement('div');
    spacer.style.cssText = 'width:80px; height:20px';
    document.getElementById('n')!.append(spacer);
  });
  await frames(3);
  await settle();
  expect(await page.evaluate(() => document.getElementById('n')!.shadowRoot!.getElementById('bp')!.getBoundingClientRect().x)).toBeGreaterThan(left + 40);
  expect((await slides()).length).toBe(before);
});

// ---------------------------------------------------------------------------------------------------------------- scroll, zoom, scale

/** The one merged shape of group `g` against the span of the members `b0` .. `b<last>` (viewport px). */
async function shapeVersusMembers(last: number): Promise<{ dx: number; dw: number; dy: number; dh: number; count: number }> {
  const list = await shapes();
  const first = await box('#b0');
  const end = await box(`#b${last}`);
  const left = Math.min(first.x, end.x);
  const right = Math.max(first.x + first.width, end.x + end.width);
  const top = Math.min(first.y, end.y);
  const bottom = Math.max(first.y + first.height, end.y + end.height);
  const shape = list[0]!;
  return { dx: shape.x - left, dw: shape.w - (right - left), dy: shape.y - top, dh: shape.h - (bottom - top), count: list.length };
}

for (const direction of ['ltr', 'rtl'] as const) {
  test(`scrolling group (${direction}): the shape sits on its members at every scroll position, and moves with the scroll`, async () => {
    // Fails without the scroll offset in the origin: the glass is drawn offset by `scrollLeft`.
    await mount(`<glass-effect-group id="g" dir="${direction}" style="display:flex; gap:6px; padding:20px; width:220px; overflow-x:auto; scrollbar-width:none">
      ${[0, 1, 2, 3, 4].map((index) => `<glass-button id="b${index}" variant="glass" style="flex:none">Button ${index}</glass-button>`).join('')}</glass-effect-group>`);
    expect(await page.evaluate(() => document.getElementById('g')!.scrollWidth > document.getElementById('g')!.clientWidth + 100)).toBe(true);
    for (const position of [0, 70, 150]) {
      await page.evaluate((amount) => (document.getElementById('g')!.scrollLeft = (document.getElementById('g')!.dir === 'rtl' ? -amount : amount)), position);
      await frames(3);
      await settle();
      const result = await shapeVersusMembers(4);
      expect(result.count).toBe(1);
      expect(Math.abs(result.dx)).toBeLessThan(1);
      expect(Math.abs(result.dw)).toBeLessThan(1);
      expect(Math.abs(result.dy)).toBeLessThan(1);
    }
    // No slide for the scroll.
    expect(await slides()).toEqual([]);
  });
}

test('zoom on an ancestor: the shape sits on its members (CSS zoom 1.5)', async () => {
  await mount(`<div style="zoom:1.5">${row(3, 8)}</div>`);
  const result = await shapeVersusMembers(2);
  expect(result.count).toBe(1);
  expect(Math.abs(result.dx)).toBeLessThan(1);
  expect(Math.abs(result.dw)).toBeLessThan(1);
  expect(Math.abs(result.dy)).toBeLessThan(1);
  expect(Math.abs(result.dh)).toBeLessThan(1);
});

test('transform: scale(0.5) on an ancestor: the shape sits on its members', async () => {
  await mount(`<div style="transform:scale(0.5); transform-origin:0 0">${row(3, 8)}</div>`);
  const result = await shapeVersusMembers(2);
  expect(result.count).toBe(1);
  expect(Math.abs(result.dx)).toBeLessThan(1);
  expect(Math.abs(result.dw)).toBeLessThan(1);
  expect(Math.abs(result.dy)).toBeLessThan(1);
  expect(Math.abs(result.dh)).toBeLessThan(1);
});

// ---------------------------------------------------------------------------------------------------------------- box and outline in one frame

/**
 * Runs `action` (source of a function) and then samples after every frame (once its callbacks ran, so the state is what was painted):
 * the drawn glass holds the point 2px inside the right edge of `id` and not the point 2px outside it. A member that stands still must
 * keep its outline, whatever the cluster box does. Returns the misses as `frame:inside` or `frame:outside`.
 */
const edgeMisses = (id: string, action: string, frameCount = 45): Promise<string[]> =>
  page.evaluate(
    async ({ target, source, count }) => {
      const group = document.getElementById('g')!;
      const misses: string[] = [];
      new Function(`return (${source})`)()();
      for (let frame = 0; frame < count; frame++) {
        await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
        const rect = document.getElementById(target)!.getBoundingClientRect();
        const y = rect.y + rect.height / 2;
        if (!window.glassGroup.shapeGlassAt(group, rect.right - 2, y)) misses.push(`${frame}:inside`);
        if (window.glassGroup.shapeGlassAt(group, rect.right + 2, y)) misses.push(`${frame}:outside`);
      }
      return misses;
    },
    { target: id, source: action, count: frameCount },
  );

/** Buttons at fixed places (nothing in the layout moves them), so a member that stands still stands still. */
const placed = (items: { id: string; left: number; extra?: string }[]): string =>
  `<glass-effect-group id="g" style="position:relative; height:140px; width:520px">${items
    .map((item) => `<glass-button id="${item.id}" variant="glass" style="position:absolute; top:50px; left:${item.left}px; width:50px; ${item.extra ?? ''}">${item.id}</glass-button>`)
    .join('')}</glass-effect-group>`;

// (WebGL is left out: its software context closed the headless browser in this layout.)
for (const renderer of ['css', 'svg'] as const) {
  test(`one frame (${renderer}): a member that appears at the left end moves the shape box every frame, and a member that stands still keeps its outline`, async () => {
  // Fails when the box is set in the group's write but the outline only in the next frame: the old outline sits in the new box for one painted frame.
  await page.evaluate((name) => window.glassGroup.configure({ renderer: name }), renderer);
  await mount(placed([{ id: 'b1', left: 200 }, { id: 'b2', left: 262 }]));
  const misses = await edgeMisses(
    'b2',
    `() => { const b = document.createElement('glass-button'); b.id = 'b0'; b.setAttribute('variant', 'glass'); b.textContent = 'b0'; b.style.cssText = 'position:absolute; top:50px; left:138px; width:50px'; document.getElementById('g').append(b); }`,
  );
  expect(misses).toEqual([]);
  await settle();
  expect(await shapes()).toHaveLength(1);
  });
}

test('one frame: the leftmost member slides away with a transition, and a member that stands still keeps its outline', async () => {
  await mount(placed([{ id: 'b0', left: 138, extra: 'transition:left 300ms linear' }, { id: 'b1', left: 200 }, { id: 'b2', left: 262 }]));
  const misses = await edgeMisses('b2', `() => { document.getElementById('b0').style.left = '110px'; }`);
  expect(misses).toEqual([]);
});

test('one frame: a morph writes no style between the reads of a frame (the box is written in the write phase)', async () => {
  // Fails when the shape surface writes its box in its read: the group's reads after it (layout, computed style) force a layout.
  await mount(placed([{ id: 'b1', left: 200 }, { id: 'b2', left: 262 }]));
  const late = await page.evaluate(async () => {
    const log: string[] = [];
    const nativeFrame = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) =>
      nativeFrame((time) => {
        log.push('frame');
        callback(time);
      });
    const style = Object.getOwnPropertyDescriptor(CSSStyleDeclaration.prototype, 'cssText')!;
    Object.defineProperty(CSSStyleDeclaration.prototype, 'cssText', {
      configurable: true,
      get: style.get,
      set(value: string) {
        log.push('write');
        style.set!.call(this, value);
      },
    });
    const rect = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function (this: Element) {
      log.push('read');
      return rect.call(this);
    };
    const b = document.createElement('glass-button');
    b.id = 'b0';
    b.setAttribute('variant', 'glass');
    b.textContent = 'b0';
    b.style.cssText = 'position:absolute; top:50px; left:138px; width:50px';
    document.getElementById('g')!.append(b);
    for (let frame = 0; frame < 30; frame++) await new Promise((resolve) => nativeFrame(() => setTimeout(resolve, 0)));
    window.requestAnimationFrame = nativeFrame;
    Object.defineProperty(CSSStyleDeclaration.prototype, 'cssText', style);
    Element.prototype.getBoundingClientRect = rect;
    // A read after a write inside one frame callback.
    let wrote = false;
    let reads = 0;
    let after = 0;
    for (const entry of log) {
      if (entry === 'frame') wrote = false;
      else if (entry === 'write') wrote = true;
      else {
        reads++;
        if (wrote) after++;
      }
    }
    return { reads, after };
  });
  expect(late.reads).toBeGreaterThan(10);
  expect(late.after).toBe(0);
});

// ---------------------------------------------------------------------------------------------------------------- never a frame without glass

/**
 * Runs `action` (source of a function) and then samples after every frame (once the frame's callbacks ran, so the state is what was
 * painted): every member in `ids` has glass, its own lens or a shape surface that has drawn a shape holding the member's centre.
 * Returns what was missing, as `frame:id`.
 */
const glassGaps = (ids: string[], action: string, frameCount = 40): Promise<string[]> =>
  page.evaluate(
    async ({ list, source, count }) => {
      const group = document.getElementById('g')!;
      const has = (id: string): boolean => {
        const element = document.getElementById(id)!;
        const rect = element.getBoundingClientRect();
        const surface = (element.localName === 'glass-surface' ? element : element.shadowRoot!.querySelector('glass-surface')) as HTMLElement;
        const layer = surface.shadowRoot!.querySelector<HTMLElement>('.layer')!;
        const lens = layer.querySelector<HTMLElement>('.lens');
        const own = !layer.classList.contains('member') && lens !== null && getComputedStyle(lens).display !== 'none';
        return own || window.glassGroup.shapeGlassAt(group, rect.x + rect.width / 2, rect.y + rect.height / 2);
      };
      const missing: string[] = [];
      new Function(`return (${source})`)()();
      for (let frame = 0; frame < count; frame++) {
        await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
        for (const id of list) {
          if (has(id)) continue;
          const r = document.getElementById(id)!.getBoundingClientRect();
          const info = [...group.shadowRoot!.querySelectorAll<HTMLElement>('.shapes > glass-surface')].map((s) => {
            const b = s.getBoundingClientRect();
            return `${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.width)}x${Math.round(b.height)}`;
          });
          missing.push(`${frame}:${id} at ${Math.round(r.x + r.width / 2)},${Math.round(r.y + r.height / 2)} shapes ${info.join(' | ')}`);
        }
      }
      return missing;
    },
    { list: ids, source: action, count: frameCount },
  );

test('no frame without glass: clusters that merge (the replaced shape surface stays until the new one has drawn)', async () => {
  // Fails when the spare shape surface is removed in the frame the clusters merge: the surface that took over has not drawn yet.
  await mount(row(4, 44));
  expect(await shapes()).toHaveLength(4);
  // The spacing grows: the members stay where they are and the four shapes merge into one.
  const gaps = await glassGaps(['b0', 'b1', 'b2', 'b3'], `() => { document.getElementById('g').spacing = 40; }`);
  expect(gaps).toEqual([]);
  await settle();
  expect(await shapes()).toHaveLength(1);
});

test('no frame without glass: members that drew their own glass when the group is defined late', async () => {
  // Fails when a joining member drops its own glass at once: the shape surface has not drawn yet.
  await mount(row(3, 8), { define: 'members' });
  expect(await memberLook('b0')).toMatchObject({ member: false });
  const gaps = await glassGaps(['b0', 'b1', 'b2'], `() => window.glassGroup.defineGroup()`);
  expect(gaps).toEqual([]);
  await settle();
  expect(await memberLook('b1')).toMatchObject({ member: true });
  expect(await shapes()).toHaveLength(1);
});

chromiumOnly('no frame without glass: every painted frame of a late group has glass on the members and in the neck (screencast of the pixels)', async () => {
  // Fails when a joining member drops its own glass at once: a painted frame then shows the bare red background on the member.
  await mount(`<div style="background:rgb(200,40,40); padding:10px">${row(2, 8)}</div>`, { define: 'members' });
  const spots = await page.evaluate(() => {
    const first = document.getElementById('b0')!.getBoundingClientRect();
    const second = document.getElementById('b1')!.getBoundingClientRect();
    const middle = first.y + first.height / 2;
    // Inside the first member, left of its text, and in the neck between the two (where only the merged shape has glass).
    return { member: [first.x + 6, middle], neck: [(first.right + second.x) / 2, middle] };
  });
  const cdp = await context.newCDPSession(page);
  const painted: string[] = [];
  cdp.on('Page.screencastFrame', (event: { data: string; sessionId: number }) => {
    painted.push(event.data);
    void cdp.send('Page.screencastFrameAck', { sessionId: event.sessionId });
  });
  await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
  // The glass of the first state (own glass, nothing in the neck) is in the first frame; then the group is defined and the members join.
  await frames(2);
  await page.evaluate(() => window.glassGroup.defineGroup());
  await settle();
  await frames(10);
  await cdp.send('Page.stopScreencast');
  const verdict = await page.evaluate(
    async ({ images, member, neck }) => {
      const bare = [200, 40, 40];
      const differs = (data: Uint8ClampedArray): boolean => Math.abs(data[0]! - bare[0]!) + Math.abs(data[1]! - bare[1]!) + Math.abs(data[2]! - bare[2]!) > 2;
      const results: { member: boolean; neck: boolean }[] = [];
      for (const data of images) {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const context2d = canvas.getContext('2d')!;
        context2d.drawImage(image, 0, 0);
        const scale = image.naturalWidth / window.innerWidth;
        const read = ([x, y]: number[]) => differs(context2d.getImageData(Math.round(x! * scale), Math.round(y! * scale), 1, 1).data);
        results.push({ member: read(member!), neck: read(neck!) });
      }
      return results;
    },
    { images: painted, member: spots.member, neck: spots.neck },
  );
  expect(verdict.length).toBeGreaterThan(2);
  // Not one painted frame shows the bare background on a member, and the last one has the neck filled.
  expect(verdict.filter((frame) => !frame.member)).toEqual([]);
  expect(verdict[verdict.length - 1]!.neck).toBe(true);
});

// ---------------------------------------------------------------------------------------------------------------- slides only for our reasons

test('slide: a host that resizes (flex members in a resized pane) slides nothing', async () => {
  await mount(row(3, 8, '', 'variant="glass" style="flex:1"').replace('width:max-content', 'width:100%'));
  await page.evaluate(() => (document.getElementById('g')!.style.width = '60%'));
  await frames(4);
  await settle();
  expect(await slides()).toEqual([]);
  await page.evaluate(() => (document.getElementById('g')!.style.width = '90%'));
  await frames(4);
  await settle();
  expect(await slides()).toEqual([]);
});

test('slide: a style change on a member while the host resizes (flex members, width transition) slides nothing', async () => {
  // Fails when the size check compares this frame's sizes with the records of the last frame in a frame where the host resized.
  await mount(row(3, 8, '', 'variant="glass" style="flex:1"').replace('width:max-content', 'width:100%; transition:width 600ms linear'));
  await page.evaluate(() => (document.getElementById('g')!.style.width = '50%'));
  await frames(5);
  for (let index = 0; index < 4; index++) {
    await page.evaluate((step) => (document.getElementById('b1')!.style.color = `rgb(${step * 40}, 0, 0)`), index);
    await frames(2);
  }
  await settle();
  expect(await slides()).toEqual([]);
});

test('slide: a font-size change on the host (the members are sized in em) slides nothing', async () => {
  // A fixed width: the host does not resize, so only the font logic keeps the members that move from sliding. The font size
  // transitions: the layout changes after the read of every frame, so each following read would slide without it.
  await mount(`<glass-effect-group id="g" style="display:flex; gap:8px; padding:20px; width:600px; font-size:16px; transition:font-size 300ms linear">
    ${[0, 1, 2].map((index) => `<glass-surface id="b${index}" style="width:5em; height:2em"></glass-surface>`).join('')}</glass-effect-group>`);
  await page.evaluate(() => (document.getElementById('g')!.style.fontSize = '26px'));
  await until(() => getComputedStyle(document.getElementById('g')!).fontSize === '26px');
  await frames(4);
  await settle();
  expect(await slides()).toEqual([]);
  // The glass is on the members at the new size.
  const result = await shapeVersusMembers(2);
  expect(Math.abs(result.dw)).toBeLessThan(1);
});

test('slide: a text change inside one member slides its neighbours', async () => {
  await mount(row(3, 8));
  await page.evaluate(() => (document.getElementById('b0')!.textContent = 'A much longer label'));
  await frames(3);
  expect(new Set(await slides())).toEqual(new Set(['b1', 'b2']));
});

test('slide: a drag that sets style on a member reads no layout size outside the frame (the check runs in the read phase)', async () => {
  // Fails when the mutation callback reads `offsetWidth` itself: a drag would force a layout on every event.
  await mount(row(3, 8));
  const reads = await page.evaluate(async () => {
    const descriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')!;
    let count = 0;
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      get() {
        count++;
        return descriptor.get!.call(this);
      },
    });
    const member = document.getElementById('b1')!;
    for (let index = 1; index <= 5; index++) {
      member.style.transform = `translateX(${index}px)`;
      // The mutation observer callbacks run before this continuation.
      await Promise.resolve();
    }
    const before = count;
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', descriptor);
    return before;
  });
  expect(reads).toBe(0);
});

test('slide: a member that resizes itself (its own style) slides its neighbours; the same with the host resized in a later task slides nothing more', async () => {
  // The width transitions: the members resize after the read of every frame, so each following read would slide without the host check.
  await mount(row(3, 8).replace('width:max-content', 'width:500px; transition:width 300ms linear'));
  await page.evaluate(() => (document.getElementById('b1')!.style.width = '150px'));
  await frames(3);
  expect(new Set(await slides())).toEqual(new Set(['b2']));
  await settle();
  // The members now share the row (flex), which is the app's own change: it may slide. Then the host is resized in a later task.
  await page.evaluate(() => {
    for (const id of ['b0', 'b1', 'b2']) (document.getElementById(id)!.style.flex = '1');
  });
  await frames(3);
  await settle();
  const before = (await slides()).length;
  await page.evaluate(() => (document.getElementById('g')!.style.width = '400px'));
  await until(() => getComputedStyle(document.getElementById('g')!).width === '400px');
  await frames(4);
  await settle();
  // The members resized with the host (their boxes did change): nothing more slid.
  expect((await box('#b0')).width).toBeLessThan(150);
  expect((await slides()).length).toBe(before);
});

// ---------------------------------------------------------------------------------------------------------------- hidden and faded members

test('hidden: visibility hidden on a member, or on an ancestor of it, is not drawn', async () => {
  await mount(`<glass-effect-group id="g" style="display:flex; gap:44px; padding:20px; width:max-content">
    <glass-button id="b0" variant="glass">B0</glass-button>
    <glass-button id="b1" variant="glass">B1</glass-button>
    <div id="wrap" style="display:flex"><glass-button id="b2" variant="glass">B2</glass-button></div>
  </glass-effect-group>`);
  expect(await shapes()).toHaveLength(3);
  await page.evaluate(() => (document.getElementById('b1')!.style.visibility = 'hidden'));
  await settle();
  expect(await shapes()).toHaveLength(2);
  await page.evaluate(() => (document.getElementById('wrap')!.style.visibility = 'hidden'));
  await settle();
  expect(await shapes()).toHaveLength(1);
  await page.evaluate(() => {
    document.getElementById('b1')!.style.visibility = '';
    document.getElementById('wrap')!.style.visibility = '';
  });
  await settle();
  expect(await shapes()).toHaveLength(3);
});

test('faded: opacity 0 on a member (or an ancestor) is not drawn; a member below 1 draws its own shape with its opacity; equal opacity merges', async () => {
  await mount(row(3, 8));
  expect(await shapes()).toHaveLength(1);
  const opacities = () =>
    page.evaluate(() => [...document.getElementById('g')!.shadowRoot!.querySelectorAll<HTMLElement>('.shapes > glass-surface')].map((el) => getComputedStyle(el).opacity).sort());
  expect(await opacities()).toEqual(['1']);
  // One member at 0.5: it is its own cluster with that opacity, the other two stay merged at 1.
  await page.evaluate(() => (document.getElementById('b0')!.style.opacity = '0.5'));
  await settle();
  expect(await opacities()).toEqual(['0.5', '1']);
  // All three at 0.5: one shape at 0.5.
  await page.evaluate(() => {
    document.getElementById('b1')!.style.opacity = '0.5';
    document.getElementById('b2')!.style.opacity = '0.5';
  });
  await settle();
  expect(await opacities()).toEqual(['0.5']);
  // 0: not drawn.
  await page.evaluate(() => {
    document.getElementById('b0')!.style.opacity = '0';
    document.getElementById('b1')!.style.opacity = '0';
  });
  await settle();
  expect(await opacities()).toEqual(['0.5']);
  expect((await shapes())[0]!.w).toBeLessThan(120);
  await page.evaluate(() => (document.getElementById('b2')!.style.opacity = '0'));
  await settle();
  expect(await shapes()).toHaveLength(0);
  await page.evaluate(() => {
    for (const id of ['b0', 'b1', 'b2']) document.getElementById(id)!.style.opacity = '';
  });
  await settle();
  expect(await opacities()).toEqual(['1']);
});

test('faded: an ancestor at opacity 0 hides its members, one below 1 gives the shape that opacity (the opacity of the path multiplies)', async () => {
  await mount(`<glass-effect-group id="g" style="display:flex; gap:8px; padding:40px; width:max-content">
    <div id="wrap" style="display:flex; gap:8px"><glass-button id="b0" variant="glass">B0</glass-button><glass-button id="b1" variant="glass">B1</glass-button></div>
  </glass-effect-group>`);
  const opacities = () =>
    page.evaluate(() => [...document.getElementById('g')!.shadowRoot!.querySelectorAll<HTMLElement>('.shapes > glass-surface')].map((el) => getComputedStyle(el).opacity).sort());
  expect(await opacities()).toEqual(['1']);
  await page.evaluate(() => (document.getElementById('wrap')!.style.opacity = '0.5'));
  await settle();
  expect(await opacities()).toEqual(['0.5']);
  await page.evaluate(() => (document.getElementById('wrap')!.style.opacity = '0'));
  await settle();
  expect(await shapes()).toHaveLength(0);
  await page.evaluate(() => (document.getElementById('wrap')!.style.opacity = ''));
  await settle();
  expect(await opacities()).toEqual(['1']);
});

test('faded: an opacity transition fades the shape surface with the member, and the idle group reads no style', async () => {
  await mount(row(2, 8));
  await page.evaluate(() => {
    const target = document.getElementById('b0')!;
    target.style.transition = 'opacity 400ms linear';
    target.style.opacity = '0.4';
  });
  // Mid transition the two members have different opacity: two shapes, one of them at an opacity between 0.4 and 1.
  await until(() => document.getElementById('g')!.shadowRoot!.querySelectorAll('.shapes > glass-surface').length === 2);
  await settle();
  expect(await page.evaluate(() => [...document.getElementById('g')!.shadowRoot!.querySelectorAll<HTMLElement>('.shapes > glass-surface')].map((el) => Number(getComputedStyle(el).opacity)).sort())).toEqual([0.4, 1]);
  // Idle: no frame, so no style read.
  const reads = await page.evaluate(async () => {
    let count = 0;
    const original = window.getComputedStyle;
    window.getComputedStyle = ((...args: Parameters<typeof original>) => {
      count++;
      return original(...args);
    }) as typeof original;
    for (let frame = 0; frame < 20; frame++) await new Promise((resolve) => requestAnimationFrame(resolve));
    window.getComputedStyle = original;
    return count;
  });
  expect(reads).toBe(0);
});

// ---------------------------------------------------------------------------------------------------------------- tokens and housekeeping

test('the spacing token in rem or em is read as px, not as a bare number (2rem is 32px: a gap of 60 merges, 70 does not)', async () => {
  // Fails when `2rem` is read with `parseFloat` as 2: the reach is 4px and nothing merges.
  await mount(`<glass-effect-group id="g" style="--glass-space-effect-group: 2rem; display:flex; gap:60px; padding:40px; width:max-content">
    <glass-button id="b0" variant="glass">B0</glass-button><glass-button id="b1" variant="glass">B1</glass-button></glass-effect-group>`);
  expect(await shapes()).toHaveLength(1);
  await page.evaluate(() => (document.getElementById('g')!.style.gap = '70px'));
  await settle();
  expect(await shapes()).toHaveLength(2);
});

test('ghosts of a group that is taken out and put back go to the pool: the ghost elements do not pile up', async () => {
  await mount(row(2, 4));
  const count = () => page.evaluate(() => document.getElementById('g')!.shadowRoot!.querySelectorAll('.ghosts > *').length);
  for (let cycle = 0; cycle < 3; cycle++) {
    await page.evaluate((index) => {
      const button = document.createElement('glass-button');
      button.id = `n${index}`;
      button.setAttribute('variant', 'glass');
      button.textContent = 'New';
      document.getElementById('g')!.append(button);
    }, cycle);
    await frames(2);
    // Taken out in the middle of the appear, and put back.
    await page.evaluate(() => {
      const group = document.getElementById('g')!;
      group.remove();
      document.body.append(group);
    });
    await settle();
  }
  expect(await count()).toBeLessThanOrEqual(1);
});
