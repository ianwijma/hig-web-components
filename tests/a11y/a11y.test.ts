// Runs the accessibility helpers in real Chromium. Needs the Playwright browser (see test:browser).
// Every test gets a fresh page, so each one runs on its own.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContext, chromium, type CDPSession, type Page } from '@playwright/test';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

type TestElement = InstanceType<typeof window.glassA11y.GlassA11yTestElement>;
type InternalsElement = InstanceType<typeof window.glassA11y.GlassInternalsTestElement>;

declare global {
  interface Window {
    __defineCalls: number;
  }
}

let browser: Browser;
let context: BrowserContext;
let page: Page;
let session: CDPSession;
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
  // A context is needed because axe opens its own pages.
  context = await browser.newContext();
  page = await context.newPage();
  session = await context.newCDPSession(page);
  await page.addInitScript(() => {
    window.__defineCalls = 0;
    const original = customElements.define.bind(customElements);
    customElements.define = (...args: Parameters<typeof customElements.define>) => {
      window.__defineCalls++;
      original(...args);
    };
  });
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

/** Defines the elements and renders the markup into the body. */
async function mount(markup: string) {
  await page.evaluate(async (m) => {
    window.glassA11y.defineAll();
    document.body.innerHTML = m;
    await Promise.all([...document.querySelectorAll('*')].map((e) => (e as TestElement).updateComplete));
  }, markup);
}

/** Lets mutation observers, media events, microtasks and one task run. */
async function settle() {
  await page.evaluate(() => new Promise<void>((resolve) => setTimeout(resolve, 30)));
}

/** Accessible names of all buttons in the browser accessibility tree (CDP), so element reflection is covered. */
async function buttonNames(): Promise<string[]> {
  const { nodes } = (await session.send('Accessibility.getFullAXTree')) as {
    nodes: { ignored?: boolean; role?: { value: string }; name?: { value: string } }[];
  };
  return nodes.filter((n) => !n.ignored && n.role?.value === 'button').map((n) => n.name?.value ?? '');
}

/**
 * Sets all emulated media features through CDP. Every call replaces the previous set, so the tests stay
 * predictable. Playwright's `emulateMedia` does not know reduced transparency.
 */
async function emulate(features: Record<string, string>) {
  await session.send('Emulation.setEmulatedMedia', {
    features: Object.entries(features).map(([name, value]) => ({ name, value })),
  });
}

// Side effects

test('importing the bundle does nothing: no regions, no elements defined', async () => {
  const result = await page.evaluate(() => ({
    regions: document.querySelectorAll('[data-glass-announcer]').length,
    defineCalls: window.__defineCalls,
    test: customElements.get('glass-a11y-test-element') === undefined,
    bodyChildren: document.body.children.length,
  }));
  expect(result).toEqual({ regions: 0, defineCalls: 0, test: true, bodyChildren: 0 });
});

// Announcer

test('announce creates one region per politeness, lazily', async () => {
  const result = await page.evaluate(async () => {
    const count = () => document.querySelectorAll('[data-glass-announcer]').length;
    const out: Record<string, unknown> = { before: count() };
    window.glassA11y.announce('Saved');
    out.afterPolite = count();
    await new Promise((resolve) => setTimeout(resolve, 10));
    const polite = document.querySelector('[data-glass-announcer="polite"]')!;
    out.polite = {
      live: polite.getAttribute('aria-live'),
      atomic: polite.getAttribute('aria-atomic'),
      text: polite.textContent,
      parent: polite.parentElement === document.body,
      width: getComputedStyle(polite).width,
      position: getComputedStyle(polite).position,
    };
    window.glassA11y.announce('Stop', { politeness: 'assertive' });
    await new Promise((resolve) => setTimeout(resolve, 10));
    const assertive = document.querySelector('[data-glass-announcer="assertive"]')!;
    out.assertive = { live: assertive.getAttribute('aria-live'), text: assertive.textContent };
    window.glassA11y.announce('Again');
    out.afterThird = count();
    out.politeText = polite.textContent;
    return out;
  });
  expect(result).toEqual({
    before: 0,
    afterPolite: 1,
    polite: { live: 'polite', atomic: 'true', text: 'Saved', parent: true, width: '1px', position: 'absolute' },
    assertive: { live: 'assertive', text: 'Stop' },
    afterThird: 2,
    politeText: '',
  });
});

