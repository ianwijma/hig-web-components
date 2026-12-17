// Runs the motion controller in real Chromium. Needs the Playwright browser (see test:browser).
// Every test gets a fresh page, so each one runs on its own.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';
import type { GlassMotionTest } from './fixture';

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
  // Count the calls that a side-effect-free import must not make, from before the bundle loads.
  await page.addInitScript(() => {
    window.__defineCalls = 0;
    window.__matchMediaCalls = 0;
    window.__rafCalls = 0;
    window.__registerCalls = 0;
    const define = customElements.define.bind(customElements);
    customElements.define = (...args: Parameters<typeof customElements.define>) => {
      window.__defineCalls++;
      define(...args);
    };
    const matchMedia = window.matchMedia.bind(window);
    window.matchMedia = (query: string) => {
      window.__matchMediaCalls++;
      return matchMedia(query);
    };
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback: FrameRequestCallback) => {
      window.__rafCalls++;
      return raf(callback);
    };
    const register = CSS.registerProperty.bind(CSS);
    CSS.registerProperty = (definition: PropertyDefinition) => {
      window.__registerCalls++;
      register(definition);
    };
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await page.close();
});

declare global {
  interface Window {
    __defineCalls: number;
  }
}

/** Defines the fixture elements and puts markup on the page. */
async function mount(markup: string): Promise<void> {
  await page.evaluate((html) => {
    window.glassMotion.define();
    document.body.innerHTML = html;
  }, markup);
}

const EL = '<glass-motion-test id="el"></glass-motion-test>';

type El = GlassMotionTest;

test('importing the motion module registers, listens and animates nothing', async () => {
  const counts = await page.evaluate(() => ({
    define: window.__defineCalls,
    matchMedia: window.__matchMediaCalls,
    raf: window.__rafCalls,
    register: window.__registerCalls,
  }));
  expect(counts).toEqual({ define: 0, matchMedia: 0, raf: 0, register: 0 });
  await mount(EL);
  const mounted = await page.evaluate(() => ({ raf: window.__rafCalls, register: window.__registerCalls }));
  expect(mounted).toEqual({ raf: 0, register: 0 });
});

test('enter, exit, press, state and drag each run and reach their target', async () => {
  await mount(EL);
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    const m = el.motion;
    const css = () => getComputedStyle(el);
    const out: Record<string, unknown> = {};
    await m.run('enter', { opacity: 1, y: 0, scale: 1 }, { from: { opacity: 0, y: 24, scale: 0.9 } });
    out.enter = [m.current('opacity'), m.current('y'), m.current('scale'), css().opacity, css().getPropertyValue('--glass-motion-y')];
    await m.run('exit', { opacity: 0, y: 24 });
    out.exit = [m.current('opacity'), m.current('y'), css().opacity, css().getPropertyValue('--glass-motion-y')];
    await m.run('press', { scale: 0.96 });
    out.press = [m.current('scale'), css().getPropertyValue('--glass-motion-scale')];
    await m.run('state', { '--glass-test-progress': 1 });
    out.state = [m.current('--glass-test-progress'), css().getPropertyValue('--glass-test-progress')];
    m.track({ x: 40 });
    await m.release({ x: 0 });
    out.drag = [m.current('x'), css().getPropertyValue('--glass-motion-x')];
    out.running = m.isRunning();
    out.transform = [el.style.translate, el.style.scale];
    return out;
  });
  expect(result).toEqual({
    enter: [1, 0, 1, '1', '0px'],
    exit: [0, 24, '0', '24px'],
    press: [0.96, '0.96'],
    state: [1, '1'],
    drag: [0, '0px'],
    running: false,
    transform: ['var(--glass-motion-x) var(--glass-motion-y)', 'var(--glass-motion-scale)'],
  });
});

