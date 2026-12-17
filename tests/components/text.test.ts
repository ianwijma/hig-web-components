// glass-text (S03 part A): text styles per platform, text sizing, colour, contrast weight, line limit, axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import { TEXT_STYLES } from '../../packages/core/src/tokens/metrics';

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
      lib: { entry: fileURLToPath(new URL('./text-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassText.defineAll();
    document.body.innerHTML = m;
    await Promise.all(
      [...document.querySelectorAll('glass-text')].map((e) => (e as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete),
    );
  }, markup);
}

/** A computed style of the `part="base"` span of the first (or `index`th) glass-text. */
function baseStyle(property: string, index = 0): Promise<string> {
  return page.evaluate(
    ([p, i]) => getComputedStyle(document.querySelectorAll('glass-text')[i as number]!.shadowRoot!.querySelector('[part=base]')!).getPropertyValue(p as string),
    [property, index] as const,
  );
}

test('T1: every text style sets its token size, line height and weight per platform', async () => {
  for (const platform of ['ios', 'macos'] as const) {
    for (const style of TEXT_STYLES) {
      const metrics = style[platform];
      await mount(`<glass-text platform="${platform}" text-style="${style.name}">Text</glass-text>`);
      expect(await baseStyle('font-size')).toBe(`${metrics.size}px`);
      expect(await baseStyle('line-height')).toBe(`${metrics.lineHeight}px`);
      expect(Number(await baseStyle('font-weight'))).toBe(metrics.weight);
    }
  }
});

test('T1: the default style is body and emphasized uses the emphasized weight', async () => {
  await mount('<glass-text platform="ios">Text</glass-text><glass-text platform="ios" emphasized>Text</glass-text>');
  const body = TEXT_STYLES.find((style) => style.name === 'body')!;
  expect(await baseStyle('font-size')).toBe(`${body.ios.size}px`);
  expect(Number(await baseStyle('font-weight'))).toBe(body.ios.weight);
  expect(Number(await baseStyle('font-weight', 1))).toBe(body.ios.emphasizedWeight!);
});

test('T2: textSizing fixed keeps px, scalable follows the root font size, textScale scales both', async () => {
  await mount('<glass-text platform="ios">Text</glass-text>');
  await page.evaluate(() => (document.documentElement.style.fontSize = '32px'));
  // Scalable (default): 17 px at a 16 px root is 1.0625 rem, so a 32 px root doubles it.
  expect(await baseStyle('font-size')).toBe('34px');
  await page.evaluate(() => window.glassText.configure({ textSizing: 'fixed' }));
  expect(await baseStyle('font-size')).toBe('17px');
  await page.evaluate(() => window.glassText.configure({ textScale: 1.5 }));
  expect(await baseStyle('font-size')).toBe('25.5px');
  await page.evaluate(() => window.glassText.configure({ textSizing: 'scalable' }));
  expect(await baseStyle('font-size')).toBe('51px');
});

test('T3: without color the text inherits the colour of its container', async () => {
  await mount(`
    <div style="color: rgb(255, 0, 0)">
      <glass-text>Inherit</glass-text>
      <glass-text color="secondary">Secondary</glass-text>
      <glass-text style="--glass-text-color: rgb(0, 0, 255)">Custom</glass-text>
      <glass-text color="secondary" style="--glass-text-color: rgb(0, 0, 255)">Custom wins</glass-text>
    </div>`);
  expect(await baseStyle('color', 0)).toBe('rgb(255, 0, 0)');
  expect(await baseStyle('color', 1)).not.toBe('rgb(255, 0, 0)');
  expect(await baseStyle('color', 2)).toBe('rgb(0, 0, 255)');
  expect(await baseStyle('color', 3)).toBe('rgb(0, 0, 255)');
});

test('S03-s: text is selectable by default and `unselectable` turns selection off, also for slotted markup', async () => {
  await mount(
    '<p><glass-text>Alpha</glass-text></p><p><glass-text unselectable>Bravo <b>Charlie</b></glass-text></p>' +
      '<p><glass-text unselectable numeric>42</glass-text></p>',
  );
  // Double click selects a word where selecting is allowed.
  const selectedAfterDoubleClick = async (index: number, selector?: string) => {
    await page.evaluate(() => getSelection()!.removeAllRanges());
    const target = page.locator('glass-text').nth(index).locator(selector ?? ':scope');
    await target.dblclick();
    return page.evaluate(() => getSelection()!.toString().trim());
  };
  expect(await selectedAfterDoubleClick(0)).toBe('Alpha');
  expect(await selectedAfterDoubleClick(1)).toBe('');
  expect(await selectedAfterDoubleClick(1, 'b')).toBe('');
  expect(await selectedAfterDoubleClick(2)).toBe('');
  // The base carries the declaration (the slotted markup gets it by inheritance; its computed value stays `auto`, the used one is none).
  const computed = await page.evaluate(() => {
    const read = (index: number) => {
      const style = getComputedStyle(document.querySelectorAll('glass-text')[index]!.shadowRoot!.querySelector('[part=base]')!);
      return style.userSelect || (style as unknown as Record<string, string>).webkitUserSelect;
    };
    return { selectable: read(0), unselectable: read(1) };
  });
  expect(computed).toEqual({ selectable: 'auto', unselectable: 'none' });
  // The property reflects to the attribute.
  const state = await page.evaluate(async () => {
    const element = document.querySelectorAll('glass-text')[0] as HTMLElement & { unselectable: boolean; updateComplete: Promise<unknown> };
    element.unselectable = true;
    await element.updateComplete;
    return element.hasAttribute('unselectable');
  });
  expect(state).toBe(true);
});

test('T3: forced colours: text without color keeps the colour of its link, a label colour step is CanvasText', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount('<a href="#link"><glass-text>Link</glass-text></a><glass-text color="primary">Label</glass-text>');
  const look = await page.evaluate(() => {
    const colorOf = (element: Element) => getComputedStyle(element).color;
    const bases = [...document.querySelectorAll('glass-text')].map((text) => text.shadowRoot!.querySelector('[part=base]')!);
    const probe = document.createElement('span');
    probe.style.color = 'CanvasText';
    document.body.append(probe);
    const canvasText = colorOf(probe);
    probe.remove();
    return { link: colorOf(document.querySelector('a')!), inherited: colorOf(bases[0]!), label: colorOf(bases[1]!), canvasText };
  });
  expect(look.link).not.toBe(look.canvasText);
  expect(look.inherited).toBe(look.link);
  expect(look.label).toBe(look.canvasText);
});

