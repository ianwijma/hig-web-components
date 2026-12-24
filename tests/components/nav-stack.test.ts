// glass-nav-stack (S33 C5-06): push and pop from code, `path`, the back button, keys, browser back and forward, the back swipe (1:1,
// commit, cancel, right-to-left, gestures off), motion settings, view transitions, focus, scroll position, inert and axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { expect } from 'bun:test';
import { axeViolations } from '../visual/support/axe';
import { engineName, navHarness } from './nav-harness';

const { test, mount, settle, page, errors, warnings } = navHarness();

type StackEl = HTMLElement & { path: readonly string[]; push(name: string, options?: { url?: string }): Promise<void>; pop(): Promise<boolean>; updateComplete: Promise<unknown> };

const LINES = Array.from({ length: 30 }, (_, index) => `<p style="margin: 0; block-size: 40px">Line ${index}</p>`).join('');

/** A stack of 400 by 500 px with three screens. `log` collects the `change` events that come from the stack itself. */
function stack(attrs = ''): string {
  return `<glass-nav-stack id="nav" style="inline-size: 400px; block-size: 500px" ${attrs}>
    <section id="s-home" data-screen="home" aria-label="Home"><glass-nav-bar platform="ios" heading="Home" large-title></glass-nav-bar><button id="open">Open</button>${LINES}</section>
    <section id="s-list" data-screen="list" aria-label="List"><glass-nav-bar platform="ios" heading="List"></glass-nav-bar><button id="more">More</button>${LINES}</section>
    <section id="s-item" data-screen="item" aria-label="Item"><glass-nav-bar platform="ios" heading="Item"></glass-nav-bar>${LINES}</section>
  </glass-nav-stack>`;
}

async function mountStack(attrs = '', wrap = (html: string) => html): Promise<void> {
  await mount(wrap(stack(attrs)));
  await page().evaluate(() => {
    const log: string[] = [];
    (window as unknown as { log: string[] }).log = log;
    const nav = document.getElementById('nav') as StackEl;
    nav.addEventListener('change', (event) => {
      if (event.target === nav) log.push(nav.path.join(' '));
    });
    for (const type of ['glass-push', 'glass-pop']) nav.addEventListener(type, () => log.push(type));
  });
}

const push = (name: string, url?: string) => page().evaluate(([to, at]) => (document.getElementById('nav') as StackEl).push(to!, { url: at }), [name, url] as const);
const pop = () => page().evaluate(() => (document.getElementById('nav') as StackEl).pop());
const rest = async () => {
  await page().waitForFunction(() => !document.getElementById('nav')!.matches(':state(moving)'));
  await settle();
};
const read = () =>
  page().evaluate(() => {
    const nav = document.getElementById('nav') as StackEl;
    return {
      path: nav.path.join(' '),
      shown: [...nav.children].filter((screen) => getComputedStyle(screen).visibility === 'visible').map((screen) => screen.id),
      active: [...nav.children].filter((screen) => !(screen as HTMLElement).inert).map((screen) => screen.id),
      log: (window as unknown as { log: string[] }).log.slice(),
      url: location.pathname,
    };
  });
/** The horizontal place of a screen inside the stack. */
const x = (id: string) => page().evaluate((screen) => Math.round(document.getElementById(screen)!.getBoundingClientRect().left - document.getElementById('nav')!.getBoundingClientRect().left), id);
const backButton = (id: string) => page().locator(`#${id} glass-nav-bar .back`);

test('it starts with the first child; the others are hidden and inert; no history entry, no event', async () => {
  const length = await page().evaluate(() => history.length);
  await mountStack();
  expect(await read()).toEqual({ path: '', shown: ['s-home'], active: ['s-home'], log: [], url: '/start' });
  expect(await page().evaluate(() => history.length)).toBe(length);
  expect(await backButton('s-home').count()).toBe(0);
  expect(errors()).toEqual([]);
  expect(warnings()).toEqual([]);
});