test('the CSS path plays a linear() easing over the settle time', async () => {
  await mount(EL);
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    const done = el.motion.run('enter', { opacity: 1 }, { from: { opacity: 0 } });
    const timing = el.getAnimations()[0]!.effect!.getTiming();
    await done;
    return { duration: timing.duration, easing: String(timing.easing).startsWith('linear('), expected: window.glassMotion.tokenData['spring.snappy']!.settle * 1000 };
  });
  expect(result.easing).toBe(true);
  expect(result.duration).toBeCloseTo(result.expected, 3);
  expect(result.duration).toBeGreaterThan(690);
  expect(result.duration).toBeLessThan(700);
});

test('CSS path (enter, exit, state): interrupted mid-run it restarts from where it is and ends at the new target', async () => {
  await mount(EL);
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    const m = el.motion;
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const out: Record<string, unknown> = {};
    const first = m.run('enter', { y: 100 }, { from: { y: 0 } });
    await wait(150);
    const before = m.current('y')!;
    const second = m.run('exit', { y: 0 });
    const after = m.current('y')!;
    out.mid = before > 1 && before < 99;
    out.continuous = Math.abs(after - before) < 0.5;
    out.firstSettled = await Promise.race([first.then(() => true), wait(50).then(() => false)]);
    await second;
    out.end = m.current('y');
    // State and exit run on custom and built-in channels too.
    const state = m.run('state', { '--glass-test-progress': 1 });
    await wait(150);
    const progress = m.current('--glass-test-progress')!;
    const back = m.run('state', { '--glass-test-progress': 0 });
    out.stateContinuous = Math.abs(m.current('--glass-test-progress')! - progress) < 0.05;
    await Promise.all([state, back]);
    out.stateEnd = m.current('--glass-test-progress');
    return out;
  });
  expect(result).toEqual({ mid: true, continuous: true, firstSettled: true, end: 0, stateContinuous: true, stateEnd: 0 });
});

test('spring path (press, drag): interrupted mid-run the value and velocity carry over', async () => {
  await mount(EL);
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    const m = el.motion;
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const out: Record<string, unknown> = {};

    const press = m.run('press', { scale: 0.5 });
    await wait(100);
    const pressValue = m.current('scale')!;
    const pressVelocity = m.velocity('scale');
    const pressAgain = m.run('press', { scale: 1 });
    out.pressMoving = pressValue < 0.99 && pressValue > 0.51 && pressVelocity < -0.1;
    out.pressValueKept = m.current('scale') === pressValue;
    out.pressVelocityKept = m.velocity('scale') === pressVelocity;
    await Promise.all([press, pressAgain]);
    out.pressEnd = m.current('scale');

    m.track({ x: 0 });
    const drag = m.release({ x: 100 }, { x: 0 });
    await wait(120);
    const dragValue = m.current('x')!;
    const dragVelocity = m.velocity('x');
    const dragAgain = m.release({ x: -50 });
    out.dragMoving = dragValue > 1 && dragVelocity > 1;
    out.dragValueKept = m.current('x') === dragValue;
    out.dragVelocityKept = m.velocity('x') === dragVelocity;
    await Promise.all([drag, dragAgain]);
    out.dragEnd = m.current('x');
    return out;
  });
  expect(result).toEqual({
    pressMoving: true,
    pressValueKept: true,
    pressVelocityKept: true,
    pressEnd: 1,
    dragMoving: true,
    dragValueKept: true,
    dragVelocityKept: true,
    dragEnd: -50,
  });
});

test('drag: track follows 1:1 and stops a running release; release takes over the finger velocity', async () => {
  await mount(EL);
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    const m = el.motion;
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    m.track({ x: 10, y: 5 });
    const direct = [m.current('x'), m.current('y'), getComputedStyle(el).getPropertyValue('--glass-motion-x')];
    m.release({ x: 0 }, { x: 600 });
    await wait(60);
    const pushed = m.current('x')!; // thrown away from 0 by the velocity before it returns
    m.track({ x: 7 });
    const caught = [m.current('x'), m.isRunning('drag'), m.velocity('x')];
    await wait(50);
    return { direct, pushed: pushed > 10, caught, still: m.current('x') };
  });
  expect(result).toEqual({ direct: [10, 5, '10px'], pushed: true, caught: [7, false, 0], still: 7 });
});