test('announce repeats the same message: cleared first, then set; the latest message wins', async () => {
  const result = await page.evaluate(async () => {
    const wait = () => new Promise((resolve) => setTimeout(resolve, 10));
    window.glassA11y.announce('Same');
    await wait();
    const region = document.querySelector('[data-glass-announcer="polite"]')!;
    window.glassA11y.announce('Same');
    const cleared = region.textContent;
    await wait();
    const again = region.textContent;
    window.glassA11y.announce('First');
    window.glassA11y.announce('Second');
    await wait();
    return { cleared, again, latest: region.textContent };
  });
  expect(result).toEqual({ cleared: '', again: 'Same', latest: 'Second' });
});

test('announce re-creates a removed region; clearAnnouncements empties both', async () => {
  const result = await page.evaluate(async () => {
    const wait = () => new Promise((resolve) => setTimeout(resolve, 10));
    window.glassA11y.announce('One');
    await wait();
    document.querySelector('[data-glass-announcer="polite"]')!.remove();
    window.glassA11y.announce('Two');
    await wait();
    const recreated = document.querySelector('[data-glass-announcer="polite"]')!.textContent;
    window.glassA11y.announce('Loud', { politeness: 'assertive' });
    await wait();
    window.glassA11y.announce('Pending');
    window.glassA11y.clearAnnouncements();
    await wait();
    return {
      recreated,
      polite: document.querySelector('[data-glass-announcer="polite"]')!.textContent,
      assertive: document.querySelector('[data-glass-announcer="assertive"]')!.textContent,
      regions: document.querySelectorAll('[data-glass-announcer]').length,
    };
  });
  expect(result).toEqual({ recreated: 'Two', polite: '', assertive: '', regions: 2 });
});

// ARIA across shadow roots

test('setAria sets and clears string properties on an element', async () => {
  await mount(`<div id="el"></div>`);
  const result = await page.evaluate(() => {
    const el = document.getElementById('el')!;
    window.glassA11y.setAria(el, { role: 'status', ariaLabel: 'Hello', ariaBusy: 'true' });
    const read = () => ({ role: el.getAttribute('role'), label: el.getAttribute('aria-label'), busy: el.getAttribute('aria-busy') });
    const set = read();
    window.glassA11y.setAria(el, { ariaLabel: null, role: null });
    return { set, cleared: read() };
  });
  expect(result.set).toEqual({ role: 'status', label: 'Hello', busy: 'true' });
  expect(result.cleared).toEqual({ role: null, label: null, busy: 'true' });
});

test('setAria on ElementInternals sets defaults without host attributes', async () => {
  await mount(`<glass-internals-test-element id="el"></glass-internals-test-element>`);
  const result = await page.evaluate(() => {
    const el = document.getElementById('el') as InternalsElement;
    window.glassA11y.setAria(el.internals, { role: 'switch', ariaChecked: 'true' });
    const set = { role: el.internals.role, checked: el.internals.ariaChecked, attributes: el.getAttributeNames() };
    window.glassA11y.setAria(el.internals, { role: null, ariaChecked: null });
    return { set, cleared: { role: el.internals.role, checked: el.internals.ariaChecked } };
  });
  expect(result.set).toEqual({ role: 'switch', checked: 'true', attributes: ['id'] });
  expect(result.cleared).toEqual({ role: null, checked: null });
});

test('setAriaElements gives an inner control its name from a light DOM element, across the shadow root', async () => {
  await mount(`<span id="name">Light name</span><glass-a11y-test-element id="el"></glass-a11y-test-element>`);
  await page.evaluate(() => {
    const el = document.getElementById('el') as TestElement;
    window.glassA11y.setAriaElements(el.button, 'ariaLabelledByElements', [document.getElementById('name')!]);
  });
  expect(await buttonNames()).toEqual(['Light name']);
  await page.evaluate(() => {
    const el = document.getElementById('el') as TestElement;
    window.glassA11y.setAriaElements(el.button, 'ariaLabelledByElements', null);
  });
  expect(await buttonNames()).toEqual(['Press']);
});

test('setAriaElements and setAriaActiveDescendant set and clear the reflected properties', async () => {
  await mount(`<span id="a">A</span><div id="owner"></div><li id="option"></li>`);
  const result = await page.evaluate(() => {
    const owner = document.getElementById('owner')!;
    const a = document.getElementById('a')!;
    const option = document.getElementById('option')!;
    window.glassA11y.setAriaElements(owner, 'ariaDescribedByElements', [a]);
    window.glassA11y.setAriaActiveDescendant(owner, option);
    const set = { described: owner.ariaDescribedByElements?.length, active: owner.ariaActiveDescendantElement === option };
    window.glassA11y.setAriaElements(owner, 'ariaDescribedByElements', []);
    window.glassA11y.setAriaActiveDescendant(owner, null);
    return { set, cleared: { described: owner.ariaDescribedByElements, active: owner.ariaActiveDescendantElement } };
  });
  expect(result.set).toEqual({ described: 1, active: true });
  expect(result.cleared).toEqual({ described: null, active: null });
});