test('push and pop from code: they slide, keep the URL in step and fire nothing', async () => {
  await mountStack();
  await push('list', '/list');
  expect(await page().evaluate(() => document.getElementById('nav')!.matches(':state(moving)'))).toBe(true);
  expect(await read()).toMatchObject({ path: 'home list', shown: ['s-home', 's-list'], active: ['s-list'], url: '/list' });
  // The new screen is on its way in from the right, the old one moves a little to the left.
  expect(await x('s-list')).toBeGreaterThan(0);
  await rest();
  expect(await x('s-list')).toBe(0);
  expect(await read()).toEqual({ path: 'home list', shown: ['s-list'], active: ['s-list'], log: [], url: '/list' });
  expect(await backButton('s-list').count()).toBe(1);
  expect(await pop()).toBe(true);
  await rest();
  expect(await read()).toEqual({ path: 'home', shown: ['s-home'], active: ['s-home'], log: [], url: '/start' });
  expect(await x('s-home')).toBe(0);
  expect(await pop()).toBe(false);
  expect(errors()).toEqual([]);
});

test('path: one more name pushes, several steps show only the last, a different end replaces, a path at the start writes no history', async () => {
  const length = await page().evaluate(() => history.length);
  await mountStack('path="home list"');
  expect(await read()).toMatchObject({ shown: ['s-list'], log: [] });
  expect(await page().evaluate(() => history.length)).toBe(length);
  expect(await backButton('s-list').count()).toBe(1);
  const set = (path: string[]) =>
    page().evaluate(async (to) => {
      const nav = document.getElementById('nav') as StackEl;
      nav.path = to;
      await nav.updateComplete;
    }, path);
  await set(['home', 'item']);
  await page().waitForFunction(() => document.getElementById('nav')!.matches(':state(moving)'));
  await rest();
  expect(await read()).toMatchObject({ path: 'home item', shown: ['s-item'], log: [] });
  await set(['home', 'list', 'item']);
  await page().waitForFunction(() => document.getElementById('s-item')!.inert === false);
  await rest();
  expect(await read()).toMatchObject({ path: 'home list item', shown: ['s-item'] });
  await set(['home']);
  await page().waitForFunction(() => document.getElementById('s-home')!.inert === false);
  await rest();
  expect(await read()).toMatchObject({ path: 'home', shown: ['s-home'], log: [] });
  expect(errors()).toEqual([]);
});

test('back button: goes back, and change fires once when the screen has arrived', async () => {
  await mountStack();
  await push('list', '/list');
  await rest();
  await backButton('s-list').click();
  await page().waitForFunction(() => document.getElementById('nav')!.matches(':state(popping)'));
  expect((await read()).log).toEqual([]);
  await rest();
  expect(await read()).toEqual({ path: 'home', shown: ['s-home'], active: ['s-home'], log: ['home'], url: '/start' });
});

test('back button: a double click goes back one screen', async () => {
  await mountStack('path="home list item"');
  await backButton('s-item').evaluate((button: HTMLElement) => {
    button.click();
    button.click();
  });
  await page().waitForFunction(() => (document.getElementById('nav') as StackEl).path.length === 2);
  await rest();
  expect(await read()).toMatchObject({ path: 'home list', shown: ['s-list'], log: ['home list'] });
});

test('keyboard: Alt+ArrowLeft goes back, also with gestures off', async () => {
  await mountStack('gestures="off"');
  await push('list');
  await rest();
  await page().focus('#more');
  await page().keyboard.press('Alt+ArrowLeft');
  await page().waitForFunction(() => (document.getElementById('nav') as StackEl).path.length === 1);
  await rest();
  expect(await read()).toMatchObject({ path: 'home', shown: ['s-home'], log: ['home'] });
});

test('browser back and forward move the stack', async () => {
  await mountStack();
  await push('list', '/list');
  await rest();
  await push('item', '/item');
  await rest();
  // `history`, not `page.goBack()`: the back button of WebKit skips entries that were added without a user gesture.
  await page().evaluate(() => history.back());
  await page().waitForFunction(() => (document.getElementById('nav') as StackEl).path.length === 2);
  await rest();
  expect(await read()).toMatchObject({ path: 'home list', shown: ['s-list'], log: ['home list'], url: '/list' });
  await page().evaluate(() => history.forward());
  await page().waitForFunction(() => (document.getElementById('nav') as StackEl).path.length === 3);
  await rest();
  expect(await read()).toMatchObject({ path: 'home list item', shown: ['s-item'], log: ['home list', 'home list item'], url: '/item' });
  expect(errors()).toEqual([]);
});