/** The checks every Reduce Motion route (media query, `motion="reduced"`) must pass. */
async function reducedChecks(): Promise<Record<string, unknown>> {
  return page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    const m = el.motion;
    const out: Record<string, unknown> = {};
    const fade = window.glassMotion.tokenData.fade!.settle * 1000;
    const durations = () => el.getAnimations().map((a) => Math.round(Number(a.effect!.getTiming().duration)));
    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    out.mode = m.modeFor('enter');

    // enter: movement at its target at once, opacity fades in.
    const enter = m.run('enter', { y: 0, scale: 1 }, { from: { y: 24, scale: 0.9 } });
    out.enterAtOnce = [m.current('y'), m.current('scale'), getComputedStyle(el).getPropertyValue('--glass-motion-y')];
    out.enterFade = [m.current('opacity'), m.isRunning('enter'), durations()];
    await enter;
    out.enterEnd = m.current('opacity');

    // exit: movement stays where it is (a fade in place), opacity fades out.
    const exit = m.run('exit', { y: 24 });
    out.exitAtOnce = [m.current('y'), m.isRunning('exit'), durations()];
    await exit;
    out.exitEnd = m.current('opacity');
    out.exitStayed = m.current('y');

    // press (a JS spring): scale jumps, opacity fades and never undershoots.
    const press = m.run('press', { scale: 0.96, opacity: 0.5 }, { from: { opacity: 1 } });
    out.pressAtOnce = [m.current('scale'), m.isRunning('press')];
    let low = 1;
    while (m.isRunning('press')) {
      await nextFrame();
      low = Math.min(low, m.current('opacity')!);
    }
    await press;
    out.pressNoOvershoot = low >= 0.5 - 1e-9;
    out.pressEnd = m.current('opacity');

    // state: a custom channel fades with the fade token.
    const state = m.run('state', { '--glass-test-progress': 1 });
    out.stateFade = [m.current('--glass-test-progress'), durations()];
    await state;
    out.stateEnd = m.current('--glass-test-progress');

    // drag: the finger still moves it 1:1; the release has no overshoot.
    m.track({ x: 30 });
    out.dragTrack = [m.current('x'), m.isRunning('drag')];
    const drag = m.release({ x: 0 }, { x: -100 });
    let under = 0;
    while (m.isRunning('drag')) {
      await nextFrame();
      under = Math.min(under, m.current('x')!);
    }
    await drag;
    out.dragNoOvershoot = under >= -1e-9;
    out.dragEnd = m.current('x');

    // A fast release (30 px at -1500 px/s) must not cross the target either.
    m.track({ x: 30 });
    const fast = m.release({ x: 0 }, { x: -1500 });
    let fastLow = 0;
    while (m.isRunning('drag')) {
      await nextFrame();
      fastLow = Math.min(fastLow, m.current('x')!);
    }
    await fast;
    out.dragFastNoOvershoot = fastLow >= -1e-9;
    out.dragFastEnd = m.current('x');

    // An interrupted opacity fade (press is a JS spring) keeps its velocity but stops at the new target.
    m.track({ x: 0 });
    await m.run('press', { opacity: 1 }, { from: { opacity: 1 } });
    const first = m.run('press', { opacity: 0.2 });
    await new Promise((resolve) => setTimeout(resolve, 60));
    const ahead = m.current('opacity')! - 0.02;
    const second = m.run('press', { opacity: ahead });
    let floor = 1;
    while (m.isRunning('press')) {
      await nextFrame();
      floor = Math.min(floor, m.current('opacity')!);
    }
    await Promise.all([first, second]);
    out.fadeInterruptNoOvershoot = floor >= ahead - 1e-9;
    out.fadeInterruptEnd = Math.abs(m.current('opacity')! - ahead) < 1e-9;
    out.fade = Math.round(fade);
    return out;
  });
}