test('T3: color steps map to the label colours', async () => {
  await mount(
    ['primary', 'secondary', 'tertiary', 'quaternary'].map((color) => `<glass-text color="${color}">Text</glass-text>`).join(''),
  );
  const colors = [await baseStyle('color', 0), await baseStyle('color', 1), await baseStyle('color', 2), await baseStyle('color', 3)];
  expect(new Set(colors).size).toBe(4);
});

test('T4: Increase Contrast uses the emphasized weight', async () => {
  await mount('<glass-text platform="macos">Text</glass-text>');
  expect(Number(await baseStyle('font-weight'))).toBe(400);
  await page.evaluate(async () => {
    window.glassText.configure({ contrast: 'more' });
    await (document.querySelector('glass-text') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
  });
  expect(Number(await baseStyle('font-weight'))).toBe(600);
});

test('T8: line-limit 1 shows an ellipsis, 2 clamps to two lines, none is not cut', async () => {
  const long = 'The quick brown fox jumps over the lazy dog and keeps running across the field';
  await mount(`
    <div style="inline-size: 120px">
      <glass-text platform="macos" line-limit="1">${long}</glass-text>
      <glass-text platform="macos" line-limit="2">${long}</glass-text>
      <glass-text platform="macos">${long}</glass-text>
    </div>`);
  const heights = await page.evaluate(() =>
    [...document.querySelectorAll('glass-text')].map((element) => element.getBoundingClientRect().height),
  );
  // macOS body line height is 16 px.
  expect(heights[0]).toBe(16);
  expect(heights[1]).toBe(32);
  expect(heights[2]!).toBeGreaterThan(32);
  expect(await baseStyle('text-overflow', 0)).toBe('ellipsis');
  expect(await baseStyle('text-overflow', 2)).toBe('clip');
});

test('T8: an invalid line-limit is ignored', async () => {
  await mount('<glass-text line-limit="0">Text</glass-text><glass-text line-limit="abc">Text</glass-text>');
  expect(await baseStyle('text-overflow', 0)).toBe('clip');
  expect(await baseStyle('text-overflow', 1)).toBe('clip');
});

test('the text stays in the light DOM and is part of the accessibility tree', async () => {
  await mount('<h1><glass-text text-style="large-title">Heading</glass-text></h1>');
  const snapshot = await page.locator('h1').ariaSnapshot();
  expect(snapshot).toContain('heading "Heading"');
  expect(await page.evaluate(() => document.querySelector('glass-text')!.textContent)).toBe('Heading');
});

test('properties set before the element is defined are applied on upgrade', async () => {
  await page.evaluate(() => {
    const element = document.createElement('glass-text') as HTMLElement & Record<string, unknown>;
    element.textContent = 'Early';
    element.setAttribute('platform', 'ios');
    // Not defined yet: these are plain own properties until the upgrade.
    element.textStyle = 'title-1';
    element.emphasized = true;
    element.lineLimit = 2;
    document.body.append(element);
    window.glassText.defineAll();
  });
  await page.evaluate(() => (document.querySelector('glass-text') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete);
  const title1 = TEXT_STYLES.find((style) => style.name === 'title-1')!;
  expect(await baseStyle('font-size')).toBe(`${title1.ios.size}px`);
  expect(Number(await baseStyle('font-weight'))).toBe(title1.ios.emphasizedWeight!);
  expect(await page.evaluate(() => document.querySelector('glass-text')!.getAttribute('text-style'))).toBe('title-1');
  expect(await baseStyle('-webkit-line-clamp')).toBe('2');
});

test('T9: axe is clean', async () => {
  await mount(`
    <main>
      <h1><glass-text text-style="large-title">Title</glass-text></h1>
      <p><glass-text color="primary" emphasized>Body text</glass-text></p>
    </main>`);
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'text test';
  });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});

