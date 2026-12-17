// glass-kbd (S03 part K): key glyphs and words, order, spoken text, key-style at every level, keyNames, RTL, slot, axe.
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
      lib: { entry: fileURLToPath(new URL('./kbd-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
    window.glassKbd.defineAll();
    document.body.innerHTML = m;
    await Promise.all(
      [...document.querySelectorAll('glass-kbd')].map((e) => (e as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete),
    );
  }, markup);
}

async function settle() {
  await page.evaluate(() =>
    Promise.all([...document.querySelectorAll('glass-kbd')].map((e) => (e as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete)),
  );
}

/** The shown keys of the `index`th glass-kbd: each key's text, and the whole run's text. */
function shown(index = 0): Promise<{ keys: string[]; run: string }> {
  return page.evaluate((i) => {
    const root = document.querySelectorAll('glass-kbd')[i]!.shadowRoot!;
    return {
      keys: [...root.querySelectorAll('.run [part=key]')].map((key) => key.textContent ?? ''),
      run: root.querySelector('.run')!.textContent ?? '',
    };
  }, index);
}

/**
 * What `mod` is on this device, whatever the key style: Command on an Apple device, Control elsewhere (spec 7.2).
 * The style only decides how it is drawn: `glyph` on Apple keys, `word` on PC keys.
 */
async function modKey(): Promise<{ apple: boolean; glyph: string; word: string; spoken: string }> {
  const apple = await page.evaluate(() =>
    /mac|iphone|ipad|ipod/i.test((navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ?? navigator.platform),
  );
  return apple ? { apple, glyph: '⌘', word: 'Cmd', spoken: 'Command' } : { apple, glyph: '⌃', word: 'Ctrl', spoken: 'Control' };
}

function spoken(index = 0): Promise<string> {
  return page.evaluate((i) => document.querySelectorAll('glass-kbd')[i]!.shadowRoot!.querySelector('.spoken')!.textContent ?? '', index);
}

function isState(name: string, index = 0): Promise<boolean> {
  return page.evaluate(([n, i]) => document.querySelectorAll('glass-kbd')[i as number]!.matches(`:state(${n as string})`), [name, index] as const);
}

test('K1: mod is the device key (Command on Apple, Control elsewhere); the style only draws it', async () => {
  const mod = await modKey();
  await mount(`
    <glass-kbd keys="mod+shift+k" key-style="apple"></glass-kbd>
    <glass-kbd keys="mod+shift+k" key-style="pc"></glass-kbd>`);
  // Apple order is ⌃⌥⇧⌘: Control comes before Shift, Command after it.
  expect((await shown(0)).run).toBe(mod.apple ? '⇧⌘K' : '⌃⇧K');
  expect((await shown(0)).keys).toEqual(mod.apple ? ['⇧', '⌘', 'K'] : ['⌃', '⇧', 'K']);
  // PC order is Ctrl Alt Shift Win: Control comes before Shift, Command (Cmd) after it.
  expect((await shown(1)).run).toBe(mod.apple ? 'Shift+Cmd+K' : 'Ctrl+Shift+K');
  expect(await isState('apple-keys', 0)).toBe(true);
  expect(await isState('apple-keys', 1)).toBe(false);
});

test('K1: key-style auto follows the device', async () => {
  await mount('<glass-kbd keys="mod+k"></glass-kbd>');
  const apple = await page.evaluate(() => /mac|iphone|ipad|ipod/i.test((navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ?? navigator.platform));
  expect((await shown()).run).toBe(apple ? '⌘K' : 'Ctrl+K');
  expect(await isState('apple-keys')).toBe(apple);
});

test('K2: Apple order is ⌃⌥⇧⌘ and PC order is Ctrl Alt Shift Win, whatever the input order', async () => {
  await mount(`
    <glass-kbd keys="cmd+shift+alt+ctrl+k" key-style="apple"></glass-kbd>
    <glass-kbd keys="k+ctrl+cmd+option+shift" key-style="apple"></glass-kbd>
    <glass-kbd keys="shift+cmd+k+alt+ctrl" key-style="pc"></glass-kbd>`);
  expect((await shown(0)).run).toBe('⌃⌥⇧⌘K');
  expect((await shown(1)).run).toBe('⌃⌥⇧⌘K');
  const pc = (await shown(2)).run;
  expect(pc).toMatch(/^Ctrl\+Alt\+Shift\+(Win|Super)\+K$/);
});

test('K3: named keys map to glyphs on Apple and words on a PC', async () => {
  await mount(`
    <glass-kbd keys="enter+escape+tab+backspace+delete+space+up+down+left+right+home+end+pageup+pagedown+f5" key-style="apple"></glass-kbd>
    <glass-kbd keys="enter+escape+tab+backspace+delete+space+up+down+left+right+home+end+pageup+pagedown+f5" key-style="pc"></glass-kbd>`);
  expect((await shown(0)).keys).toEqual(['↩', '⎋', '⇥', '⌫', '⌦', 'Space', '↑', '↓', '←', '→', '↖', '↘', '⇞', '⇟', 'F5']);
  expect((await shown(1)).keys).toEqual(['Enter', 'Esc', 'Tab', 'Backspace', 'Del', 'Space', '↑', '↓', '←', '→', 'Home', 'End', 'PgUp', 'PgDn', 'F5']);
});

test('K4: the glyphs are hidden from assistive technology and the key names are read once', async () => {
  const mod = await modKey();
  await mount('<glass-kbd keys="mod+shift+k" key-style="apple"></glass-kbd>');
  expect(await spoken()).toBe(mod.apple ? 'Shift Command K' : 'Control Shift K');
  expect(await page.evaluate(() => document.querySelector('glass-kbd')!.shadowRoot!.querySelector('.run')!.getAttribute('aria-hidden'))).toBe('true');
  const snapshot = await page.locator('glass-kbd').ariaSnapshot();
  expect(snapshot).toContain(mod.apple ? 'Shift Command K' : 'Control Shift K');
  expect(snapshot).not.toContain('⇧');
  expect(snapshot.match(new RegExp(mod.spoken, 'g'))?.length).toBe(1);
  // Visually hidden: it takes no room, but it is still rendered (not display: none).
  const box = await page.evaluate(() => {
    const element = document.querySelector('glass-kbd')!.shadowRoot!.querySelector('.spoken')!;
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return { display: style.display, visibility: style.visibility, width: rect.width, height: rect.height };
  });
  expect(box.display).not.toBe('none');
  expect(box.visibility).toBe('visible');
  expect(box.width).toBeLessThanOrEqual(1);
  expect(box.height).toBeLessThanOrEqual(1);
});

test('K4: PC keys are spoken with the full names', async () => {
  await mount('<glass-kbd keys="ctrl+alt+delete" key-style="pc"></glass-kbd><glass-kbd keys="backspace+delete+up" key-style="apple"></glass-kbd>');
  expect(await spoken(0)).toBe('Control Alt Delete');
  expect(await spoken(1)).toBe('Delete Forward Delete Up Arrow');
});

test('keyNames replaces the spoken name and the PC word, not the Apple glyph', async () => {
  const mod = await modKey();
  await mount(`
    <glass-kbd keys="shift+mod+k" key-style="apple"></glass-kbd>
    <glass-kbd keys="shift+mod+k" key-style="pc"></glass-kbd>`);
  await page.evaluate(async () => {
    window.glassKbd.configure({ keyNames: { shift: 'Umschalt', control: 'Strg', command: 'Befehl' } });
  });
  await settle();
  // Apple keys: ⌃ ⇧ on a PC device, ⇧ ⌘ on an Apple device. PC keys: Strg before Umschalt, Befehl after it.
  expect(await spoken(0)).toBe(mod.apple ? 'Umschalt Befehl K' : 'Strg Umschalt K');
  expect((await shown(0)).run).toBe(mod.apple ? '⇧⌘K' : '⌃⇧K');
  expect(await spoken(1)).toBe(mod.apple ? 'Umschalt Befehl K' : 'Strg Umschalt K');
  expect((await shown(1)).run).toBe(mod.apple ? 'Umschalt+Befehl+K' : 'Strg+Umschalt+K');
  await page.evaluate(async () => window.glassKbd.resetConfig());
  await settle();
  expect(await spoken(0)).toBe(mod.apple ? 'Shift Command K' : 'Control Shift K');
  expect((await shown(1)).run).toBe(mod.apple ? 'Shift+Cmd+K' : 'Ctrl+Shift+K');
});

test('key-style: the attribute, <glass-config> and configure() all work, and the nearest wins', async () => {
  await mount(`
    <glass-kbd id="free" keys="mod+k"></glass-kbd>
    <glass-config key-style="apple"><glass-kbd id="area" keys="mod+k"></glass-kbd><glass-kbd id="own" keys="mod+k" key-style="pc"></glass-kbd></glass-config>`);
  const runs = () =>
    page.evaluate(() =>
      Object.fromEntries(
        ['free', 'area', 'own'].map((id) => [id, document.getElementById(id)!.shadowRoot!.querySelector('.run')!.textContent]),
      ),
    );
  const mod = await modKey();
  const appleRun = `${mod.glyph}K`;
  const pcRun = `${mod.word}+K`;
  const device = (await runs()).free!;
  // The area forces Apple glyphs, the element's own attribute beats the area.
  expect(await runs()).toEqual({ free: device, area: appleRun, own: pcRun });
  // configure() sets the global level: the free element follows it, the area and the attribute still win.
  await page.evaluate(() => window.glassKbd.configure({ keyStyle: 'apple' }));
  await settle();
  expect(await runs()).toEqual({ free: appleRun, area: appleRun, own: pcRun });
  await page.evaluate(() => window.glassKbd.configure({ keyStyle: 'pc' }));
  await settle();
  expect(await runs()).toEqual({ free: pcRun, area: appleRun, own: pcRun });
  // The attribute changes live.
  await page.evaluate(() => document.getElementById('own')!.setAttribute('key-style', 'apple'));
  await settle();
  expect((await runs()).own).toBe(appleRun);
  await page.evaluate(() => document.getElementById('area')!.setAttribute('key-style', 'pc'));
  await settle();
  expect((await runs()).area).toBe(pcRun);
});

test('K5: RTL keeps the key order left to right', async () => {
  await mount('<div dir="rtl"><glass-kbd keys="ctrl+alt+k" key-style="pc" variant="keycap"></glass-kbd></div>');
  const result = await page.evaluate(() => {
    const root = document.querySelector('glass-kbd')!.shadowRoot!;
    const run = root.querySelector('.run')!;
    const style = getComputedStyle(run);
    return {
      direction: style.direction,
      bidi: style.unicodeBidi,
      lefts: [...root.querySelectorAll('.run [part=key]')].map((key) => key.getBoundingClientRect().left),
      labels: [...root.querySelectorAll('.run [part=key]')].map((key) => key.textContent),
    };
  });
  expect(result.direction).toBe('ltr');
  expect(result.bidi).toBe('isolate');
  expect(result.labels).toEqual(['Ctrl', 'Alt', 'K']);
  expect(result.lefts[0]!).toBeLessThan(result.lefts[1]!);
  expect(result.lefts[1]!).toBeLessThan(result.lefts[2]!);
});

test('K6: without keys the slotted text shows, with keys it does not', async () => {
  await mount('<glass-kbd>Free text</glass-kbd>');
  const slotted = () =>
    page.evaluate(() => {
      const host = document.querySelector('glass-kbd') as HTMLElement & { keys?: string };
      const slot = host.shadowRoot!.querySelector('slot') as HTMLSlotElement | null;
      return { hasSlot: slot !== null, assigned: slot?.assignedNodes().length ?? 0, hasSpoken: host.shadowRoot!.querySelector('.spoken') !== null };
    });
  expect(await slotted()).toEqual({ hasSlot: true, assigned: 1, hasSpoken: false });
  expect(await page.locator('glass-kbd').ariaSnapshot()).toContain('Free text');
  await page.evaluate(() => document.querySelector('glass-kbd')!.setAttribute('keys', 'mod+k'));
  await settle();
  expect(await slotted()).toEqual({ hasSlot: false, assigned: 0, hasSpoken: true });
  await page.evaluate(() => document.querySelector('glass-kbd')!.removeAttribute('keys'));
  await settle();
  expect((await slotted()).hasSlot).toBe(true);
});

test('keycap: one box per key with the keycap radius per platform, border and minimum size', async () => {
  await mount(`
    <glass-kbd platform="ios" keys="shift+k" key-style="apple" variant="keycap"></glass-kbd>
    <glass-kbd platform="macos" keys="shift+k" key-style="apple" variant="keycap"></glass-kbd>
    <glass-kbd platform="macos" keys="shift+k" key-style="apple"></glass-kbd>`);
  const keyStyle = (index: number) =>
    page.evaluate((i) => {
      const key = document.querySelectorAll('glass-kbd')[i]!.shadowRoot!.querySelector('.run [part=key]')!;
      const style = getComputedStyle(key);
      return { radius: style.borderTopLeftRadius, border: style.borderTopWidth, background: style.backgroundColor, width: key.getBoundingClientRect().width, font: parseFloat(style.fontSize) };
    }, index);
  const ios = await keyStyle(0);
  const macos = await keyStyle(1);
  const plain = await keyStyle(2);
  expect(ios.radius).toBe('6px');
  expect(macos.radius).toBe('4px');
  expect(macos.border).not.toBe('0px');
  expect(macos.width).toBeGreaterThanOrEqual(macos.font * 1.6 - 0.5);
  expect(plain.radius).toBe('0px');
  expect(plain.border).toBe('0px');
  expect(await isState('keycap', 0)).toBe(true);
  expect(await isState('keycap', 2)).toBe(false);
});

test('keycap: Increase Contrast uses the stronger border colour', async () => {
  await mount('<glass-kbd keys="k" variant="keycap"></glass-kbd>');
  const border = () =>
    page.evaluate(() => getComputedStyle(document.querySelector('glass-kbd')!.shadowRoot!.querySelector('.run [part=key]')!).borderTopColor);
  const normal = await border();
  await page.evaluate(() => window.glassKbd.configure({ contrast: 'more' }));
  await settle();
  expect(await border()).not.toBe(normal);
  expect(await isState('more-contrast')).toBe(true);
});

test('text-style sets the font per platform, and without it the font is inherited', async () => {
  const callout = TEXT_STYLES.find((style) => style.name === 'callout')!;
  await mount(`
    <glass-kbd platform="ios" keys="k" text-style="callout"></glass-kbd>
    <glass-kbd platform="macos" keys="k" text-style="callout"></glass-kbd>
    <p style="font: 20px serif; letter-spacing: 3px"><glass-kbd keys="k"></glass-kbd></p>`);
  const base = (index: number) =>
    page.evaluate((i) => {
      const style = getComputedStyle(document.querySelectorAll('glass-kbd')[i]!.shadowRoot!.querySelector('[part=base]')!);
      return { size: style.fontSize, family: style.fontFamily, spacing: style.letterSpacing };
    }, index);
  expect((await base(0)).size).toBe(`${callout.ios.size}px`);
  expect((await base(1)).size).toBe(`${callout.macos.size}px`);
  const inherited = await base(2);
  expect(inherited.size).toBe('20px');
  expect(inherited.family).toContain('serif');
  expect(inherited.spacing).toBe('3px');
});

test('plain keeps the colour of its context', async () => {
  await mount('<div style="color: rgb(255, 0, 0)"><glass-kbd keys="mod+k"></glass-kbd></div>');
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('glass-kbd')!.shadowRoot!.querySelector('[part=base]')!).color)).toBe('rgb(255, 0, 0)');
});

for (const scheme of ['light', 'dark'] as const) {
  test(`keycap label is readable on its cap whatever colour it inherits (white on an accent fill, ${scheme})`, async () => {
    await page.emulateMedia({ colorScheme: scheme });
    await mount(
      '<div style="background: rgb(0, 122, 255); color: rgb(255, 255, 255)"><glass-kbd keys="mod+k" variant="keycap"></glass-kbd></div>' +
        '<div style="background: rgb(255, 255, 255); color: rgb(0, 0, 0)"><glass-kbd keys="mod+k" variant="keycap"></glass-kbd></div>',
    );
    const ratios = await page.evaluate(() => {
      // Resolves any CSS colour to rgb through a canvas, then the WCAG contrast ratio.
      const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
      const rgb = (css: string) => {
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = '#000';
        context.fillStyle = css;
        context.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data as unknown as number[];
        return { r: r!, g: g!, b: b!, a: a! };
      };
      const luminance = ({ r, g, b }: { r: number; g: number; b: number }) => {
        const channel = (value: number) => {
          const s = value / 255;
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
      };
      return [...document.querySelectorAll('glass-kbd')].map((kbd) => {
        const key = kbd.shadowRoot!.querySelector('.key')!;
        const style = getComputedStyle(key);
        const background = rgb(style.backgroundColor);
        const label = rgb(style.color);
        const [light, dark] = [luminance(background), luminance(label)].sort((a, b) => b - a);
        return { opaque: background.a === 255, ratio: (light! + 0.05) / (dark! + 0.05) };
      });
    });
    for (const { opaque, ratio } of ratios) {
      expect(opaque).toBe(true);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    }
  });
}

test('forced colours: plain keeps the colour of its link, a keycap label is CanvasText on a Canvas cap', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  await mount('<a href="#link"><glass-kbd keys="mod+k"></glass-kbd></a><glass-kbd keys="mod+k" variant="keycap"></glass-kbd>');
  const look = await page.evaluate(() => {
    const colorOf = (element: Element) => getComputedStyle(element).color;
    const kbds = [...document.querySelectorAll('glass-kbd')];
    const probe = document.createElement('span');
    probe.style.color = 'CanvasText';
    document.body.append(probe);
    const canvasText = colorOf(probe);
    probe.remove();
    return {
      link: colorOf(document.querySelector('a')!),
      plain: colorOf(kbds[0]!.shadowRoot!.querySelector('[part=base]')!),
      key: colorOf(kbds[1]!.shadowRoot!.querySelector('.key')!),
      canvasText,
    };
  });
  expect(look.link).not.toBe(look.canvasText);
  expect(look.plain).toBe(look.link);
  expect(look.key).toBe(look.canvasText);
});

test('properties set before the element is defined are applied on upgrade', async () => {
  await page.evaluate(() => {
    const element = document.createElement('glass-kbd') as HTMLElement & Record<string, unknown>;
    element.setAttribute('platform', 'ios');
    // Not defined yet: these are plain own properties until the upgrade, several in one task.
    element.keys = 'mod+shift+k';
    element.variant = 'keycap';
    element.textStyle = 'title-1';
    document.body.append(element);
    window.glassKbd.defineAll();
  });
  await settle();
  const title1 = TEXT_STYLES.find((style) => style.name === 'title-1')!;
  const attributes = await page.evaluate(() => {
    const element = document.querySelector('glass-kbd')!;
    return { keys: element.getAttribute('keys'), variant: element.getAttribute('variant'), textStyle: element.getAttribute('text-style') };
  });
  expect(attributes).toEqual({ keys: 'mod+shift+k', variant: 'keycap', textStyle: 'title-1' });
  expect((await shown()).keys.length).toBe(3);
  expect(await isState('keycap')).toBe(true);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('glass-kbd')!.shadowRoot!.querySelector('[part=base]')!).fontSize)).toBe(`${title1.ios.size}px`);
});

test('K7: axe is clean', async () => {
  await mount(`
    <main>
      <h1>Shortcuts</h1>
      <p>Save <glass-kbd keys="mod+s"></glass-kbd></p>
      <p>Find <glass-kbd keys="mod+shift+f" variant="keycap" key-style="apple"></glass-kbd></p>
      <p>Close <glass-kbd keys="ctrl+alt+delete" key-style="pc"></glass-kbd></p>
      <p>Free <glass-kbd>Hold space</glass-kbd></p>
    </main>`);
  await page.evaluate(() => {
    document.documentElement.lang = 'en';
    document.title = 'kbd test';
  });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