test('without the Navigation API: the history path works the same and no glass- event fires', async () => {
  await page().evaluate(() => Object.defineProperty(window, 'navigation', { value: undefined, configurable: true }));
  await mountStack();
  await push('list', '/list');
  await rest();
  expect(await read()).toMatchObject({ path: 'home list', url: '/list', log: [] });
  await backButton('s-list').click();
  await page().waitForFunction(() => (document.getElementById('nav') as StackEl).path.length === 1);
  await rest();
  expect(await read()).toEqual({ path: 'home', shown: ['s-home'], active: ['s-home'], log: ['home'], url: '/start' });
});

test('back swipe: it follows the finger 1:1, the screen below comes along, and a release past the half goes back', async () => {
  await mountStack();
  await push('list', '/list');
  await rest();
  await page().mouse.move(5, 300);
  await page().mouse.down();
  await page().mouse.move(60, 300);
  await page().mouse.move(105, 300);
  expect(await x('s-list')).toBe(100);
  // 30% of 400 px, a quarter of the way back.
  expect(await x('s-home')).toBe(-90);
  expect((await read()).shown).toEqual(['s-home', 's-list']);
  await page().mouse.move(305, 300);
  expect(await x('s-list')).toBe(300);
  await page().mouse.up();
  await page().waitForFunction(() => (document.getElementById('nav') as StackEl).path.length === 1);
  await rest();
  expect(await read()).toEqual({ path: 'home', shown: ['s-home'], active: ['s-home'], log: ['home'], url: '/start' });
  expect(await x('s-home')).toBe(0);
  expect(errors()).toEqual([]);
});

test(
  'back swipe with a real touch: the scroller in the screen does not take it, and a vertical touch at the edge still scrolls',
  async () => {
    // Only Chromium can send a touch that the browser itself also handles (CDP).
    if (engineName !== 'chromium') return;
    await mountStack();
    await push('list');
    await rest();
    const cdp = await page().context().newCDPSession(page());
    const touch = async (points: [number, number][]) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: points[0]![0], y: points[0]![1] }] });
      for (const [px, py] of points.slice(1)) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: px, y: py }] });
        await page().waitForTimeout(16);
      }
    };
    const line = (from: number, to: number, at: (value: number) => [number, number]) => Array.from({ length: 16 }, (_, index) => at(from + ((to - from) * index) / 15));
    await touch(line(400, 200, (y) => [6, y]));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    expect(await page().evaluate(() => document.getElementById('s-list')!.scrollTop)).toBeGreaterThan(100);
    expect((await read()).path).toBe('home list');
    // A touch while the scroll still coasts only stops it.
    await page().evaluate(async () => {
      const list = document.getElementById('s-list')!;
      for (let still = 0, last = -1; still < 20; ) {
        await new Promise(requestAnimationFrame);
        still = list.scrollTop === last ? still + 1 : 0;
        last = list.scrollTop;
      }
    });
    await touch(line(6, 286, (px) => [px, 300]));
    expect(await x('s-list')).toBe(280);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page().waitForFunction(() => (document.getElementById('nav') as StackEl).path.length === 1);
    await rest();
    expect(await read()).toMatchObject({ path: 'home', shown: ['s-home'], log: ['home'] });
  },
  { hasTouch: true },
);

test('back swipe: a release before the half springs back; a press outside the edge does nothing', async () => {
  await mountStack();
  await push('list');
  await rest();
  await page().mouse.move(5, 300);
  await page().mouse.down();
  await page().mouse.move(60, 300);
  await page().mouse.move(80, 300);
  // Still for a moment, so there is no speed left to commit with.
  await page().waitForTimeout(200);
  await page().mouse.move(81, 300);
  await page().mouse.up();
  await rest();
  expect(await read()).toMatchObject({ path: 'home list', shown: ['s-list'], active: ['s-list'], log: [] });
  expect(await x('s-list')).toBe(0);
  await page().mouse.move(100, 300);
  await page().mouse.down();
  await page().mouse.move(300, 300);
  expect(await x('s-list')).toBe(0);
  await page().mouse.up();
  expect((await read()).path).toBe('home list');
});