// ---- numeric roll (spec 3.3, S03-a) ----

interface RollSnap {
  animating: boolean;
  overlays: number;
  down: boolean;
  cells: [string, string][];
  stills: string[];
  text: string;
  offset: number | null;
  oldOpacity: number | null;
  newOpacity: number | null;
  ariaHidden: string | null | undefined;
  animations: number;
}
type RollWindow = Window & { rollSnap: (index?: number) => RollSnap; rollFreeze: (index?: number, at?: number) => void };

/** Page helpers: a snapshot of the roll of one glass-text, and a way to freeze (and seek) its animation. */
const ROLL_HELPERS = `
window.rollSnap = (index = 0) => {
  const el = document.querySelectorAll('glass-text')[index];
  const root = el.shadowRoot;
  const overlay = root.querySelector('.overlay');
  const cells = overlay ? [...overlay.querySelectorAll('[part=digit]')] : [];
  const first = cells[0];
  return {
    animating: el.matches(':state(animating)'),
    overlays: root.querySelectorAll('.overlay').length,
    down: overlay ? overlay.classList.contains('down') : false,
    cells: cells.map((c) => [c.querySelector('.old').textContent, c.querySelector('.new').textContent]),
    stills: overlay ? [...overlay.children].filter((c) => !c.matches('[part=digit]')).map((c) => c.textContent) : [],
    text: el.textContent,
    offset: first ? first.querySelector('.new').getBoundingClientRect().top - first.getBoundingClientRect().top : null,
    oldOpacity: first ? Number(getComputedStyle(first.querySelector('.old')).opacity) : null,
    newOpacity: first ? Number(getComputedStyle(first.querySelector('.new')).opacity) : null,
    ariaHidden: overlay ? overlay.getAttribute('aria-hidden') : undefined,
    animations: root.getAnimations().filter((a) => a.effect && a.effect.target && a.effect.target.classList.contains('overlay')).length,
  };
};
window.rollFreeze = (index = 0, at) => {
  for (const animation of document.querySelectorAll('glass-text')[index].shadowRoot.getAnimations()) {
    animation.pause();
    if (at !== undefined) animation.currentTime = animation.effect.getComputedTiming().endTime * at;
  }
};
`;

const snap = (index = 0) => page.evaluate((i) => (window as unknown as RollWindow).rollSnap(i), index);
const freeze = (at?: number, index = 0) =>
  page.evaluate(([i, a]) => (window as unknown as RollWindow).rollFreeze(i as number, a as number | undefined), [index, at] as const);