function expectedReduced(fade: number) {
  return {
    mode: 'reduced',
    enterAtOnce: [0, 1, '0px'],
    enterFade: [0, true, [fade]],
    enterEnd: 1,
    exitAtOnce: [0, true, [fade]],
    exitEnd: 0,
    exitStayed: 0,
    pressAtOnce: [0.96, true],
    pressNoOvershoot: true,
    pressEnd: 0.5,
    stateFade: [0, [fade]],
    stateEnd: 1,
    dragTrack: [30, false],
    dragNoOvershoot: true,
    dragEnd: 0,
    dragFastNoOvershoot: true,
    dragFastEnd: 0,
    fadeInterruptNoOvershoot: true,
    fadeInterruptEnd: true,
    fade,
  };
}

test('Reduce Motion from the media query (motion=auto): all five switch to fades', async () => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mount(EL);
  const result = await reducedChecks();
  expect(result).toEqual(expectedReduced(result.fade as number));
  expect(result.fade).toBe(441);
});

test('Reduce Motion from <glass-config motion="reduced">: all five switch to fades', async () => {
  await mount(`<glass-config motion="reduced">${EL}</glass-config>`);
  const result = await reducedChecks();
  expect(result).toEqual(expectedReduced(441));
});

test('motion="full" ignores the media query; a media change switches live', async () => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mount(`<glass-motion-test id="el" motion="full"></glass-motion-test><glass-motion-test id="auto"></glass-motion-test>`);
  const before = await page.evaluate(() => [(document.getElementById('el') as El).motion.modeFor('enter'), (document.getElementById('auto') as El).motion.modeFor('enter')]);
  expect(before).toEqual(['full', 'reduced']);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const after = await page.evaluate(() => (document.getElementById('auto') as El).motion.modeFor('enter'));
  expect(after).toBe('full');
});

test('motion="none" and motion-press="none" jump at once; other keys still animate', async () => {
  await mount(`<glass-motion-test id="none" motion="none"></glass-motion-test><glass-motion-test id="press" motion-press="none"></glass-motion-test>`);
  const result = await page.evaluate(async () => {
    const none = document.getElementById('none') as El;
    const press = document.getElementById('press') as El;
    const out: Record<string, unknown> = {};
    const all = none.motion.run('enter', { opacity: 1, y: 0 }, { from: { opacity: 0, y: 24 } });
    out.noneAtOnce = [none.motion.current('opacity'), none.motion.current('y'), none.getAnimations().length, none.motion.isRunning()];
    await all; // resolves at once
    const spring = press.motion.run('press', { scale: 0.9 });
    out.pressAtOnce = [press.motion.current('scale'), press.motion.isRunning('press'), press.motion.modeFor('press')];
    await spring;
    const enter = press.motion.run('enter', { opacity: 1 }, { from: { opacity: 0 } });
    out.enterRuns = [press.motion.isRunning('enter'), press.motion.modeFor('enter'), press.getAnimations().length];
    await enter;
    // Live: a running press jumps to its target when its setting becomes none.
    const live = document.getElementById('press') as El;
    live.removeAttribute('motion-press');
    const run = live.motion.run('press', { scale: 0.5 });
    const running = live.motion.isRunning('press');
    live.setAttribute('motion-press', 'none');
    await live.updateComplete;
    out.live = [running, live.motion.current('scale'), live.motion.isRunning('press')];
    await run;
    return out;
  });
  expect(result).toEqual({
    noneAtOnce: [1, 0, 0, false],
    pressAtOnce: [0.9, false, 'none'],
    enterRuns: [true, 'full', 1],
    live: [true, 0.5, false],
  });
});