test('back swipe: from the right edge in right-to-left text, with Reduce Motion it still follows the finger, off with gestures off', async () => {
  await mountStack('dir="rtl" motion="reduced"');
  await push('list');
  await rest();
  const drag = async (from: number, to: number) => {
    await page().mouse.move(from, 300);
    await page().mouse.down();
    await page().mouse.move((from + to) / 2, 300);
    await page().mouse.move(to, 300);
  };
  const left = await page().evaluate(() => document.getElementById('nav')!.getBoundingClientRect().left);
  await drag(left + 395, left + 95);
  expect(await x('s-list')).toBe(-300);
  await page().mouse.up();
  await page().waitForFunction(() => (document.getElementById('nav') as StackEl).path.length === 1);
  await rest();
  await page().evaluate(() => document.getElementById('nav')!.setAttribute('gestures', 'off'));
  await push('list');
  await rest();
  await drag(left + 395, left + 95);
  expect(await x('s-list')).toBe(0);
  await page().mouse.up();
});

test('motion: Reduce Motion fades in place, motion="none" jumps', async () => {
  await mountStack('motion="reduced"');
  await push('list');
  expect(await x('s-list')).toBe(0);
  expect(await page().evaluate(() => document.getElementById('s-list')!.getAnimations().length)).toBeGreaterThan(0);
  await rest();
  await page().evaluate(() => document.getElementById('nav')!.setAttribute('motion', 'none'));
  await push('item');
  expect(await read()).toMatchObject({ shown: ['s-item'] });
  expect(await page().evaluate(() => document.getElementById('nav')!.matches(':state(moving)'))).toBe(false);
});

test('a step during a slide ends the slide, starts from its end and slides too', async () => {
  await mountStack();
  /** What shows right after a step, while the slide before it has not ended. */
  const step = (action: 'list' | 'item' | 'pop') =>
    page().evaluate(async (to) => {
      const nav = document.getElementById('nav') as StackEl;
      await (to === 'pop' ? nav.pop() : nav.push(to));
      return {
        moving: nav.matches(':state(moving)'),
        shown: [...nav.children].filter((screen) => getComputedStyle(screen).visibility === 'visible').map((screen) => screen.id),
      };
    }, action);
  expect(await step('list')).toEqual({ moving: true, shown: ['s-home', 's-list'] });
  expect(await step('item')).toEqual({ moving: true, shown: ['s-list', 's-item'] });
  expect(await step('pop')).toEqual({ moving: true, shown: ['s-list', 's-item'] });
  await rest();
  expect(await read()).toMatchObject({ path: 'home list', shown: ['s-list'], active: ['s-list'] });
  expect(await x('s-list')).toBe(0);
});

test('view-transition: the change runs in a document view transition and the stack does not slide', async () => {
  await mountStack('view-transition');
  const result = await page().evaluate(async () => {
    if (!('startViewTransition' in document)) return null;
    const original = document.startViewTransition.bind(document);
    let calls = 0;
    document.startViewTransition = ((update: () => Promise<void>) => {
      calls += 1;
      return original(update);
    }) as typeof document.startViewTransition;
    const nav = document.getElementById('nav') as StackEl;
    await nav.push('list');
    return { calls, moving: nav.matches(':state(moving)') };
  });
  expect(result === null || (result.calls === 1 && !result.moving)).toBe(true);
  expect((await read()).shown).toEqual(['s-list']);
});

test('no document view transition without the attribute', async () => {
  await mountStack();
  const calls = await page().evaluate(async () => {
    let count = 0;
    document.startViewTransition = (() => {
      count += 1;
      throw new Error('not expected');
    }) as unknown as typeof document.startViewTransition;
    await (document.getElementById('nav') as StackEl).push('list');
    return count;
  });
  expect(calls).toBe(0);
});