async function mountNumeric(markup: string) {
  await mount(markup);
  await page.addScriptTag({ content: ROLL_HELPERS });
}

/** Changes the text of the first glass-text in the way a framework does, then waits one task (the observer has run). */
async function change(value: string, how: 'node' | 'data' = 'node', index = 0) {
  await page.evaluate(
    async ([v, h, i]) => {
      const el = document.querySelectorAll('glass-text')[i as number]!;
      if (h === 'data') (el.firstChild as Text).data = v as string;
      else el.textContent = v as string;
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
    [value, how, index] as const,
  );
}

test('T5: numeric uses tabular figures, a plain glass-text does not', async () => {
  await mountNumeric('<glass-text numeric>12</glass-text><glass-text>12</glass-text>');
  expect(await baseStyle('font-variant-numeric', 0)).toBe('tabular-nums');
  expect(await baseStyle('font-variant-numeric', 1)).toBe('normal');
});

test('T5: changed digits animate, unchanged digits do not, and the roll ends with only the text', async () => {
  await mountNumeric('<glass-text numeric>129</glass-text>');
  expect((await snap()).animating).toBe(false);
  await change('130');
  const rolling = await snap();
  expect(rolling.animating).toBe(true);
  // 129 -> 130: the 1 stays, the 2 and the 9 roll.
  expect(rolling.stills).toEqual(['1']);
  expect(rolling.cells).toEqual([
    ['2', '3'],
    ['9', '0'],
  ]);
  expect(rolling.ariaHidden).toBe('true');
  expect(rolling.down).toBe(false);
  await page.waitForFunction(() => !document.querySelector('glass-text')!.matches(':state(animating)'));
  const done = await snap();
  expect(done).toMatchObject({ animating: false, cells: [], stills: [], text: '130', animations: 0 });
});

test('T5: a smaller number rolls down, a larger one up, digits of any script count', async () => {
  await mountNumeric('<glass-text numeric>20</glass-text>');
  await change('19');
  expect((await snap()).down).toBe(true);
  await page.evaluate(() => (document.querySelector('glass-text')!.textContent = '٢٠'));
  await page.waitForFunction(() => !document.querySelector('glass-text')!.matches(':state(animating)'));
  await change('٢١');
  expect(await snap()).toMatchObject({ down: false, cells: [['٠', '١']] });
  await page.waitForFunction(() => !document.querySelector('glass-text')!.matches(':state(animating)'));
  await change('٢٠');
  expect((await snap()).down).toBe(true);
});

test('T5: a number that gets longer grows at the start, a shorter one loses the start', async () => {
  await mountNumeric('<glass-text numeric>99</glass-text>');
  await change('100');
  expect((await snap()).cells).toEqual([
    ['', '1'],
    ['9', '0'],
    ['9', '0'],
  ]);
  await page.waitForFunction(() => !document.querySelector('glass-text')!.matches(':state(animating)'));
  await change('5');
  expect((await snap()).cells).toEqual([
    ['1', ''],
    ['0', ''],
    ['0', '5'],
  ]);
});

test('T5: without numeric nothing animates and there is no overlay', async () => {
  await mountNumeric('<glass-text>12</glass-text>');
  await change('13');
  expect(await snap()).toMatchObject({ animating: false, overlays: 0, text: '13', animations: 0 });
});

test('T5: the roll is aria-hidden, the real text is clipped and read once as a whole, also during the roll', async () => {
  await mountNumeric('<main><h1>Counter</h1><p><glass-text numeric>12</glass-text></p></main>');
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'text test';
  });
  await change('13');
  await freeze(0.1);
  expect((await snap()).animating).toBe(true);
  const snapshot = await page.locator('p').ariaSnapshot();
  expect(snapshot).toContain('13');
  expect(snapshot).not.toContain('12');
  expect(snapshot.match(/13/g)).toHaveLength(1);
  // The text is clipped, not removed from the tree: no display none, no visibility hidden.
  const text = await page.evaluate(() => {
    const box = document.querySelector('glass-text')!.shadowRoot!.querySelector('.text')!;
    const style = getComputedStyle(box);
    return { display: style.display, visibility: style.visibility, clipPath: style.clipPath, overflow: style.overflow };
  });
  expect(text.display).not.toBe('none');
  expect(text.visibility).toBe('visible');
  expect(text.clipPath).not.toBe('none');
  // Measured: the clipped text has no size on screen and takes no room next to the overlay (no "1313").
  const boxes = await page.evaluate(() => {
    const host = document.querySelector('glass-text')!;
    const root = host.shadowRoot!;
    const text = root.querySelector('.text')!.getBoundingClientRect();
    return {
      host: host.getBoundingClientRect().width,
      overlay: root.querySelector('.overlay')!.getBoundingClientRect().width,
      textWidth: text.width,
      textHeight: text.height,
    };
  });
  expect(boxes.overlay).toBeGreaterThan(0);
  expect(boxes.host).toBeCloseTo(boxes.overlay, 0);
  expect(boxes.textWidth).toBe(0);
  expect(boxes.textHeight).toBe(0);
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});

