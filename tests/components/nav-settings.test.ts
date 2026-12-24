// The G3 settings of the navigation bar and stack (S33) at the four steps (default, configure(), <glass-config> area, component), the
// live switch of the renderer with the title collapsed, and the touch target of the back button.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { expect } from 'bun:test';
import { engineName, navHarness } from './nav-harness';

const { test, mount, settle, page, errors } = navHarness();

const LINES = '<div style="block-size: 1500px">Lines</div>';
const BAR = `<glass-config id="area"><section id="screen" aria-label="Screen" tabindex="0" style="overflow: auto; block-size: 300px">
  <glass-nav-bar id="subject" heading="Inbox" large-title back-button="visible"></glass-nav-bar>${LINES}</section></glass-config>`;
const STACK = `<glass-config id="area"><glass-nav-stack id="subject" path="home list" style="inline-size: 400px; block-size: 300px">
  <section data-screen="home" aria-label="Home"><glass-nav-bar heading="Home"></glass-nav-bar></section>
  <section id="list" data-screen="list" aria-label="List"><glass-nav-bar heading="List"></glass-nav-bar></section></glass-nav-stack></glass-config>`;

const configure = async (options: Record<string, unknown>) => {
  await page().evaluate((to) => window.glassNavigation.configure(to as never), options);
  await settle();
};
const attribute = async (id: string, name: string, value: string) => {
  await page().evaluate(([target, key, to]) => document.getElementById(target!)!.setAttribute(key!, to!), [id, name, value]);
  await settle();
};

/** Runs `read` with nothing set, then with each step set on top of the last one. */
async function fourSteps(setting: string, name: string, read: () => Promise<string>, values: { initial: string; global: string; area: string; own: string }) {
  expect(await read()).toBe(values.initial);
  await configure({ [setting]: values.global });
  expect(await read()).toBe(values.global);
  await attribute('area', name, values.area);
  expect(await read()).toBe(values.area);
  await attribute('subject', name, values.own);
  expect(await read()).toBe(values.own);
}

const state = (prefix: string, names: string[]) =>
  page().evaluate(([p, list]) => (list as string[]).filter((name) => document.getElementById('subject')!.matches(`:state(${p}-${name})`)).join(), [prefix, names] as const);

/** The glass level the back button resolved. */
const level = () =>
  page().evaluate(() => {
    const back = document.getElementById('subject')!.shadowRoot!.querySelector('.back')!;
    return ['frosted', 'thick', 'regular', 'thin', 'clear'].filter((name) => back.matches(`:state(glass-level-${name})`)).join();
  });

/** The renderer that draws the back button: the bar is a glass group, so one of the shapes of the bar does. */
const drawnBy = () =>
  page().evaluate(() => {
    const shape = [...document.getElementById('subject')!.shadowRoot!.querySelectorAll('.shapes > glass-surface')].find((surface) => surface.getBoundingClientRect().width > 0);
    return (shape as unknown as { activeRenderer: string } | undefined)?.activeRenderer ?? 'none';
  });

test('bar: platform, motion and control-size at the four steps', async () => {
  await mount(BAR);
  await fourSteps('platform', 'platform', () => state('platform', ['ios', 'macos']), { initial: 'macos', global: 'ios', area: 'macos', own: 'ios' });
  await fourSteps('motion', 'motion', () => state('motion', ['full', 'reduced', 'none']), { initial: 'full', global: 'none', area: 'reduced', own: 'full' });
  await fourSteps('controlSize', 'control-size', () => state('control-size', ['small', 'medium', 'large']), { initial: 'medium', global: 'small', area: 'large', own: 'small' });
});

test('bar: the glass level reaches the back button at the four steps', async () => {
  await mount(BAR);
  await fourSteps('glassLevel', 'glass-level', level, { initial: 'regular', global: 'thin', area: 'frosted', own: 'thick' });
});

test('bar: the renderer reaches the back button at the four steps', async () => {
  // Only Chromium has the svg renderer: the other engines draw css for it.
  if (engineName !== 'chromium') return;
  await mount(BAR);
  await fourSteps('renderer', 'renderer', drawnBy, { initial: 'css', global: 'svg', area: 'css', own: 'svg' });
});