test('focus: into the new bar on a push, back to the button after a pop; a focus outside the stack stays', async () => {
  await mount(`<button id="outside">Outside</button>${stack()}`);
  const active = () =>
    page().evaluate(() => {
      const element = document.activeElement!;
      const inside = element.shadowRoot?.activeElement;
      return inside ? `${element.closest('section')?.id} ${inside.className}` : element.id;
    });
  await page().focus('#open');
  await push('list');
  await rest();
  expect(await active()).toBe('s-list back');
  await page().keyboard.press('Enter');
  await page().waitForFunction(() => (document.getElementById('nav') as StackEl).path.length === 1);
  await rest();
  expect(await active()).toBe('open');
  await page().focus('#outside');
  await push('list');
  await rest();
  expect(await active()).toBe('outside');
});

test('a covered screen keeps its scroll position, and an inert the app set', async () => {
  await mountStack('', (html) => html.replace('id="s-item"', 'id="s-item" inert'));
  await page().evaluate(() => (document.getElementById('s-home')!.scrollTop = 200));
  await push('list');
  await rest();
  await pop();
  await rest();
  expect(await page().evaluate(() => document.getElementById('s-home')!.scrollTop)).toBe(200);
  const inert = () => page().evaluate(() => document.getElementById('s-item')!.inert);
  await push('item');
  await rest();
  // The current screen, and still inert: the app asked for it.
  expect((await read()).shown).toEqual(['s-item']);
  expect(await inert()).toBe(true);
  await page().evaluate(() => (document.getElementById('s-item')!.inert = false));
  await pop();
  await rest();
  expect(await inert()).toBe(true);
  await push('item');
  await rest();
  expect(await inert()).toBe(false);
});

test('a deep link: a push and the browser Back go to the screen below, not past it', async () => {
  await mountStack('path="home list"');
  await push('item', '/item');
  await rest();
  await page().evaluate(() => history.back());
  await page().waitForFunction(() => (document.getElementById('nav') as StackEl).path.length < 3);
  await rest();
  expect(await read()).toMatchObject({ path: 'home list', shown: ['s-list'], log: ['home list'], url: '/start' });
  await push('item', '/item');
  await rest();
  await backButton('s-item').click();
  await page().waitForFunction(() => (document.getElementById('nav') as StackEl).path.length < 3);
  await rest();
  expect(await read()).toMatchObject({ path: 'home list', shown: ['s-list'], url: '/start' });
  // Back to the first screen of the deep link, and forward from there.
  await backButton('s-list').click();
  await page().waitForFunction(() => (document.getElementById('nav') as StackEl).path.length === 1);
  await rest();
  await push('list', '/list');
  await rest();
  await page().evaluate(() => history.back());
  await page().waitForFunction(() => (document.getElementById('nav') as StackEl).path.length === 1);
  await rest();
  expect(await read()).toMatchObject({ path: 'home', shown: ['s-home'], url: '/start' });
});

test('the app refuses the traversal: nothing moves, path stays right, and no error is left unhandled', async () => {
  await mountStack();
  await push('list', '/list');
  await rest();
  const refused = await page().evaluate(async () => {
    // Chromium lets a page cancel a traversal only after a gesture; a rejected `back()` is what the stack sees in every case.
    const nav = (window as unknown as { navigation: { back: unknown } }).navigation;
    Object.defineProperty(nav, 'back', { value: () => ({ finished: Promise.reject(new DOMException('refused', 'AbortError')) }) });
    return (document.getElementById('nav') as StackEl).pop();
  });
  expect(refused).toBe(false);
  await backButton('s-list').click();
  await page().keyboard.press('Alt+ArrowLeft');
  await page().waitForTimeout(200);
  expect(await read()).toMatchObject({ path: 'home list', shown: ['s-list'], active: ['s-list'], log: [], url: '/list' });
  expect(errors()).toEqual([]);
});