test('T5: during the roll the selectable text is the new value once, and the overlay is hidden and cannot be selected', async () => {
  await mountNumeric('<p><glass-text numeric>12</glass-text></p>');
  await change('13');
  await freeze(0.1);
  const result = await page.evaluate(() => {
    const el = document.querySelector('glass-text')!;
    const overlay = el.shadowRoot!.querySelector('.overlay')!;
    const style = getComputedStyle(overlay);
    return {
      light: el.textContent,
      shadowText: Array.from(el.shadowRoot!.querySelectorAll('.text')).map((node) => node.textContent),
      ariaHidden: overlay.getAttribute('aria-hidden'),
      userSelect: style.userSelect || style.getPropertyValue('-webkit-user-select'),
    };
  });
  // A copy takes the light DOM (selection.toString() never includes shadow text): the new value, once.
  expect(result.light).toBe('13');
  expect(result.shadowText).toEqual(['']);
  expect(result.ariaHidden).toBe('true');
  expect(result.userSelect).toBe('none');
  // The accessible text is the new value once, not old plus new.
  const snapshot = await page.locator('p').ariaSnapshot();
  expect(snapshot.match(/1[23]/g)).toEqual(['13']);
});

test('T5: a live selection over the text makes the change instant', async () => {
  await mountNumeric('<p><glass-text numeric>12</glass-text></p>');
  // The selection reaches past the host, so it stays when the text node changes.
  await page.evaluate(() => getSelection()!.selectAllChildren(document.querySelector('p')!));
  await change('13', 'data');
  expect(await snap()).toMatchObject({ animating: false, text: '13', animations: 0, cells: [] });
  // A selection elsewhere does not stop it.
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<span id="other">other</span>');
    getSelection()!.selectAllChildren(document.getElementById('other')!);
  });
  await change('14');
  expect((await snap()).animating).toBe(true);
});

test('T5: an in-place edit of the same text node (Vue, React) and a replaced node both roll', async () => {
  await mountNumeric('<glass-text numeric>12</glass-text>');
  const node = await page.evaluate(() => document.querySelector('glass-text')!.firstChild!.nodeType);
  expect(node).toBe(3);
  await change('13', 'data');
  expect(await snap()).toMatchObject({ animating: true, cells: [['2', '3']], text: '13' });
  await page.waitForFunction(() => !document.querySelector('glass-text')!.matches(':state(animating)'));
  await change('14', 'node');
  expect(await snap()).toMatchObject({ animating: true, cells: [['3', '4']], text: '14' });
  await page.waitForFunction(() => !document.querySelector('glass-text')!.matches(':state(animating)'));
  // A nested element that gets new text is part of the light DOM subtree.
  await page.evaluate(() => (document.querySelector('glass-text')!.innerHTML = '<b>14</b>'));
  await page.waitForFunction(() => !document.querySelector('glass-text')!.matches(':state(animating)'));
  await page.evaluate(() => ((document.querySelector('glass-text b')!.firstChild as Text).data = '15'));
  await page.waitForFunction(() => document.querySelector('glass-text')!.matches(':state(animating)'));
  expect(await snap()).toMatchObject({ cells: [['4', '5']] });
});