test('motion-enter="bouncy" overrides the map token of that key only', async () => {
  await mount(`<glass-motion-test id="el" motion-enter="bouncy"></glass-motion-test>`);
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    const data = window.glassMotion.tokenData;
    const enter = el.motion.run('enter', { opacity: 1 }, { from: { opacity: 0 } });
    const duration = Number(el.getAnimations()[0]!.effect!.getTiming().duration);
    await enter;
    return {
      tokens: [el.motion.tokenFor('enter'), el.motion.tokenFor('exit')],
      duration,
      bouncy: data['spring.bouncy']!.settle * 1000,
    };
  });
  expect(result.tokens).toEqual(['spring.bouncy', 'spring.smooth']);
  expect(result.duration).toBeCloseTo(result.bouncy, 3);
});

test('a nested target does not inherit the host movement (x, y, scale do not inherit)', async () => {
  await mount(`<glass-motion-test id="el"><div id="child"></div></glass-motion-test>`);
  const result = await page.evaluate(() => {
    const el = document.getElementById('el') as El;
    const child = document.getElementById('child') as HTMLElement;
    el.motion.track({ x: 40, scale: 2 });
    // The child animates y only. Its translate reads --glass-motion-x, which must stay at its own 0.
    el.motion.track({ y: 5 }, { target: child });
    const read = (node: HTMLElement, name: string) => getComputedStyle(node).getPropertyValue(name);
    return {
      host: [read(el, '--glass-motion-x'), getComputedStyle(el).translate],
      child: [read(child, '--glass-motion-x'), read(child, '--glass-motion-scale'), getComputedStyle(child).translate],
    };
  });
  expect(result).toEqual({ host: ['40px', '40px'], child: ['0px', '1', '0px 5px'] });
});

test('reduced enter that interrupts a running exit fade continues from the current opacity', async () => {
  await mount(`<glass-config motion="reduced">${EL}</glass-config>`);
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    const m = el.motion;
    m.run('exit', { opacity: 0 }, { from: { opacity: 1 } });
    // Hold the fade at 120 ms so the check does not depend on timers.
    const fade = el.getAnimations()[0]!;
    fade.pause();
    fade.currentTime = 120;
    const before = m.current('opacity')!;
    const enter = m.run('enter', { opacity: 1 });
    const after = m.current('opacity')!;
    await enter;
    return { mid: before > 0.05 && before < 0.95, continuous: Math.abs(after - before) < 0.05, end: m.current('opacity') };
  });
  expect(result).toEqual({ mid: true, continuous: true, end: 1 });
});

test('an animation cancelled from outside resolves the run and stops it', async () => {
  await mount(EL);
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    const m = el.motion;
    const run = m.run('enter', { y: 100 }, { from: { y: 0 } });
    const before = m.isRunning('enter');
    el.getAnimations()[0]!.cancel();
    const settled = await Promise.race([run.then(() => true), new Promise((resolve) => setTimeout(() => resolve(false), 500))]);
    return { before, settled, running: m.isRunning(), value: m.current('y') };
  });
  expect(result).toEqual({ before: true, settled: true, running: false, value: 100 });
});

test('a CSS run interrupted by a spring hands its velocity to the spring', async () => {
  await mount(EL);
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    const m = el.motion;
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const first = m.run('enter', { y: 100 }, { from: { y: 0 } });
    await wait(100);
    const second = m.run('press', { y: 0 });
    const velocity = m.velocity('y');
    await Promise.all([first, second]);
    return velocity;
  });
  expect(result).toBeGreaterThan(50);
});

test('disconnecting cancels the pending animation frame', async () => {
  await mount(EL);
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    const cancel = window.cancelAnimationFrame.bind(window);
    let cancelled = 0;
    window.cancelAnimationFrame = (id: number) => {
      cancelled++;
      cancel(id);
    };
    const run = el.motion.run('press', { scale: 0.5 });
    el.remove();
    await run;
    return cancelled;
  });
  expect(result).toBe(1);
});

test('a component removed mid-run finishes at its targets and keeps no listeners', async () => {
  await mount(EL);
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    const m = el.motion;
    const run = m.run('press', { scale: 0.5 });
    el.remove();
    await run;
    return [m.current('scale'), m.isRunning()];
  });
  expect(result).toEqual([0.5, false]);
});