test('lang="ar" without a dir: the layout runs left to right, so the push, the swipe and the back button do too', async () => {
  await mountStack('lang="ar"');
  await push('list');
  expect(await x('s-list')).toBeGreaterThan(0);
  await rest();
  expect((await backButton('s-list').boundingBox())!.x).toBeLessThan(100);
  await page().mouse.move(5, 300);
  await page().mouse.down();
  await page().mouse.move(60, 300);
  await page().mouse.move(105, 300);
  expect(await x('s-list')).toBe(100);
  await page().mouse.up();
});

test(
  'touch in the content: a mostly vertical move that starts a little sideways scrolls; an item of a reorderable collection moves, nothing pops',
  async () => {
    if (engineName !== 'chromium') return;
    await mountStack();
    await push('list');
    await rest();
    const cdp = await page().context().newCDPSession(page());
    const send = (type: 'touchStart' | 'touchMove', px: number, py: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x: px, y: py }] });
    const end = () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    // What the page itself sees of the first small moves: none may be prevented before the direction is clear.
    const prevented = await page().evaluate(() => {
      const target = document.querySelector('#s-list p')!;
      const event = (type: string, px: number, py: number) => {
        const touch = new Touch({ identifier: 1, target, clientX: px, clientY: py });
        const made = new TouchEvent(type, { bubbles: true, composed: true, cancelable: true, touches: [touch], changedTouches: [touch] });
        target.dispatchEvent(made);
        return made.defaultPrevented;
      };
      const down = { bubbles: true, composed: true, pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: 200, clientY: 300 };
      target.dispatchEvent(new PointerEvent('pointerdown', down));
      const small = event('touchmove', 202, 301);
      const across = event('touchmove', 203, 312);
      const later = event('touchmove', 230, 314);
      target.dispatchEvent(new PointerEvent('pointerdown', down));
      const sideways = event('touchmove', 206, 301);
      target.dispatchEvent(new PointerEvent('pointercancel', down));
      return { small, across, later, sideways };
    });
    expect(prevented).toEqual({ small: false, across: false, later: false, sideways: true });

    await send('touchStart', 200, 400);
    for (let step = 1; step <= 14; step += 1) {
      await send('touchMove', 200 + Math.min(step, 3), 400 - step * 14);
      await page().waitForTimeout(16);
    }
    await end();
    expect(await page().evaluate(() => document.getElementById('s-list')!.scrollTop)).toBeGreaterThan(100);
    expect(await x('s-list')).toBe(0);

    await page().evaluate(async () => {
      const list = document.getElementById('s-list')!;
      list.insertAdjacentHTML(
        'beforeend',
        `<glass-collection id="grid" reorderable aria-label="Items" style="inline-size: 380px">${['a', 'b', 'c'].map((name) => `<glass-collection-item id="i-${name}" value="${name}"><div style="inline-size: 100px; block-size: 60px">${name}</div></glass-collection-item>`).join('')}</glass-collection>`,
      );
      await new Promise((resolve) => setTimeout(resolve, 300));
      list.scrollTo({ top: list.scrollHeight, behavior: 'instant' });
    });
    await page().waitForTimeout(300);
    await settle();
    const order = () => page().evaluate(() => [...document.querySelectorAll('#grid > glass-collection-item')].map((item) => item.id).join(' '));
    expect(await order()).toBe('i-a i-b i-c');
    const from = (await page().locator('#i-a').boundingBox())!;
    const to = (await page().locator('#i-c').boundingBox())!;
    const start = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
    const goal = { x: to.x + to.width / 2 + 10, y: to.y + to.height / 2 };
    await send('touchStart', start.x, start.y);
    await page().waitForTimeout(700);
    for (let step = 1; step <= 12; step += 1) {
      await send('touchMove', start.x + ((goal.x - start.x) * step) / 12, start.y + ((goal.y - start.y) * step) / 12);
      await page().waitForTimeout(16);
      expect(await x('s-list')).toBe(0);
    }
    await end();
    await page().waitForTimeout(600);
    expect(await order()).not.toBe('i-a i-b i-c');
    expect((await read()).path).toBe('home list');
  },
  { hasTouch: true },
);