test('T6: two changes in one task animate once, from the value on screen to the last one', async () => {
  await mountNumeric('<glass-text numeric>12</glass-text>');
  await page.evaluate(async () => {
    const el = document.querySelector('glass-text')!;
    el.textContent = '13';
    el.textContent = '14';
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(await snap()).toMatchObject({ animating: true, overlays: 1, cells: [['2', '4']], stills: ['1'], text: '14' });
  // A change that ends where it began does not roll at all.
  await page.waitForFunction(() => !document.querySelector('glass-text')!.matches(':state(animating)'));
  await page.evaluate(async () => {
    const el = document.querySelector('glass-text')!;
    el.textContent = '15';
    el.textContent = '14';
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(await snap()).toMatchObject({ animating: false, text: '14', cells: [] });
});

test('T6: ten changes in a row leave one overlay and the final value', async () => {
  await mountNumeric('<glass-text numeric>10</glass-text>');
  for (let value = 11; value <= 20; value += 1) {
    await change(String(value));
    const state = await snap();
    expect(state.overlays).toBe(1);
    expect(state.text).toBe(String(value));
    // Each change starts from what is on screen (the roll has not moved yet), so the first value stays the start.
    expect(state.animating).toBe(true);
  }
  await page.waitForFunction(() => !document.querySelector('glass-text')!.matches(':state(animating)'));
  expect(await snap()).toMatchObject({ overlays: 1, cells: [], stills: [], text: '20', animations: 0 });
  // The same ten in one task.
  await page.evaluate(async () => {
    const el = document.querySelector('glass-text')!;
    for (let value = 21; value <= 30; value += 1) el.textContent = String(value);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(await snap()).toMatchObject({ overlays: 1, cells: [['2', '3']], stills: ['0'], text: '30' });
});

test('T6: a change during a roll starts from the value on screen', async () => {
  await mountNumeric('<glass-text numeric>10</glass-text>');
  await change('50');
  await freeze(0.02);
  // Still at the start of the roll: 1 is on screen.
  await change('90');
  expect((await snap()).cells[0]).toEqual(['1', '9']);
  await freeze(0.95);
  // Far into the roll: the new character is on screen.
  await change('30');
  expect((await snap()).cells[0]).toEqual(['9', '3']);
});

test('T7: motion none changes the text at once, with no overlay and no animation', async () => {
  await mountNumeric('<glass-text numeric motion="none">12</glass-text>');
  // Checked in the microtask right after the observer: the overlay was never shown, not shown and removed again.
  const early = await page.evaluate(async () => {
    document.querySelector('glass-text')!.textContent = '13';
    await Promise.resolve();
    return (window as unknown as RollWindow).rollSnap();
  });
  expect(early).toMatchObject({ animating: false, cells: [], stills: [], text: '13', animations: 0 });
  await change('13');
  expect(await snap()).toMatchObject({ animating: false, cells: [], stills: [], text: '13', animations: 0 });
  // Also through the global setting.
  await page.evaluate(() => window.glassText.configure({ motion: 'none' }));
  await page.evaluate(() => document.querySelector('glass-text')!.removeAttribute('motion'));
  await change('14');
  expect(await snap()).toMatchObject({ animating: false, cells: [], text: '14', animations: 0 });
});

test('T7: Reduce Motion turns the roll into a cross-fade in place', async () => {
  await mountNumeric('<glass-text numeric motion="full">12</glass-text><glass-text numeric motion="reduced">12</glass-text>');
  await change('13', 'node', 0);
  await change('13', 'node', 1);
  await freeze(0.1, 0);
  await freeze(0.1, 1);
  const full = await snap(0);
  const reduced = await snap(1);
  expect(full.animating).toBe(true);
  expect(reduced.animating).toBe(true);
  // Full: the new digit is still below its cell. Reduced: it is in place and fades.
  expect(full.offset!).toBeGreaterThan(1);
  expect(reduced.offset!).toBe(0);
  expect(reduced.newOpacity!).toBeGreaterThan(0);
  expect(reduced.newOpacity!).toBeLessThan(1);
  expect(reduced.oldOpacity!).toBeGreaterThan(0);
  expect(reduced.oldOpacity!).toBeLessThan(1);
});

test('T7: Reduce Motion switched on mid-roll finishes as a fade, switched off it works from the next change', async () => {
  await mountNumeric('<glass-text numeric>12</glass-text>');
  await change('13');
  await freeze(0.1);
  expect((await snap()).offset!).toBeGreaterThan(1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => (window as unknown as RollWindow).rollSnap().offset === 0);
  expect((await snap()).animating).toBe(true);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => (document.querySelector('glass-text')!.textContent = '13'));
  await page.waitForFunction(() => !document.querySelector('glass-text')!.matches(':state(animating)'));
  await change('14');
  await freeze(0.1);
  expect((await snap()).offset!).toBeGreaterThan(1);
});

test('T7: the mode is latched per roll, switching Reduce Motion off mid-roll does not make a fade slide', async () => {
  await mountNumeric('<glass-text numeric>12</glass-text>');
  // A frozen roll never ends by itself: finish it, then wait for the overlay to go.
  const finish = async () => {
    await page.evaluate(() => document.querySelector('glass-text')!.shadowRoot!.getAnimations().forEach((a) => a.finish()));
    await page.waitForFunction(() => !document.querySelector('glass-text')!.matches(':state(animating)'));
  };
  const reducedState = (on: boolean) =>
    page.waitForFunction((want) => document.querySelector('glass-text')!.matches(':state(motion-reduced)') === want, on);
  // Started reduced, then switched off mid-roll: still a fade.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await reducedState(true);
  await change('13');
  await freeze(0.1);
  expect((await snap()).offset!).toBe(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await reducedState(false);
  await freeze(0.2);
  expect((await snap()).offset!).toBe(0);
  await finish();
  // Started full, switched on mid-roll (fade), then off again: stays a fade for this roll.
  await change('14');
  await freeze(0.1);
  expect((await snap()).offset!).toBeGreaterThan(1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => (window as unknown as RollWindow).rollSnap().offset === 0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await reducedState(false);
  await freeze(0.2);
  expect((await snap()).offset!).toBe(0);
  // The next change slides again.
  await finish();
  await change('15');
  await freeze(0.1);
  expect((await snap()).offset!).toBeGreaterThan(1);
});

test('numeric set before the element is defined, and set later, both work', async () => {
  await page.evaluate(() => {
    const element = document.createElement('glass-text') as HTMLElement & Record<string, unknown>;
    element.textContent = '12';
    element.numeric = true;
    document.body.append(element);
    window.glassText.defineAll();
  });
  await page.evaluate(() => (document.querySelector('glass-text') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete);
  await page.addScriptTag({ content: ROLL_HELPERS });
  expect(await page.evaluate(() => document.querySelector('glass-text')!.hasAttribute('numeric'))).toBe(true);
  await change('13');
  expect((await snap()).cells).toEqual([['2', '3']]);
  // Switched off, then on again with new text: no roll for the switch itself.
  await page.waitForFunction(() => !document.querySelector('glass-text')!.matches(':state(animating)'));
  await page.evaluate(async () => {
    const el = document.querySelector('glass-text') as HTMLElement & { numeric: boolean; updateComplete: Promise<unknown> };
    el.numeric = false;
    await el.updateComplete;
    el.textContent = '40';
    await new Promise((resolve) => setTimeout(resolve, 0));
    el.numeric = true;
    await el.updateComplete;
  });
  expect(await snap()).toMatchObject({ animating: false, text: '40' });
  await change('41');
  expect((await snap()).cells).toEqual([['0', '1']]);
});

test('the first text of an empty numeric glass-text appears without a roll', async () => {
  await mountNumeric('<glass-text numeric></glass-text>');
  await change('12');
  expect(await snap()).toMatchObject({ animating: false, text: '12' });
});

/** Left edges, relative to the wrapper: of every column of the overlay (in column order) and of every character of a resting text. */
const ORDER_HELPERS = `
window.overlayLefts = (index) => {
  const el = document.querySelectorAll('glass-text')[index];
  const base = el.parentElement.getBoundingClientRect().left;
  return [...el.shadowRoot.querySelector('.overlay').children].map((c) => c.getBoundingClientRect().left - base);
};
window.restingLefts = (index) => {
  const el = document.querySelectorAll('glass-text')[index];
  const base = el.parentElement.getBoundingClientRect().left;
  const node = el.firstChild;
  const range = document.createRange();
  const lefts = [];
  for (let i = 0; i < node.length; i += 1) {
    range.setStart(node, i);
    range.setEnd(node, i + 1);
    lefts.push(range.getBoundingClientRect().left - base);
  }
  return lefts;
};
`;

/** The order of the values, as the index of each one from left to right. */
const rankOf = (lefts: number[]) =>
  lefts.map((left) => lefts.filter((other) => other < left - 0.5).length);

/**
 * The roll shows the characters in the same left to right order as the resting text (only digits are in the cells,
 * so the signs, separators and currency around them show where they rest). Halfway through the roll the order and
 * the positions are compared with a second, resting glass-text that holds the new text.
 */
async function expectRollLikeResting(dir: 'ltr' | 'rtl', from: string, to: string) {
  await mountNumeric(
    `<div dir="${dir}" style="width:240px"><glass-text numeric>${from}</glass-text></div>` +
      `<div dir="${dir}" style="width:240px"><glass-text numeric>${to}</glass-text></div>`,
  );
  await page.addScriptTag({ content: ORDER_HELPERS });
  await change(to, 'node', 0);
  await freeze(0.5, 0);
  expect((await snap(0)).animating).toBe(true);
  const rolling = await page.evaluate(() => (window as unknown as { overlayLefts: (i: number) => number[] }).overlayLefts(0));
  const resting = await page.evaluate(() => (window as unknown as { restingLefts: (i: number) => number[] }).restingLefts(1));
  expect(rolling).toHaveLength(resting.length);
  expect(rankOf(rolling)).toEqual(rankOf(resting));
  for (const [index, left] of rolling.entries()) expect(Math.abs(left - resting[index]!)).toBeLessThan(4);
}

for (const [dir, from, to] of [
  ['ltr', '٢٣٤', '٢٥٤'],
  ['rtl', '٢٣٤', '٢٥٤'],
  ['rtl', '٢٠', '٢١'],
  ['rtl', '123', '124'],
  ['rtl', '$12', '$13'],
  ['rtl', '1,234.5', '1,234.6'],
  ['rtl', '12%', '13%'],
  ['ltr', '−5', '−6'],
  ['ltr', '$12', '$13'],
] as const) {
  test(`T5: the roll keeps the order of the resting text (${dir}, ${from} to ${to})`, async () => {
    await expectRollLikeResting(dir, from, to);
  });
}

/** Changes the text and counts the hidden measuring copies the element puts in its shadow root while it does. */
async function probesFor(dir: 'ltr' | 'rtl', from: string, to: string): Promise<number> {
  await mountNumeric(`<div dir="${dir}" style="width:240px"><glass-text numeric>${from}</glass-text></div>`);
  return page.evaluate(
    async ([next]) => {
      const el = document.querySelector('glass-text')!;
      const base = el.shadowRoot!.querySelector('.base')!;
      let probes = 0;
      const count = (records: MutationRecord[]) => {
        for (const record of records) for (const node of record.addedNodes) if ((node as HTMLElement).getAttribute?.('aria-hidden') === 'true' && (node as HTMLElement).style.visibility === 'hidden') probes += 1;
      };
      const observer = new MutationObserver(count);
      observer.observe(base, { childList: true });
      el.textContent = next as string;
      await new Promise((resolve) => setTimeout(resolve, 0));
      count(observer.takeRecords());
      observer.disconnect();
      return probes;
    },
    [to] as const,
  );
}

test('T5: left-to-right text without right-to-left characters rolls without a measuring copy', async () => {
  expect(await probesFor('ltr', '129', '130')).toBe(0);
});

test('T5: the measuring copy is used in right-to-left text and for right-to-left characters', async () => {
  expect(await probesFor('rtl', '129', '130')).toBeGreaterThan(0);
  expect(await probesFor('ltr', '٢٣٤', '٢٥٤')).toBeGreaterThan(0);
  expect(await probesFor('ltr', '12 ‫x‬', '13 ‫x‬')).toBeGreaterThan(0);
});

for (const [dir, from, to] of [
  // A leading sign rests on the other side in right to left text, and words in a right to left script reorder the numbers.
  ['rtl', '-5', '-6'],
  ['rtl', '12 من 15', '12 من 16'],
  ['ltr', '12 من 15', '12 من 16'],
] as const) {
  test(`T5: text that would show in another order while rolling changes at once (${dir}, ${from} to ${to})`, async () => {
    await mountNumeric(`<div dir="${dir}" style="width:240px"><glass-text numeric>${from}</glass-text></div>`);
    await change(to);
    expect(await snap()).toMatchObject({ animating: false, overlays: 1, text: to, animations: 0 });
  });
}