test('a run resolves true when it ends and false when it is interrupted, never rejecting', async () => {
  await mount(EL);
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    const m = el.motion;
    const out: Record<string, unknown> = {};
    // Exit interrupted by an enter (CSS path): the exit must not look finished.
    const exit = m.run('exit', { y: 100 }, { from: { y: 0 } });
    const enter = m.run('enter', { y: 0 });
    out.exitThenEnter = [await exit, await enter];
    // Spring path interrupted by a newer run.
    const press = m.run('press', { scale: 0.5 });
    const again = m.run('press', { scale: 1 });
    out.press = [await press, await again];
    // stop(), an outside cancel and a disconnect.
    const stopped = m.run('enter', { y: 50 });
    m.stop();
    out.stop = await stopped;
    const cancelled = m.run('enter', { y: 80 });
    el.getAnimations()[0]!.cancel();
    out.cancel = await cancelled;
    const removed = m.run('press', { scale: 0.5 });
    el.remove();
    out.disconnect = await removed;
    // A run with nothing to move is complete.
    out.nothing = await m.run('enter', {});
    return out;
  });
  expect(result).toEqual({
    exitThenEnter: [false, true],
    press: [false, true],
    stop: false,
    cancel: false,
    disconnect: false,
    nothing: true,
  });
});

test('without the Web Animations API the end state is applied and the run resolves true', async () => {
  await mount(EL);
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    (el as unknown as { animate: undefined }).animate = undefined;
    const run = el.motion.run('enter', { y: 100, opacity: 1 }, { from: { y: 0, opacity: 0 } });
    return { settled: await run, y: el.motion.current('y'), opacity: el.motion.current('opacity'), running: el.motion.isRunning() };
  });
  expect(result).toEqual({ settled: true, y: 100, opacity: 1, running: false });
});

test('track ignores non-finite values and keeps the last finite one', async () => {
  await mount(EL);
  const result = await page.evaluate(() => {
    const el = document.getElementById('el') as El;
    const m = el.motion;
    m.track({ x: 10 });
    m.track({ x: Number.NaN, y: Number.POSITIVE_INFINITY });
    return { x: m.current('x'), y: m.current('y'), translate: el.style.translate, vx: getComputedStyle(el).getPropertyValue('--glass-motion-x') };
  });
  expect(result).toEqual({ x: 10, y: undefined, translate: 'var(--glass-motion-x) var(--glass-motion-y)', vx: '10px' });
});

test('non-finite targets and velocities never hang a run', async () => {
  await mount(EL);
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    const m = el.motion;
    const settle = (run: Promise<boolean>) =>
      Promise.race([run, new Promise<string>((resolve) => setTimeout(() => resolve('hung'), 3000))]);
    m.track({ x: 10 });
    const nanTarget = await settle(m.run('press', { scale: Number.NaN }));
    const infinityVelocity = await settle(m.release({ x: 0 }, { x: Number.POSITIVE_INFINITY }));
    const nanVelocity = await settle(m.release({ x: 5 }, { x: Number.NaN }));
    return { nanTarget, infinityVelocity, nanVelocity, x: m.current('x'), running: m.isRunning() };
  });
  expect(result).toEqual({ nanTarget: true, infinityVelocity: true, nanVelocity: true, x: 5, running: false });
});

const LOOP_EL = '<glass-motion-test id="el"><i id="tick"></i></glass-motion-test>';