// Label wiring

test('wireLabel: aria-label on the host names the inner button', async () => {
  await mount(`<glass-a11y-test-element aria-label="From host"></glass-a11y-test-element>`);
  expect(await buttonNames()).toEqual(['From host']);
});

test('wireLabel: aria-labelledby and aria-describedby cross the shadow root', async () => {
  await mount(
    `<span id="n">Named by</span><span id="d">Described by</span>
     <glass-a11y-test-element id="el" aria-labelledby="n" aria-describedby="d"></glass-a11y-test-element>`,
  );
  expect(await buttonNames()).toEqual(['Named by']);
  const description = await page.evaluate(() => (document.getElementById('el') as TestElement).button.ariaDescribedByElements?.[0]?.id);
  expect(description).toBe('d');
});

test('wireLabel: label for and wrapping label', async () => {
  await mount(
    `<label for="a">For label</label><glass-a11y-test-element id="a"></glass-a11y-test-element>
     <label>Wrapping <glass-a11y-test-element id="b"></glass-a11y-test-element></label>`,
  );
  // The wrapping label also contains the button text, so its name includes it.
  expect((await buttonNames()).sort()).toEqual(['For label', 'Wrapping Press']);
});

test('wireLabel: stays current after attribute and text changes', async () => {
  await mount(`<span id="n">One</span><glass-a11y-test-element id="el" aria-labelledby="n"></glass-a11y-test-element>`);
  expect(await buttonNames()).toEqual(['One']);
  await page.evaluate(() => {
    document.getElementById('n')!.textContent = 'Two';
  });
  await settle();
  expect(await buttonNames()).toEqual(['Two']);
  await page.evaluate(() => {
    document.getElementById('el')!.setAttribute('aria-label', 'Own');
    document.getElementById('el')!.removeAttribute('aria-labelledby');
  });
  await settle();
  expect(await buttonNames()).toEqual(['Own']);
  // A label added later, and an id that changes.
  await page.evaluate(() => {
    const el = document.getElementById('el')!;
    el.removeAttribute('aria-label');
    document.body.insertAdjacentHTML('afterbegin', '<label for="late">Late</label>');
    el.id = 'late';
  });
  await settle();
  expect(await buttonNames()).toEqual(['Late']);
});

test('wireLabel: a form-associated host skips label elements', async () => {
  await mount(`<label for="el">Used</label><glass-a11y-test-element id="el"></glass-a11y-test-element>`);
  expect(await buttonNames()).toEqual(['Used']);
  const result = await page.evaluate(async () => {
    (window.glassA11y.GlassA11yTestElement as unknown as { formAssociated: boolean }).formAssociated = true;
    const el = document.createElement('glass-a11y-test-element') as TestElement;
    el.id = 'second';
    document.body.append(el);
    document.body.insertAdjacentHTML('beforeend', '<label for="second">Second</label>');
    await el.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 20));
    return el.button.ariaLabelledByElements?.length ?? 0;
  });
  expect(result).toBe(0);
});

test('wireLabel: the disconnect function stops observing and clears what it set', async () => {
  await mount(`<span id="n">Named</span><glass-a11y-test-element id="el" aria-label="Own" aria-labelledby="n" aria-describedby="n"></glass-a11y-test-element>`);
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as TestElement;
    const before = { label: el.button.ariaLabel, labelled: el.button.ariaLabelledByElements?.length, described: el.button.ariaDescribedByElements?.length };
    el.unwire();
    const after = { label: el.button.ariaLabel, labelled: el.button.ariaLabelledByElements, described: el.button.ariaDescribedByElements };
    el.setAttribute('aria-label', 'Changed');
    await new Promise((resolve) => setTimeout(resolve, 20));
    return { before, after, stays: el.button.ariaLabel };
  });
  expect(result.before).toEqual({ label: 'Own', labelled: 1, described: 1 });
  expect(result.after).toEqual({ label: null, labelled: null, described: null });
  expect(result.stays).toBeNull();
});

// Preferences

const readPrefs = () =>
  page.evaluate(() => window.glassA11y.getPreferences(document.getElementById('el')!));