test('bar: a live switch of the renderer keeps the collapsed title, and each renderer really draws', async () => {
  await page().evaluate(() => window.glassNavigation.useWebgl());
  await mount(BAR.replace('large-title', 'large-title platform="ios"'));
  await page().evaluate(() => (document.getElementById('screen')!.scrollTop = 200));
  await page().waitForFunction(() => document.getElementById('subject')!.matches(':state(collapsed)'));
  // Only Chromium has svg and the software WebGL 2 context here.
  for (const renderer of engineName === 'chromium' ? ['svg', 'webgl', 'css'] : ['css']) {
    await configure({ renderer });
    await page().waitForFunction((name) => {
      const surface = [...document.getElementById('subject')!.shadowRoot!.querySelectorAll('.shapes > glass-surface')].find((shape) => shape.getBoundingClientRect().width > 0) as
        | (HTMLElement & { activeRenderer: string })
        | undefined;
      return surface?.activeRenderer === name && (name !== 'webgl' || window.glassNavigation.getWebglSurfaceMode(surface as never) === 'gl');
    }, renderer);
    expect(await page().evaluate(() => [document.getElementById('subject')!.matches(':state(collapsed)'), document.getElementById('screen')!.scrollTop])).toEqual([true, 200]);
  }
  expect(errors()).toEqual([]);
});

test('stack: motion and motion-enter at the four steps', async () => {
  await mount(STACK);
  await fourSteps('motion', 'motion', () => state('motion', ['full', 'reduced', 'none']), { initial: 'full', global: 'none', area: 'reduced', own: 'full' });
  // `none` jumps, every other value moves.
  const moves = async () => {
    const moving = await page().evaluate(async () => {
      const nav = document.getElementById('subject') as HTMLElement & { push(name: string): Promise<void>; pop(): Promise<boolean> };
      await nav.pop();
      return nav.matches(':state(moving)');
    });
    await page().evaluate(async () => {
      const nav = document.getElementById('subject') as HTMLElement & { push(name: string): Promise<void> };
      await nav.push('list');
    });
    return moving ? 'smooth' : 'none';
  };
  await fourSteps('motionEnter', 'motion-enter', moves, { initial: 'smooth', global: 'none', area: 'smooth', own: 'none' });
});

test('stack: gestures at the four steps', async () => {
  await mount(STACK);
  /** Whether a drag from the edge moves the screen. It is let go where it started, so nothing pops. */
  const swipes = async () => {
    await page().mouse.move(5, 200);
    await page().mouse.down();
    await page().mouse.move(60, 200);
    await page().mouse.move(100, 200);
    const left = await page().evaluate(() => document.getElementById('list')!.getBoundingClientRect().left);
    await page().mouse.move(5, 200, { steps: 4 });
    await page().waitForTimeout(150);
    await page().mouse.up();
    await page().waitForFunction(() => !document.getElementById('subject')!.matches(':state(moving)'));
    return left > 0 ? 'on' : 'off';
  };
  expect(await swipes()).toBe('on');
  await configure({ gestures: false });
  expect(await swipes()).toBe('off');
  await attribute('area', 'gestures', 'on');
  expect(await swipes()).toBe('on');
  await attribute('subject', 'gestures', 'off');
  expect(await swipes()).toBe('off');
});

for (const platform of ['ios', 'macos']) {
  test(
    `${platform}: the back button takes a tap in an area of 44 around its centre on a coarse pointer`,
    async () => {
      await mount(BAR);
      await attribute('area', 'platform', platform);
      // Firefox reports no coarse pointer under touch emulation, so there is no rule to test.
      if (!(await page().evaluate(() => matchMedia('(pointer: coarse)').matches))) return;
      const [size, hits] = await page().evaluate(() => {
        const back = document.getElementById('subject')!.shadowRoot!.querySelector<HTMLElement>('.back')!;
        const box = back.getBoundingClientRect();
        const at = (dx: number, dy: number) => document.getElementById('subject')!.shadowRoot!.elementFromPoint(box.left + box.width / 2 + dx, box.top + box.height / 2 + dy) === back;
        // The start side may lie outside the window (macOS: 8 px of margin), so the other three sides are tried.
        return [box.height, [at(0, 0), at(21, 0), at(0, 21)]] as const;
      });
      expect(size).toBe(platform === 'ios' ? 44 : 36);
      expect(hits).toEqual([true, true, true]);
    },
    { hasTouch: true, isMobile: engineName !== 'firefox' },
  );
}
