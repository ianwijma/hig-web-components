// The member link of a glass surface (S01), in a real browser, with a fake group that records its calls.
// Chromium in test:browser; WebKit and Firefox through BROWSER (see ENGINES in glass.test.ts).
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, type BrowserType, chromium, firefox, type Page, webkit } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GroupCall } from './group-link-fixture';

const BROWSER_TYPES: Record<string, BrowserType> = { chromium, firefox, webkit };
const ENGINE_NAME = process.env.BROWSER ?? 'chromium';
if (!BROWSER_TYPES[ENGINE_NAME]) throw new Error(`Unknown BROWSER "${ENGINE_NAME}". Use chromium, firefox or webkit.`);
const ENGINES: [string, BrowserType][] = [[ENGINE_NAME, BROWSER_TYPES[ENGINE_NAME]!]];

let code: string;

beforeAll(async () => {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL('./group-link-fixture.ts', import.meta.url)), formats: ['iife'], name: 'groupLinkFixture' },
    },
  });
  const bundle = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  code = bundle.output.find((chunk) => chunk.type === 'chunk')!.code;
});

/** What the calls of a fake group look like to a test: no elements, so they can cross the page boundary. */
interface Recorded {
  type: GroupCall['type'];
  id: string;
  path?: string[];
}

for (const [engine, type] of ENGINES) {
  describe(engine, () => {
    let browser: Browser;
    let page: Page;

    beforeAll(async () => {
      browser = await type.launch();
    });

    afterAll(async () => {
      await browser?.close();
    });

    beforeEach(async () => {
      page = await browser.newPage();
      await page.addInitScript(() => {
        (window as unknown as { __frames: (count: number) => Promise<void> }).__frames = (count: number) =>
          new Promise<void>((resolve) => {
            const step = () => (count-- <= 0 ? resolve() : requestAnimationFrame(step));
            step();
          });
      });
      await page.goto('about:blank');
      await page.addScriptTag({ content: code });
    });

    afterEach(async () => {
      await page.close();
    });

    /** Defines the elements, puts markup on the page and waits until every surface rendered. */
    async function mount(markup: string): Promise<void> {
      await page.evaluate(async (html) => {
        window.groupLinkTest.define();
        document.body.innerHTML = html;
        const all = (root: ParentNode): Element[] => [...root.querySelectorAll('*')].flatMap((el) => [el, ...(el.shadowRoot ? all(el.shadowRoot) : [])]);
        await Promise.all(all(document).map((el) => (el as { updateComplete?: Promise<unknown> }).updateComplete));
        await (window as unknown as { __frames: (count: number) => Promise<void> }).__frames(3);
      }, markup);
    }

    const frames = (count = 3) => page.evaluate((n) => (window as unknown as { __frames: (count: number) => Promise<void> }).__frames(n), count);

    /** The calls the group `selector` recorded, as `{ type, id, path }` (`id` is the host's id, or its tag name). */
    const calls = (selector = 'glass-fake-group'): Promise<Recorded[]> =>
      page.evaluate((sel) => {
        const group = document.querySelector(sel) as unknown as { calls: GroupCall[] };
        return group.calls.map((call) => ({ type: call.type, id: call.host.id || call.host.localName, path: call.path }));
      }, selector);

    const SIZE = 'display:block;inline-size:120px;block-size:40px';

    test('a direct child glass-surface is adopted, path is [surface]', async () => {
      await mount(`<glass-fake-group><glass-surface id="a" style="${SIZE}"></glass-surface></glass-fake-group>`);
      expect(await calls()).toEqual([{ type: 'adopt', id: 'a', path: ['glass-surface#a'] }]);
    });

    test('a surface in the shadow root of a custom element is adopted, path holds the inner elements and the shadow host', async () => {
      await mount('<glass-fake-group><glass-link-host-test id="h"></glass-link-host-test></glass-fake-group>');
      expect(await calls()).toEqual([{ type: 'adopt', id: 'inner', path: ['glass-surface#inner', 'div#wrap', 'glass-link-host-test#h'] }]);
    });

    test('the surface of a glass-button (variant glass) is adopted, path ends at the button', async () => {
      await mount('<glass-fake-group><glass-button id="b" variant="glass">Cut</glass-button></glass-fake-group>');
      const recorded = await calls();
      expect(recorded).toHaveLength(1);
      expect(recorded[0]!.type).toBe('adopt');
      expect(recorded[0]!.path![0]).toBe('glass-surface');
      expect(recorded[0]!.path!.at(-1)).toBe('glass-button#b');
      expect(recorded[0]!.path!.length).toBeGreaterThan(2);
    });

    /** The calls of the fake group inside the shadow root of `#h`. */
    const slotCalls = (): Promise<Recorded[]> =>
      page.evaluate(() => {
        const group = document.getElementById('h')!.shadowRoot!.getElementById('sg') as unknown as { calls: GroupCall[] };
        return group.calls.map((call) => ({ type: call.type, id: call.host.id || call.host.localName, path: call.path }));
      });

    test('a slotted member (light DOM of a component that renders the group around a slot) is adopted: the path goes through the slot', async () => {
      // Fails when the walk only follows parentNode and the shadow host: the surface never finds the group.
      await mount('<glass-link-slot-test id="h"><glass-surface id="a" style="display:block;inline-size:120px;block-size:40px"></glass-surface></glass-link-slot-test>');
      expect(await slotCalls()).toEqual([{ type: 'adopt', id: 'a', path: ['glass-surface#a', 'slot', 'div#row'] }]);
    });

    test('a slotted member in a nested slot (a component in the slot with a slot of its own) is adopted, path through both slots', async () => {
      await mount(
        `<glass-link-slot-test id="h"><glass-link-wrap-test id="x"><glass-surface id="a" style="${SIZE}"></glass-surface></glass-link-wrap-test></glass-link-slot-test>`,
      );
      expect(await slotCalls()).toEqual([{ type: 'adopt', id: 'a', path: ['glass-surface#a', 'slot', 'span#w', 'glass-link-wrap-test#x', 'slot', 'div#row'] }]);
    });

    test('a slot reassigned outside the group is not a member of it (no adopt), and a member the slot name moves back in is adopted', async () => {
      await mount(`<glass-link-slot-test id="h"><glass-surface id="a" slot="out" style="${SIZE}"></glass-surface></glass-link-slot-test>`);
      expect(await slotCalls()).toEqual([]);
      // Reassigned into the group's slot: the group hears the slotchange and looks again. The fake group does not, so the surface is
      // asked to look again by the same switch the real group uses.
      await page.evaluate(() => {
        const surface = document.getElementById('a') as HTMLElement & Record<symbol, boolean>;
        surface.removeAttribute('slot');
        // What the real group does on slotchange (see effect-group.test.ts for the group itself).
        surface[window.groupLinkTest.GROUP_OPT_OUT] = true;
        surface[window.groupLinkTest.GROUP_OPT_OUT] = false;
      });
      expect(await slotCalls()).toEqual([{ type: 'adopt', id: 'a', path: ['glass-surface#a', 'slot', 'div#row'] }]);
    });

    test('the nearest group wins', async () => {
      await mount(
        `<glass-fake-group id="outer"><glass-fake-group id="inner"><glass-surface id="a" style="${SIZE}"></glass-surface></glass-fake-group></glass-fake-group>`,
      );
      expect(await calls('#outer')).toEqual([]);
      expect(await calls('#inner')).toEqual([{ type: 'adopt', id: 'a', path: ['glass-surface#a'] }]);
    });

    test('a surface inside another surface, a [popover] or a dialog is not adopted', async () => {
      await mount(
        `<glass-fake-group>
          <glass-surface id="outer" style="${SIZE}"><glass-surface id="nested" style="${SIZE}"></glass-surface></glass-surface>
          <div popover id="pop"><glass-surface id="inpop" style="${SIZE}"></glass-surface></div>
          <dialog id="dlg"><glass-surface id="indlg" style="${SIZE}"></glass-surface></dialog>
        </glass-fake-group>`,
      );
      // Only the outer surface joins: glass over glass stays separate, overlays never merge.
      expect((await calls()).map((call) => call.id)).toEqual(['outer']);
    });

    test('the lens of a pressed switch is not adopted', async () => {
      await mount('<glass-fake-group><glass-switch id="s" style="display:inline-block">Wi-Fi</glass-switch></glass-fake-group>');
      const box = (await page.locator('glass-switch').boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.waitForFunction(() => document.querySelector('glass-switch')!.shadowRoot!.querySelector('glass-surface') !== null);
      await frames();
      await page.mouse.up();
      expect(await calls()).toEqual([]);
    });

    test('opting out after adoption releases, opting back in adopts again', async () => {
      await mount(`<glass-fake-group><glass-surface id="a" style="${SIZE}"></glass-surface></glass-fake-group>`);
      await page.evaluate(() => window.groupLinkTest.setOptOut(document.querySelector('glass-surface') as never, true));
      await page.evaluate(() => window.groupLinkTest.setOptOut(document.querySelector('glass-surface') as never, false));
      expect((await calls()).map((call) => call.type)).toEqual(['adopt', 'release', 'adopt']);
    });

    test('a surface with a shape never joins a group', async () => {
      await mount(`<glass-fake-group><glass-surface id="a" style="${SIZE}"></glass-surface></glass-fake-group>`);
      await page.evaluate(() => {
        const surface = document.querySelector('glass-surface') as unknown as Record<symbol, unknown>;
        surface[window.groupLinkTest.GROUP_SHAPE] = { rects: [{ x: 0, y: 0, w: 120, h: 40, r: 20 }], k: 16, key: 'x' };
      });
      expect((await calls()).map((call) => call.type)).toEqual(['adopt', 'release']);
    });

    test('removing the surface releases, inserting it again adopts', async () => {
      await mount(`<glass-fake-group><glass-surface id="a" style="${SIZE}"></glass-surface></glass-fake-group>`);
      await page.evaluate(() => {
        const surface = document.querySelector('glass-surface')!;
        const group = surface.parentElement!;
        surface.remove();
        group.append(surface);
      });
      expect((await calls()).map((call) => call.type)).toEqual(['adopt', 'release', 'adopt']);
    });

    /** Which renderer the surface of `selector` uses and its layer classes. */
    const state = (selector: string) =>
      page.evaluate((sel) => {
        const surface = document.querySelector(sel) as unknown as { activeRenderer: string | null; shadowRoot: ShadowRoot };
        const layer = surface.shadowRoot.querySelector('.layer')!;
        return { renderer: surface.activeRenderer, member: layer.classList.contains('member') };
      }, selector);

    const glowOpacity = (selector: string) =>
      page.evaluate((sel) => {
        const surface = document.querySelector(sel)!;
        return Number(getComputedStyle(surface.shadowRoot!.querySelector('.glow')!).opacity);
      }, selector);

    for (const wanted of ['svg', 'webgl']) {
      test(`setGrouped draws with css whatever renderer="${wanted}" says, and back`, async () => {
        await mount(`<glass-fake-group><glass-surface id="a" renderer="${wanted}" style="${SIZE}"></glass-surface></glass-fake-group>`);
        const own = (await state('#a')).renderer;
        await page.evaluate(() => (document.querySelector('glass-fake-group') as never as { members: Map<Element, { setGrouped(g: boolean): void }> }).members.get(document.querySelector('#a')!)!.setGrouped(true));
        await frames();
        expect(await state('#a')).toEqual({ renderer: 'css', member: true });
        // A member still shows its press glow.
        await page.evaluate(() => ((document.querySelector('#a') as HTMLElement & { pressed: boolean }).pressed = true));
        await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('#a')!.shadowRoot!.querySelector('.glow')!).opacity) > 0.9);
        expect(await glowOpacity('#a')).toBeGreaterThan(0.9);
        await page.evaluate(() => (document.querySelector('glass-fake-group') as never as { members: Map<Element, { setGrouped(g: boolean): void }> }).members.get(document.querySelector('#a')!)!.setGrouped(false));
        await frames();
        expect(await state('#a')).toEqual({ renderer: own, member: false });
      });
    }

    test('focus and pressed on a member glass-button survive both switches', async () => {
      await mount('<glass-fake-group><glass-button id="b" variant="glass" renderer="svg">Cut</glass-button></glass-fake-group>');
      const setGrouped = (grouped: boolean) =>
        page.evaluate((value) => {
          const group = document.querySelector('glass-fake-group') as never as { members: Map<Element, { setGrouped(g: boolean): void }> };
          for (const member of group.members.values()) member.setGrouped(value);
        }, grouped);
      const alive = () =>
        page.evaluate(() => {
          const button = document.querySelector('#b') as HTMLElement;
          const surface = button.shadowRoot!.querySelector('glass-surface') as HTMLElement & { pressed: boolean };
          return { focused: document.activeElement === button, pressed: button.matches(':state(pressed)'), surfacePressed: surface.pressed };
        });
      await page.evaluate(() => (document.querySelector('#b') as HTMLElement).focus());
      const box = (await page.locator('#b').boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await frames();
      expect(await alive()).toEqual({ focused: true, pressed: true, surfacePressed: true });
      await setGrouped(true);
      await frames();
      expect(await alive()).toEqual({ focused: true, pressed: true, surfacePressed: true });
      await setGrouped(false);
      await frames();
      expect(await alive()).toEqual({ focused: true, pressed: true, surfacePressed: true });
      await page.mouse.up();
    });

    test('GROUP_CHANGED fires on pressed on and off and on a level change, not on a frame with no change', async () => {
      await mount(`<glass-fake-group><glass-surface id="a" style="${SIZE}"></glass-surface></glass-fake-group>`);
      await frames(5);
      expect((await calls()).map((call) => call.type)).toEqual(['adopt']);
      await page.evaluate(() => ((document.querySelector('#a') as HTMLElement & { pressed: boolean }).pressed = true));
      await frames();
      await page.evaluate(() => ((document.querySelector('#a') as HTMLElement & { pressed: boolean }).pressed = false));
      await frames();
      expect((await calls()).map((call) => call.type)).toEqual(['adopt', 'changed', 'changed']);
      await page.evaluate(() => document.querySelector('#a')!.setAttribute('glass-level', 'thin'));
      await frames();
      expect((await calls()).map((call) => call.type)).toEqual(['adopt', 'changed', 'changed', 'changed']);
      await frames(5);
      expect(await calls()).toHaveLength(4);
    });

    test('memberInfo matches the attributes', async () => {
      await mount(
        `<glass-fake-group>
          <glass-surface id="cap" style="${SIZE}" glass-level="thick" tint="red" renderer="svg"></glass-surface>
          <glass-surface id="num" style="${SIZE}" radius="8"></glass-surface>
        </glass-fake-group>`,
      );
      const info = await page.evaluate(() => {
        const group = document.querySelector('glass-fake-group') as never as { members: Map<HTMLElement, { memberInfo(): Record<string, unknown> }> };
        return Object.fromEntries([...group.members].map(([host, member]) => [host.id, member.memberInfo()]));
      });
      expect(info.cap).toMatchObject({ radius: 20, level: 'thick', tint: 'red', renderer: 'svg' });
      expect(info.num).toMatchObject({ radius: 8, tint: null, dark: false });
      // No setting anywhere: the default renderer.
      expect(info.num!.renderer).toBe('css');
    });

    test('without a group no frame is pending after settle', async () => {
      await mount(
        `<glass-surface id="a" style="${SIZE}"></glass-surface>
         <glass-button variant="glass">Cut</glass-button>
         <glass-switch>Wi-Fi</glass-switch>`,
      );
      await new Promise((resolve) => setTimeout(resolve, 250));
      expect(await page.evaluate(() => window.groupLinkTest.pendingFrameClients())).toBe(0);
    });
  });
}