test('loop: an endless linear animation over the token period, started at its phase, stopped by stop()', async () => {
  await mount(LOOP_EL);
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    const tick = document.getElementById('tick') as HTMLElement;
    const m = el.motion;
    const run = m.run('loop', { opacity: 0.25 }, { target: tick, from: { opacity: 1 }, loop: { phase: 0.375 } });
    const animations = tick.getAnimations();
    const timing = animations[0]!.effect!.getTiming();
    const out: Record<string, unknown> = {
      count: animations.length,
      timing: [timing.duration, timing.iterations, timing.easing, timing.iterationStart],
      running: [m.isRunning('loop'), m.isRunning('enter')],
    };
    // 0.375 into a cycle from 1 to 0.25: 0.71875.
    out.sampled = Math.abs(m.current('opacity', tick)! - 0.71875) < 0.05;
    m.stop();
    out.settled = await run;
    out.after = [tick.getAnimations().length, m.isRunning(), m.current('opacity', tick), getComputedStyle(tick).opacity];
    return out;
  });
  expect(result).toEqual({
    count: 1,
    timing: [1000, Infinity, 'linear', 0.375],
    running: [true, false],
    sampled: true,
    settled: false,
    after: [0, false, 1, '1'],
  });
});

test('loop: alternate goes there and back; a newer loop run on the channel replaces the old one', async () => {
  await mount(LOOP_EL);
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    const tick = document.getElementById('tick') as HTMLElement;
    const m = el.motion;
    const first = m.run('loop', { opacity: 0 }, { target: tick, from: { opacity: 1 }, loop: { alternate: true, phase: 0.5 } });
    const turned = Math.abs(m.current('opacity', tick)! - 0) < 0.05;
    const second = m.run('loop', { opacity: 0.5 }, { target: tick, from: { opacity: 1 } });
    const out = { turned, firstSettled: await first, animations: tick.getAnimations().length };
    m.stop();
    return { ...out, secondSettled: await second };
  });
  expect(result).toEqual({ turned: true, firstSettled: false, animations: 1, secondSettled: false });
});

test('loop: disconnecting the host stops it', async () => {
  await mount(LOOP_EL);
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    const tick = document.getElementById('tick') as HTMLElement;
    const run = el.motion.run('loop', { opacity: 0.25 }, { target: tick, from: { opacity: 1 } });
    const anim = tick.getAnimations()[0]!;
    const before = [tick.getAnimations().length, anim.playState];
    el.remove();
    return { before, settled: await run, playState: anim.playState, running: el.motion.isRunning(), opacity: el.motion.current('opacity', tick) };
  });
  expect(result).toEqual({ before: [1, 'running'], settled: false, playState: 'idle', running: false, opacity: 1 });
});

test('loop and Reduce Motion: opacity keeps running unchanged, movement channels stay still (G24b-p)', async () => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mount(LOOP_EL);
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    const tick = document.getElementById('tick') as HTMLElement;
    const m = el.motion;
    const mode = m.modeFor('loop');
    const opacity = m.run('loop', { opacity: 0.25 }, { target: tick, from: { opacity: 1 }, loop: { phase: 0.5 } });
    const opacityTiming = tick.getAnimations()[0]!.effect!.getTiming();
    const out: Record<string, unknown> = { mode, opacity: [tick.getAnimations().length, opacityTiming.duration, opacityTiming.iterations] };
    m.stop();
    await opacity;
    const moving = await m.run('loop', { x: 10, y: 10, scale: 2, rotate: 360 }, { target: tick, from: { x: 1, y: 2, scale: 0.5, rotate: 90 } });
    out.movement = [moving, tick.getAnimations().length, m.isRunning('loop'), m.current('x', tick), m.current('y', tick), m.current('scale', tick), m.current('rotate', tick)];
    // A loop that mixes both: only the opacity part moves.
    const mixed = m.run('loop', { opacity: 0.25, rotate: 360 }, { target: tick, from: { opacity: 1, rotate: 0 } });
    out.mixed = [tick.getAnimations().length, m.current('rotate', tick)];
    m.stop();
    await mixed;
    return out;
  });
  expect(result).toEqual({
    mode: 'reduced',
    opacity: [1, 1000, Infinity],
    movement: [true, 0, false, 1, 2, 0.5, 90],
    mixed: [1, 0],
  });
});