test(
  'back swipe from the content (touch): the default; not on what has its own sideways drag; back-swipe="edge" limits it; a mouse needs the edge',
  async () => {
    if (engineName !== 'chromium') return;
    await mountStack();
    await push('list');
    await rest();
    await page().evaluate(() => {
      const bar = document.querySelector('#s-list glass-nav-bar')!;
      bar.insertAdjacentHTML(
        'afterend',
        `<div id="plain" style="block-size: 40px">Plain</div>
         <div id="wide" style="overflow-x: auto; block-size: 40px"><div style="inline-size: 900px">Wide</div></div>
         <input id="field" value="Text" style="display: block; block-size: 40px; inline-size: 300px">
         <glass-slider id="slider" aria-label="Volume" style="display: block"></glass-slider>
         <glass-list id="rows" aria-label="Rows"><glass-list-row id="row">Row<glass-swipe-actions slot="swipe-actions"><button slot="leading">Read</button></glass-swipe-actions></glass-list-row></glass-list>`,
      );
    });
    await settle();
    const cdp = await page().context().newCDPSession(page());
    /** Drags from the middle of an element, 120 px to the right, and says how far the screen went. */
    const drag = async (id: string, dx = 120): Promise<number> => {
      const box = (await page().locator(`#${id}`).boundingBox())!;
      const from = { x: Math.min(box.x + box.width / 2, 200), y: box.y + box.height / 2 };
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
      for (let step = 1; step <= 8; step += 1) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + (dx * step) / 8, y: from.y }] });
        await page().waitForTimeout(16);
      }
      const moved = await x('s-list');
      // Back to where it began, and still: nothing is popped.
      for (let step = 7; step >= 0; step -= 1) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + (dx * step) / 8, y: from.y }] });
      await page().waitForTimeout(150);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await rest();
      return moved;
    };
    expect(await drag('plain')).toBe(120);
    expect(await drag('plain', -120)).toBe(0);
    for (const id of ['wide', 'field', 'slider', 'row']) expect([id, await drag(id)]).toEqual([id, 0]);
    expect((await read()).path).toBe('home list');
    await page().evaluate(() => document.getElementById('nav')!.setAttribute('back-swipe', 'edge'));
    expect(await drag('plain')).toBe(0);
  },
  { hasTouch: true },
);

test('screens may come late: the stack shows a pushed screen when the app adds it', async () => {
  await mountStack();
  await push('late');
  await rest();
  expect(await read()).toMatchObject({ path: 'home late', shown: ['s-home'] });
  await page().evaluate(() => {
    const late = document.createElement('section');
    late.id = 's-late';
    late.dataset.screen = 'late';
    late.innerHTML = '<glass-nav-bar heading="Late" platform="ios"></glass-nav-bar>';
    document.getElementById('nav')!.append(late);
  });
  await settle();
  expect(await read()).toMatchObject({ shown: ['s-late'], active: ['s-late'] });
  expect(await backButton('s-late').count()).toBe(1);
});

test('a control in a screen: its change is not one of the stack', async () => {
  await mountStack();
  await page().evaluate(() => {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.id = 'box';
    document.getElementById('s-home')!.prepend(box);
  });
  await page().evaluate(() => document.getElementById('box')!.click());
  expect((await read()).log).toEqual([]);
});

test('settings: gestures from an area, motion from the global config', async () => {
  await mountStack('', (html) => `<glass-config gestures="off">${html}</glass-config>`);
  await page().evaluate(() => window.glassNavigation.configure({ motion: 'none' }));
  await push('list');
  expect((await read()).shown).toEqual(['s-list']);
  await page().mouse.move(5, 300);
  await page().mouse.down();
  await page().mouse.move(200, 300);
  await page().mouse.move(300, 300);
  expect(await x('s-list')).toBe(0);
  await page().mouse.up();
});

test('axe: no violations on the first screen and on a pushed one', async () => {
  await mountStack();
  expect(await axeViolations(page())).toEqual([]);
  await push('list');
  await rest();
  expect(await axeViolations(page())).toEqual([]);
});