test('preferences: defaults without any preference', async () => {
  await mount(`<glass-a11y-test-element id="el"></glass-a11y-test-element>`);
  expect(await readPrefs()).toEqual({ motion: 'full', reducedTransparency: false, moreContrast: false, forcedColors: false });
});

test('preferences: the four modes are detected from the browser', async () => {
  await mount(`<glass-a11y-test-element id="el"></glass-a11y-test-element>`);
  await emulate({ 'prefers-reduced-motion': 'reduce' });
  expect(await readPrefs()).toEqual({ motion: 'reduced', reducedTransparency: false, moreContrast: false, forcedColors: false });
  await emulate({ 'forced-colors': 'active' });
  expect(await readPrefs()).toEqual({ motion: 'full', reducedTransparency: false, moreContrast: false, forcedColors: true });
  await emulate({ 'prefers-contrast': 'more' });
  expect(await readPrefs()).toEqual({ motion: 'full', reducedTransparency: false, moreContrast: true, forcedColors: false });
  await emulate({ 'prefers-reduced-transparency': 'reduce' });
  expect(await readPrefs()).toEqual({ motion: 'full', reducedTransparency: true, moreContrast: false, forcedColors: false });
});

test('preferences: Playwright emulateMedia is detected too', async () => {
  await mount(`<glass-a11y-test-element id="el"></glass-a11y-test-element>`);
  await page.emulateMedia({ reducedMotion: 'reduce', forcedColors: 'active', contrast: 'more' });
  expect(await readPrefs()).toMatchObject({ motion: 'reduced', moreContrast: true, forcedColors: true });
});

test('preferences: observePreferences reacts to media changes and stops after unsubscribe', async () => {
  await mount(`<glass-a11y-test-element id="el"></glass-a11y-test-element>`);
  await page.evaluate(() => {
    const calls: unknown[] = [];
    const w = window as unknown as { calls: unknown[]; stop: () => void };
    w.calls = calls;
    w.stop = window.glassA11y.observePreferences(document.getElementById('el')!, (prefs) => calls.push(prefs));
  });
  await emulate({ 'prefers-reduced-motion': 'reduce' });
  await settle();
  await emulate({ 'prefers-reduced-motion': 'reduce', 'forced-colors': 'active' });
  await settle();
  await emulate({ 'prefers-reduced-motion': 'reduce', 'forced-colors': 'active', 'prefers-reduced-transparency': 'reduce' });
  await settle();
  await emulate({ 'prefers-reduced-motion': 'reduce', 'forced-colors': 'active', 'prefers-reduced-transparency': 'reduce', 'prefers-contrast': 'more' });
  await settle();
  const calls = await page.evaluate(() => (window as unknown as { calls: unknown[] }).calls);
  expect(calls).toEqual([
    { motion: 'reduced', reducedTransparency: false, moreContrast: false, forcedColors: false },
    { motion: 'reduced', reducedTransparency: false, moreContrast: false, forcedColors: true },
    { motion: 'reduced', reducedTransparency: true, moreContrast: false, forcedColors: true },
    { motion: 'reduced', reducedTransparency: true, moreContrast: true, forcedColors: true },
  ]);
  await page.evaluate(() => (window as unknown as { stop: () => void }).stop());
  await emulate({});
  await settle();
  expect(await page.evaluate(() => (window as unknown as { calls: unknown[] }).calls.length)).toBe(4);
});

test('preferences: observePreferences also reacts to config changes, and not when nothing changed', async () => {
  await mount(`<glass-a11y-test-element id="el"></glass-a11y-test-element>`);
  const result = await page.evaluate(() => {
    const calls: string[] = [];
    window.glassA11y.observePreferences(document.getElementById('el')!, (prefs) => calls.push(prefs.motion));
    window.glassA11y.configure({ motion: 'auto' });
    window.glassA11y.configure({ transparency: 'auto' });
    const unchanged = calls.length;
    window.glassA11y.configure({ motion: 'none' });
    window.glassA11y.configure({ motion: 'none' });
    return { unchanged, calls };
  });
  expect(result).toEqual({ unchanged: 0, calls: ['none'] });
});