test('a custom channel a map entry lists in `movement` jumps under Reduce Motion, a plain one fades; a loop on it stays still', async () => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mount(LOOP_EL);
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    const tick = document.getElementById('tick') as HTMLElement;
    const m = el.motion;
    const out: Record<string, unknown> = { mode: m.modeFor('state') };
    // state: `--glass-test-move` is declared movement, `--glass-test-progress` is not.
    const move = m.run('state', { '--glass-test-move': 1 });
    out.move = [m.current('--glass-test-move'), m.isRunning('state')];
    await move;
    const fade = m.run('state', { '--glass-test-progress': 1 });
    out.fade = [m.current('--glass-test-progress'), m.isRunning('state')];
    m.stop();
    await fade;
    // loop: the declared channel stays at `from`, the other one runs.
    const still = m.run('loop', { '--glass-test-move': 1 }, { target: tick, from: { '--glass-test-move': 0.25 } });
    out.loopMove = [tick.getAnimations().length, m.current('--glass-test-move', tick), m.isRunning('loop')];
    await still;
    const running = m.run('loop', { '--glass-test-fade': 1 }, { target: tick, from: { '--glass-test-fade': 0 } });
    out.loopFade = [tick.getAnimations().length, m.isRunning('loop')];
    m.stop();
    await running;
    return out;
  });
  expect(result).toEqual({
    mode: 'reduced',
    move: [1, false],
    fade: [0, true],
    loopMove: [0, 0.25, false],
    loopFade: [1, true],
  });
});

test('loop: a running movement loop stops when Reduce Motion switches on, an opacity loop does not', async () => {
  await mount(LOOP_EL);
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    const tick = document.getElementById('tick') as HTMLElement;
    const m = el.motion;
    const fade = m.run('loop', { opacity: 0.25 }, { target: tick, from: { opacity: 1 } });
    const spin = m.run('loop', { rotate: 360 }, { target: tick, from: { rotate: 0 } });
    const before = tick.getAnimations().length;
    el.setAttribute('motion', 'reduced');
    await el.updateComplete;
    const out = { before, after: tick.getAnimations().length, spin: await spin, rotate: m.current('rotate', tick) };
    m.stop();
    return { ...out, fade: await fade };
  });
  expect(result).toEqual({ before: 2, after: 1, spin: false, rotate: 0, fade: false });
});

test('loop: motion="none" and motion-loop="none" do not animate and leave the first frame', async () => {
  await mount(`<glass-motion-test id="none" motion="none"><i></i></glass-motion-test><glass-motion-test id="key" motion-loop="none"><i></i></glass-motion-test>`);
  const result = await page.evaluate(async () => {
    const out: Record<string, unknown> = {};
    for (const id of ['none', 'key']) {
      const el = document.getElementById(id) as El;
      const tick = el.querySelector('i') as HTMLElement;
      const settled = await el.motion.run('loop', { opacity: 0.25, rotate: 360 }, { target: tick, from: { opacity: 1, rotate: 45 }, loop: { phase: 0.5 } });
      out[id] = [settled, tick.getAnimations().length, el.motion.isRunning(), el.motion.current('opacity', tick), el.motion.current('rotate', tick), getComputedStyle(tick).opacity];
    }
    // A loop key set to none does not stop the other keys.
    const key = document.getElementById('key') as El;
    const enter = key.motion.run('enter', { opacity: 1 }, { from: { opacity: 0 } });
    out.enterStillRuns = [key.motion.isRunning('enter'), key.getAnimations().length];
    await enter;
    return out;
  });
  expect(result).toEqual({
    none: [true, 0, false, 1, 45, '1'],
    key: [true, 0, false, 1, 45, '1'],
    enterStillRuns: [true, 1],
  });
});

test('loop: non-finite targets are ignored and the map token of a loop is a loop token', async () => {
  await mount(LOOP_EL);
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as El;
    const tick = document.getElementById('tick') as HTMLElement;
    const settled = await el.motion.run('loop', { opacity: Number.NaN }, { target: tick });
    return { settled, animations: tick.getAnimations().length, token: el.motion.tokenFor('loop') };
  });
  expect(result).toEqual({ settled: true, animations: 0, token: 'loop.spinner' });
});
