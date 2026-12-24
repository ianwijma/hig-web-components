// glass-pull-down-button, glass-pop-up-button, glass-context-menu and glass-edit-menu (S19): the G3 settings at the four resolution
// steps (component, <glass-config> area, configure(), default), and the live switch of the renderer css -> svg -> webgl -> css with the
// menu open. `editMenu` is global only: its steps are in tests/overlay/edit-menu-browser.test.ts.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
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
      lib: { entry: fileURLToPath(new URL('./menu-buttons-settings-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
  browser = await { chromium, webkit, firefox }[engineName].launch(
    engineName === 'chromium' ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {},
  );
}, 60_000);

afterAll(async () => {
  await browser?.close();
});

beforeEach(async () => {
  context = await browser.newContext({ viewport: { width: 1024, height: 768 } });
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

type Tag = 'glass-pull-down-button' | 'glass-pop-up-button' | 'glass-context-menu' | 'glass-edit-menu';

const BUTTONS: Tag[] = ['glass-pull-down-button', 'glass-pop-up-button'];
const TAGS: Tag[] = [...BUTTONS, 'glass-context-menu', 'glass-edit-menu'];

const ITEMS = '<glass-menu-item id="one">One</glass-menu-item><glass-menu-item id="two">Two</glass-menu-item>';
const RADIOS = '<glass-menu-item id="one" type="radio" value="1">One</glass-menu-item><glass-menu-item id="two" type="radio" value="2" checked>Two</glass-menu-item>';

/** The component with the id `subject`, inside a `<glass-config id="area">` that sets nothing until a test sets it. */
function markup(tag: Tag, attrs = ''): string {
  const at = 'position:absolute;left:300px;top:250px';
  const subject = {
    'glass-pull-down-button': `<glass-pull-down-button id="subject" variant="glass" style="${at}" ${attrs}>Sort<glass-menu slot="menu" id="menu" label="Sort">${ITEMS}</glass-menu></glass-pull-down-button>`,
    'glass-pop-up-button': `<glass-pop-up-button id="subject" variant="glass" style="${at}" ${attrs}>Fruit<glass-menu slot="menu" id="menu" label="Fruit">${RADIOS}</glass-menu></glass-pop-up-button>`,
    'glass-context-menu': `<div id="note" tabindex="0" style="${at};width:200px;height:100px">A note</div><glass-context-menu id="subject" for="note" label="Note" ${attrs}>${ITEMS}</glass-context-menu>`,
    'glass-edit-menu': `<textarea id="note" aria-label="Note" style="${at};width:300px;height:100px">hello world</textarea><glass-edit-menu id="subject" for="note" label="Edit" ${attrs}>${ITEMS}</glass-edit-menu>`,
  }[tag];
  return `<glass-config id="area"><div style="position:relative;block-size:700px;inline-size:900px">${subject}</div></glass-config>`;
}

/** Lit updates and two frames: the surfaces have drawn what the settings say. */
const settle = () =>
  page.evaluate(async () => {
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const all = () => [...document.querySelectorAll<HTMLElement & { updateComplete?: Promise<unknown> }>('*')];
    for (let round = 0; round < 2; round++) {
      await Promise.all(all().map((element) => element.updateComplete));
      await frame();
      await frame();
    }
  });

async function mount(tag: Tag, attrs = '') {
  await page.evaluate((html) => {
    window.glassMenuSettings.defineAll();
    document.documentElement.lang = 'en';
    document.body.innerHTML = html;
  }, markup(tag, attrs));
  await settle();
}

/** A menu component draws its surface only while it shows. */
async function openSubject(tag: Tag) {
  if (BUTTONS.includes(tag)) return;
  await page.evaluate(() => document.getElementById('subject')!.showPopover());
  await settle();
}

const configure = async (options: Record<string, unknown>) => {
  await page.evaluate((o) => window.glassMenuSettings.configure(o as never), options);
  await settle();
};

const attribute = async (id: 'area' | 'subject', name: string, value: string | null) => {
  await page.evaluate(
    ([i, n, v]) => {
      const element = document.getElementById(i!)!;
      if (v === null) element.removeAttribute(n!);
      else element.setAttribute(n!, v!);
    },
    [id, name, value] as const,
  );
  await settle();
};

/** What the subject resolved: its states, and the renderer and the blur of its glass surface. */
const read = () =>
  page.evaluate(() => {
    const subject = document.getElementById('subject')!;
    const state = (prefix: string, values: string[]) => values.filter((value) => subject.matches(`:state(${prefix}-${value})`)).join();
    const surface = subject.shadowRoot!.querySelector('glass-surface') as HTMLElement & { activeRenderer: string | null };
    const lens = surface.shadowRoot!.querySelector('.lens');
    const style = lens ? getComputedStyle(lens) : null;
    const filter = style ? style.backdropFilter || style.getPropertyValue('-webkit-backdrop-filter') : '';
    return {
      platform: state('platform', ['ios', 'macos']),
      controlSize: state('control-size', ['small', 'medium', 'large']),
      motion: state('motion', ['full', 'reduced', 'none']),
      renderer: surface.activeRenderer,
      blur: /blur\(([\d.]+px)\)/.exec(filter)?.[1] ?? '',
    };
  });

interface Steps {
  readonly setting: string;
  readonly attribute: string;
  readonly field: keyof Awaited<ReturnType<typeof read>>;
  /** What is read with nothing set. */
  readonly initial: string;
  /** The values set at configure(), the area and the component, and what each one reads as. */
  readonly global: [string, string];
  readonly area: [string, string];
  readonly own: [string, string];
}

const same = (value: string): [string, string] => [value, value];

const STEPS: Steps[] = [
  { setting: 'platform', attribute: 'platform', field: 'platform', initial: 'macos', global: same('ios'), area: same('macos'), own: same('ios') },
  { setting: 'controlSize', attribute: 'control-size', field: 'controlSize', initial: 'medium', global: same('small'), area: same('large'), own: same('small') },
  { setting: 'motion', attribute: 'motion', field: 'motion', initial: 'full', global: same('none'), area: same('reduced'), own: same('full') },
  { setting: 'glassLevel', attribute: 'glass-level', field: 'blur', initial: '20px', global: ['thin', '10px'], area: ['thick', '30px'], own: ['frosted', '40px'] },
  // Only Chromium has the svg renderer: the other engines draw css for it.
  ...(engineName === 'chromium'
    ? [{ setting: 'renderer', attribute: 'renderer', field: 'renderer', initial: 'css', global: same('svg'), area: same('css'), own: same('svg') } as Steps]
    : []),
];

for (const tag of TAGS) {
  describe(`${tag}: G3 settings in four steps`, () => {
    for (const step of STEPS) {
      test(`${step.setting}: the default, configure(), a glass-config area and the component`, async () => {
        await mount(tag);
        await openSubject(tag);
        const value = async () => (await read())[step.field];
        // Step 4, the default.
        expect(await value()).toBe(step.initial);
        // Step 3, the global setting.
        await configure({ [step.setting]: step.global[0] });
        expect(await value()).toBe(step.global[1]);
        // Step 2, the area beats the global setting.
        await attribute('area', step.attribute, step.area[0]);
        expect(await value()).toBe(step.area[1]);
        // Step 1, the component beats the area and the global setting.
        await attribute('subject', step.attribute, step.own[0]);
        expect(await value()).toBe(step.own[1]);
        // Back down, one step at a time.
        await attribute('subject', step.attribute, null);
        expect(await value()).toBe(step.area[1]);
        await attribute('area', step.attribute, null);
        expect(await value()).toBe(step.global[1]);
        await page.evaluate(() => window.glassMenuSettings.resetConfig());
        await settle();
        expect(await value()).toBe(step.initial);
      }, 30_000);
    }
  });
}

describe('glass-context-menu: the settings of the trigger in four steps', () => {
  const isOpen = () => page.evaluate(() => document.getElementById('subject')!.matches(':popover-open'));

  test('contextMenu: the default, configure(), a glass-config area and the component', async () => {
    await mount('glass-context-menu');
    /** `apple` protects the target against the touch callout and the selection. */
    const protectedTarget = () => page.evaluate(() => document.getElementById('note')!.style.userSelect === 'none');
    expect(await protectedTarget()).toBe(false);
    await configure({ contextMenu: 'apple' });
    expect(await protectedTarget()).toBe(true);
    await attribute('area', 'context-menu', 'browser');
    expect(await protectedTarget()).toBe(false);
    await attribute('subject', 'context-menu', 'apple');
    expect(await protectedTarget()).toBe(true);
    await attribute('subject', 'context-menu', null);
    await attribute('area', 'context-menu', null);
    await page.evaluate(() => window.glassMenuSettings.resetConfig());
    await settle();
    expect(await protectedTarget()).toBe(false);
  }, 30_000);

  /** Holds the pointer on the target until the menu opens. The time from the press to the open, in ms. */
  async function holdUntilOpen(): Promise<number> {
    await page.evaluate(() => {
      const w = window as unknown as { pressed: number; opened: number };
      document.getElementById('note')!.addEventListener('pointerdown', () => void (w.pressed = performance.now()), { once: true });
      document.getElementById('subject')!.addEventListener('beforetoggle', () => void (w.opened = performance.now()), { once: true });
    });
    await page.mouse.move(350, 290);
    await page.mouse.down();
    await page.waitForFunction(() => document.getElementById('subject')!.matches(':popover-open'), undefined, { polling: 'raf' });
    const elapsed = await page.evaluate(() => {
      const w = window as unknown as { pressed: number; opened: number };
      return w.opened - w.pressed;
    });
    await page.mouse.up();
    await page.evaluate(() => document.getElementById('subject')!.hidePopover());
    await settle();
    return elapsed;
  }

  test('longPressDuration: the default, configure(), a glass-config area and the component', async () => {
    await mount('glass-context-menu');
    await configure({ contextMenu: 'apple' });
    /** Each value is far from the next one, so a late timer of a busy machine cannot pass for another step. */
    const held = async (expected: number) => {
      const elapsed = await holdUntilOpen();
      expect(elapsed).toBeGreaterThan(expected - 30);
      expect(elapsed).toBeLessThan(expected + 290);
    };
    await held(500);
    await configure({ longPressDuration: 900 });
    await held(900);
    await attribute('area', 'long-press-duration', '200');
    await held(200);
    await attribute('subject', 'long-press-duration', '1300');
    await held(1300);
  }, 30_000);

  /** Presses on the target, moves `distance` px and holds longer than the long press. Whether the menu opened. */
  async function holdAndMove(distance: number): Promise<boolean> {
    await page.mouse.move(350, 290);
    await page.mouse.down();
    await page.mouse.move(350 + distance, 290);
    await page.waitForTimeout(800);
    const opened = await isOpen();
    await page.mouse.up();
    await page.evaluate(() => document.getElementById('subject')!.hidePopover());
    await settle();
    return opened;
  }

  test('longPressMovement: the default, configure(), a glass-config area and the component', async () => {
    await mount('glass-context-menu');
    await configure({ contextMenu: 'apple' });
    // Default 10.
    expect(await holdAndMove(7)).toBe(true);
    expect(await holdAndMove(20)).toBe(false);
    await configure({ longPressMovement: 40 });
    expect(await holdAndMove(20)).toBe(true);
    await attribute('area', 'long-press-movement', '4');
    expect(await holdAndMove(7)).toBe(false);
    await attribute('subject', 'long-press-movement', '80');
    expect(await holdAndMove(60)).toBe(true);
  }, 30_000);
});

describe('live renderer switch with the menu open', () => {
  /** Only Chromium has svg and the software WebGL 2 context: the other engines keep drawing css. */
  const RENDERERS = engineName === 'chromium' ? (['css', 'svg', 'webgl', 'css'] as const) : (['css', 'css'] as const);

  for (const tag of TAGS) {
    test(`${tag}: stays open with its focus and value, and the surfaces report the new renderer`, async () => {
      await page.evaluate(() => window.glassMenuSettings.useWebgl());
      await mount(tag, 'platform="ios"');
      const menuId = BUTTONS.includes(tag) ? 'menu' : 'subject';
      if (tag === 'glass-edit-menu') {
        await configure({ editMenu: 'apple' });
        await page.evaluate(() => {
          const note = document.getElementById('note') as HTMLTextAreaElement;
          note.focus();
          note.setSelectionRange(0, 5);
        });
        await page.keyboard.press('Shift+F10');
      } else if (tag === 'glass-context-menu') {
        await page.focus('#note');
        await page.keyboard.press('Shift+F10');
      } else {
        await page.focus('#subject');
        await page.keyboard.press('Enter');
      }
      await page.waitForFunction((id) => document.getElementById(id)!.matches(':popover-open') && !!document.activeElement?.closest(`#${id}`), menuId);
      // Off the first item (the pop-up button starts on its selected one), so that a reset of the focus shows. The bar is a row.
      await page.keyboard.press(tag === 'glass-edit-menu' ? 'ArrowRight' : tag === 'glass-pop-up-button' ? 'ArrowUp' : 'ArrowDown');
      await settle();

      const snapshot = () =>
        page.evaluate((id) => {
          const note = document.getElementById('note') as HTMLTextAreaElement | null;
          return {
            open: document.getElementById(id)!.matches(':popover-open'),
            focus: document.activeElement?.id,
            value: (document.getElementById('subject') as HTMLElement & { value?: string }).value ?? null,
            checked: [...document.querySelectorAll<HTMLElement & { checked?: boolean }>('glass-menu-item')].filter((item) => item.checked).map((item) => item.id),
            selection: note && 'selectionStart' in note ? [note.selectionStart, note.selectionEnd] : null,
          };
        }, menuId);
      const before = await snapshot();
      expect(before.open).toBe(true);
      expect(before.focus).toBe(tag === 'glass-pop-up-button' ? 'one' : 'two');
      if (tag === 'glass-pop-up-button') expect(before.value).toBe('2');
      if (tag === 'glass-edit-menu') expect(before.selection).toEqual([0, 5]);

      /** The glass surfaces on screen: of the open menu, and of the button. */
      const hosts = BUTTONS.includes(tag) ? ['subject', menuId] : [menuId];
      for (const renderer of RENDERERS) {
        await configure({ renderer });
        await page.waitForFunction(
          ([ids, name]) =>
            (ids as string[]).every((id) => {
              const surface = document.getElementById(id)!.shadowRoot!.querySelector('glass-surface') as HTMLElement & { activeRenderer: string | null };
              return surface.activeRenderer === name && (name !== 'webgl' || window.glassMenuSettings.getWebglSurfaceMode(surface as never) === 'gl');
            }),
          [hosts, renderer] as const,
        );
        expect(await snapshot()).toEqual(before);
      }
    }, 60_000);
  }
});