test('preferences: motion setting resolves component, area, global, default', async () => {
  await mount(`<glass-config id="area" motion="none"><glass-a11y-test-element id="el"></glass-a11y-test-element></glass-config>`);
  await emulate({ 'prefers-reduced-motion': 'reduce' });
  const result = await page.evaluate(() => {
    const el = document.getElementById('el')!;
    const area = document.getElementById('area')!;
    const motion = () => window.glassA11y.getPreferences(el).motion;
    const out: Record<string, string> = { area: motion() };
    el.setAttribute('motion', 'full');
    out.component = motion();
    el.removeAttribute('motion');
    area.removeAttribute('motion');
    out.autoReduced = motion();
    window.glassA11y.configure({ motion: 'none' });
    out.global = motion();
    window.glassA11y.configure({ motion: 'full' });
    out.globalFull = motion();
    return out;
  });
  expect(result).toEqual({ area: 'none', component: 'full', autoReduced: 'reduced', global: 'none', globalFull: 'full' });
});

// `transparency` and `contrast` are global-only settings (UNCONFIRMED, Q7).
test('preferences: transparency and contrast settings override the media queries', async () => {
  await mount(`<glass-a11y-test-element id="el"></glass-a11y-test-element>`);
  await emulate({ 'prefers-reduced-transparency': 'reduce', 'prefers-contrast': 'more' });
  const mediaOn = await page.evaluate(() => {
    const el = document.getElementById('el')!;
    const read = () => {
      const { reducedTransparency, moreContrast } = window.glassA11y.getPreferences(el);
      return { reducedTransparency, moreContrast };
    };
    const out: Record<string, unknown> = { auto: read() };
    window.glassA11y.configure({ transparency: 'full' });
    out.full = read();
    window.glassA11y.configure({ transparency: 'reduced' });
    out.reduced = read();
    return out;
  });
  expect(mediaOn).toEqual({
    auto: { reducedTransparency: true, moreContrast: true },
    full: { reducedTransparency: false, moreContrast: true },
    reduced: { reducedTransparency: true, moreContrast: true },
  });
  // With no media preference, the settings alone turn the modes on.
  await emulate({});
  const mediaOff = await page.evaluate(() => {
    const el = document.getElementById('el')!;
    window.glassA11y.resetConfig();
    const none = window.glassA11y.getPreferences(el);
    window.glassA11y.configure({ transparency: 'reduced', contrast: 'more' });
    return { none, forced: window.glassA11y.getPreferences(el) };
  });
  expect(mediaOff.none).toMatchObject({ reducedTransparency: false, moreContrast: false });
  expect(mediaOff.forced).toMatchObject({ reducedTransparency: true, moreContrast: true });
});

test('preferences: the controller re-renders its host when a preference changes', async () => {
  await mount(`<glass-a11y-test-element id="el"></glass-a11y-test-element>`);
  const first = await page.evaluate(() => {
    const el = document.getElementById('el') as TestElement;
    return { renders: el.renders, motion: el.seen!.motion };
  });
  expect(first).toEqual({ renders: 1, motion: 'full' });
  await emulate({ 'prefers-reduced-motion': 'reduce' });
  await settle();
  const second = await page.evaluate(async () => {
    const el = document.getElementById('el') as TestElement;
    await el.updateComplete;
    return { renders: el.renders, motion: el.seen!.motion };
  });
  expect(second).toEqual({ renders: 2, motion: 'reduced' });
  // A config change reaches the controller too.
  const third = await page.evaluate(async () => {
    const el = document.getElementById('el') as TestElement;
    window.glassA11y.configure({ motion: 'none' });
    await el.updateComplete;
    return el.seen!.motion;
  });
  expect(third).toBe('none');
  // After disconnect, the controller stops listening.
  const stopped = await page.evaluate(async () => {
    const el = document.getElementById('el') as TestElement;
    el.remove();
    const renders = el.renders;
    window.glassA11y.configure({ motion: 'full' });
    await new Promise((resolve) => setTimeout(resolve, 10));
    return el.renders - renders;
  });
  expect(stopped).toBe(0);
});

// Axe

test('axe is clean on the wired test elements and the live regions', async () => {
  await mount(
    `<main>
       <h1>Test page</h1>
       <span id="n">Press by id</span>
       <label for="f">Press for label</label><glass-a11y-test-element id="f"></glass-a11y-test-element>
       <label>Wrapping <glass-a11y-test-element></glass-a11y-test-element></label>
       <glass-a11y-test-element aria-label="Press labelled"></glass-a11y-test-element>
       <glass-a11y-test-element aria-labelledby="n"></glass-a11y-test-element>
     </main>`,
  );
  await page.evaluate(async () => {
    // The page rules are not the subject of this test.
    document.documentElement.lang = 'en';
    document.title = 'a11y test';
    window.glassA11y.announce('Polite');
    window.glassA11y.announce('Assertive', { politeness: 'assertive' });
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
