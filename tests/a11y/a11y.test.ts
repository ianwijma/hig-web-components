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
    /** Polls until the condition is true (up to 2 s). */
    __waitFor: (condition: () => boolean) => Promise<void>;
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
  // A11Y_CPU_THROTTLE=<rate> slows the page down, to check the tests do not race on a slow CI runner.
  const throttle = Number(process.env.A11Y_CPU_THROTTLE);
  if (throttle > 1) await session.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  await page.addInitScript(() => {
    window.__defineCalls = 0;
    window.__waitFor = async (condition) => {
      for (let i = 0; i < 200 && !condition(); i++) await new Promise((resolve) => setTimeout(resolve, 10));
    };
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

/**
 * Waits until the test element `#el` has rendered with a motion value. Media change events fire at the
 * next rendering step, which can be late on a slow runner, so wait for the result, not for a fixed time.
 */
async function renderedMotion(motion: string) {
  await page.waitForFunction((m) => (document.getElementById('el') as TestElement | null)?.seen?.motion === m, motion);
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
    const polite = document.querySelector('[data-glass-announcer="polite"]')!;
    out.immediate = polite.textContent;
    const started = performance.now();
    await window.__waitFor(() => polite.textContent === 'Saved');
    // The first message waits for the new region to be in the accessibility tree.
    out.delayed = performance.now() - started >= 145;
    out.polite = {
      live: polite.getAttribute('aria-live'),
      atomic: polite.getAttribute('aria-atomic'),
      text: polite.textContent,
      parent: polite.parentElement === document.body,
      width: getComputedStyle(polite).width,
      position: getComputedStyle(polite).position,
    };
    window.glassA11y.announce('Stop', { politeness: 'assertive' });
    const assertive = document.querySelector('[data-glass-announcer="assertive"]')!;
    await window.__waitFor(() => assertive.textContent === 'Stop');
    out.assertive = { live: assertive.getAttribute('aria-live'), text: assertive.textContent };
    // An existing region gets the next message in the next task, without the creation delay.
    window.glassA11y.announce('Again');
    out.afterThird = count();
    out.politeText = polite.textContent;
    const again = performance.now();
    await window.__waitFor(() => polite.textContent === 'Again');
    out.next = { text: polite.textContent, fast: performance.now() - again < 140 };
    return out;
  });
  expect(result).toEqual({
    before: 0,
    afterPolite: 1,
    immediate: '',
    delayed: true,
    polite: { live: 'polite', atomic: 'true', text: 'Saved', parent: true, width: '1px', position: 'absolute' },
    assertive: { live: 'assertive', text: 'Stop' },
    afterThird: 2,
    politeText: '',
    next: { text: 'Again', fast: true },
  });
});

test('announce repeats the same message: cleared first, then set; a message of a later task replaces a waiting one', async () => {
  const result = await page.evaluate(async () => {
    window.glassA11y.announce('Same');
    const region = document.querySelector('[data-glass-announcer="polite"]')!;
    await window.__waitFor(() => region.textContent === 'Same');
    const seen: string[] = [];
    new MutationObserver(() => seen.push(region.textContent ?? '')).observe(region, { childList: true, characterData: true, subtree: true });
    window.glassA11y.announce('Same');
    const cleared = region.textContent;
    await window.__waitFor(() => region.textContent === 'Same');
    const again = region.textContent;
    window.glassA11y.announce('First');
    // A microtask does not end the task.
    await Promise.resolve();
    window.glassA11y.announce('Second');
    await window.__waitFor(() => region.textContent !== '');
    return { cleared, again, shown: region.textContent, shownFirst: seen.includes('First') };
  });
  // A microtask is the same task: the two are joined (see the joining tests below). Nothing shows one alone.
  expect(result).toEqual({ cleared: '', again: 'Same', shown: 'First. Second', shownFirst: false });
});

test('announce: messages of the same politeness from the same task are joined in order, identical text once', async () => {
  const result = await page.evaluate(async () => {
    window.glassA11y.announce('Alpha');
    window.glassA11y.announce('Beta');
    window.glassA11y.announce('Alpha');
    window.glassA11y.announce('Gamma!');
    window.glassA11y.announce('Delta');
    window.glassA11y.announce('Urgent', { politeness: 'assertive' });
    const polite = document.querySelector('[data-glass-announcer="polite"]')!;
    const assertive = document.querySelector('[data-glass-announcer="assertive"]')!;
    await window.__waitFor(() => polite.textContent !== '' && assertive.textContent !== '');
    return { polite: polite.textContent, assertive: assertive.textContent };
  });
  expect(result).toEqual({ polite: 'Alpha. Beta. Gamma! Delta', assertive: 'Urgent' });
});

test('announce: a message of a later task still replaces a waiting one (a new region waits 150 ms)', async () => {
  const result = await page.evaluate(async () => {
    window.glassA11y.announce('First');
    const region = document.querySelector('[data-glass-announcer="polite"]')!;
    await new Promise((resolve) => setTimeout(resolve, 20));
    window.glassA11y.announce('Second');
    await window.__waitFor(() => region.textContent !== '');
    return region.textContent;
  });
  expect(result).toBe('Second');
});

test('announce re-creates a removed region; clearAnnouncements empties both and drops pending messages', async () => {
  const result = await page.evaluate(async () => {
    window.glassA11y.announce('One');
    await window.__waitFor(() => document.querySelector('[data-glass-announcer="polite"]')?.textContent === 'One');
    document.querySelector('[data-glass-announcer="polite"]')!.remove();
    window.glassA11y.announce('Two');
    const recreatedAtOnce = document.querySelector('[data-glass-announcer="polite"]')!.textContent;
    await window.__waitFor(() => document.querySelector('[data-glass-announcer="polite"]')?.textContent === 'Two');
    const recreated = document.querySelector('[data-glass-announcer="polite"]')!.textContent;
    window.glassA11y.announce('Loud', { politeness: 'assertive' });
    await window.__waitFor(() => document.querySelector('[data-glass-announcer="assertive"]')?.textContent === 'Loud');
    // A pending message for an existing region and for a new one are both dropped.
    window.glassA11y.announce('Pending');
    document.querySelector('[data-glass-announcer="assertive"]')!.remove();
    window.glassA11y.announce('Late', { politeness: 'assertive' });
    window.glassA11y.clearAnnouncements();
    // Longer than the creation delay.
    await new Promise((resolve) => setTimeout(resolve, 250));
    return {
      recreatedAtOnce,
      recreated,
      polite: document.querySelector('[data-glass-announcer="polite"]')!.textContent,
      assertive: document.querySelector('[data-glass-announcer="assertive"]')!.textContent,
      regions: document.querySelectorAll('[data-glass-announcer]').length,
    };
  });
  expect(result).toEqual({ recreatedAtOnce: '', recreated: 'Two', polite: '', assertive: '', regions: 2 });
});

test('announce while a modal dialog is open uses a region inside the dialog, and goes back to the body after', async () => {
  const result = await page.evaluate(async () => {
    window.glassA11y.announce('Before');
    await window.__waitFor(() => document.querySelector('[data-glass-announcer="polite"]')?.textContent === 'Before');
    const close = window.glassA11y.openTestModal();
    window.glassA11y.announce('Inside');
    const inDialog = () => document.querySelector('#test-modal [data-glass-announcer="polite"]');
    await window.__waitFor(() => inDialog()?.textContent === 'Inside');
    const inside = {
      text: inDialog()?.textContent,
      inBody: document.body.querySelectorAll(':scope > [data-glass-announcer]').length,
      // The region is not behind the modal: it sits in the dialog.
      inModal: inDialog()?.matches(':modal *') ?? false,
    };
    close();
    window.glassA11y.announce('After');
    await window.__waitFor(() => document.querySelector('body > [data-glass-announcer="polite"]')?.textContent === 'After');
    return { inside, after: document.querySelector('body > [data-glass-announcer="polite"]')?.textContent };
  });
  expect(result).toEqual({ inside: { text: 'Inside', inBody: 0, inModal: true }, after: 'After' });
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

test('wireLabel: the own name is used only when the host names the control, and follows its change', async () => {
  await mount(
    `<glass-a11y-test-element id="own" data-own-name="Own name"></glass-a11y-test-element>
     <glass-a11y-test-element data-own-name="Own name" aria-label="From host"></glass-a11y-test-element>`,
  );
  expect((await buttonNames()).sort()).toEqual(['From host', 'Own name']);
  await page.evaluate(() => document.getElementById('own')!.setAttribute('data-own-name', 'Changed'));
  await page.evaluate(async () => {
    const el = document.getElementById('own') as TestElement;
    el.requestUpdate();
    await el.updateComplete;
  });
  expect((await buttonNames()).sort()).toEqual(['Changed', 'From host']);
  await page.evaluate(() => document.getElementById('own')!.removeAttribute('data-own-name'));
  await page.evaluate(async () => {
    const el = document.getElementById('own') as TestElement;
    el.requestUpdate();
    await el.updateComplete;
  });
  // Without an own name the button has its content as the name.
  expect((await buttonNames()).sort()).toEqual(['From host', 'Press']);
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

test('wireLabel: a form-associated host without `labels` falls back to the label elements (hosts with `labels`: face-label.test.ts)', async () => {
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
  expect(result).toBe(1);
});

test('wireLabel: the returned function stops observing and clears what it set', async () => {
  await mount(`<span id="n">Named</span><div id="host" aria-label="Own" aria-labelledby="n" aria-describedby="n"></div>`);
  const result = await page.evaluate(async () => {
    const host = document.getElementById('host')!;
    const button = document.createElement('button');
    host.attachShadow({ mode: 'open' }).append(button);
    const unwire = window.glassA11y.wireLabel(host, button);
    const before = { label: button.ariaLabel, labelled: button.ariaLabelledByElements?.length, described: button.ariaDescribedByElements?.length };
    unwire();
    const after = { label: button.ariaLabel, labelled: button.ariaLabelledByElements, described: button.ariaDescribedByElements };
    host.setAttribute('aria-label', 'Changed');
    await new Promise((resolve) => setTimeout(resolve, 20));
    return { before, after, stays: button.ariaLabel };
  });
  // aria-labelledby wins over aria-label, so only labelledby is applied.
  expect(result.before).toEqual({ label: null, labelled: 1, described: 1 });
  expect(result.after).toEqual({ label: null, labelled: null, described: null });
  expect(result.stays).toBeNull();
});

test('GlassLabelController: removing the host clears what it set and stops observing', async () => {
  await mount(`<span id="n">Named</span><glass-a11y-test-element id="el" aria-label="Own" aria-labelledby="n" aria-describedby="n"></glass-a11y-test-element>`);
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as TestElement;
    const before = { label: el.button.ariaLabel, labelled: el.button.ariaLabelledByElements?.length, described: el.button.ariaDescribedByElements?.length };
    el.remove();
    const after = { label: el.button.ariaLabel, labelled: el.button.ariaLabelledByElements, described: el.button.ariaDescribedByElements };
    el.setAttribute('aria-label', 'Changed');
    await new Promise((resolve) => setTimeout(resolve, 20));
    return { before, after, stays: el.button.ariaLabel };
  });
  // aria-labelledby wins over aria-label, so only labelledby is applied.
  expect(result.before).toEqual({ label: null, labelled: 1, described: 1 });
  expect(result.after).toEqual({ label: null, labelled: null, described: null });
  expect(result.stays).toBeNull();
});

test('wireLabel: native precedence is aria-labelledby, then aria-label, then label elements', async () => {
  await mount(
    `<span id="n">By id</span><label for="el">Email</label>
     <glass-a11y-test-element id="el" aria-label="Work email" aria-labelledby="n"></glass-a11y-test-element>`,
  );
  // Only the winning source: label text and aria-label are not appended.
  expect(await buttonNames()).toEqual(['By id']);
  await page.evaluate(() => document.getElementById('el')!.removeAttribute('aria-labelledby'));
  await settle();
  expect(await buttonNames()).toEqual(['Work email']);
  const labelled = await page.evaluate(() => (document.getElementById('el') as TestElement).button.ariaLabelledByElements);
  expect(labelled).toBeNull();
  await page.evaluate(() => document.getElementById('el')!.removeAttribute('aria-label'));
  await settle();
  expect(await buttonNames()).toEqual(['Email']);
  await page.evaluate(() => document.getElementById('el')!.setAttribute('aria-label', 'Work email'));
  await settle();
  expect(await buttonNames()).toEqual(['Work email']);
  expect(await page.evaluate(() => (document.getElementById('el') as TestElement).button.getAttribute('aria-label'))).toBe('Work email');
});

test('wireLabel: an aria-labelledby that resolves to nothing falls through to aria-label', async () => {
  await mount(`<glass-a11y-test-element aria-label="Fallback" aria-labelledby="missing"></glass-a11y-test-element>`);
  expect(await buttonNames()).toEqual(['Fallback']);
});

test('wireLabel: an empty or whitespace-only aria-label counts as missing and falls through to the label', async () => {
  await mount(`<label for="el">Name</label><glass-a11y-test-element id="el" aria-label=""></glass-a11y-test-element>`);
  expect(await buttonNames()).toEqual(['Name']);
  await page.evaluate(() => document.getElementById('el')!.setAttribute('aria-label', '   '));
  await settle();
  expect(await buttonNames()).toEqual(['Name']);
});

test('wireLabel: own ARIA on the control warns in dev, the host name applies, unwire clears all three', async () => {
  await mount(`<span id="n">Host name</span><div id="h1" aria-label="Host"></div><div id="h2" aria-label="Host"></div><div id="h3" aria-describedby="n"></div>`);
  const result = await page.evaluate(() => {
    const warnings: string[] = [];
    const original = console.warn;
    console.warn = (...args: unknown[]) => void warnings.push(args.join(' '));
    const make = (id: string) => {
      const host = document.getElementById(id)!;
      const button = document.createElement('button');
      host.attachShadow({ mode: 'open' }).append(button);
      return { host, button };
    };
    const a = make('h1');
    const own = document.createElement('span');
    own.id = 'own';
    a.host.shadowRoot!.append(own);
    a.button.setAttribute('aria-labelledby', 'own');
    const b = make('h2');
    b.button.setAttribute('aria-label', 'Own label');
    const c = make('h3');
    c.button.ariaDescribedByElements = [c.host.shadowRoot!.appendChild(document.createElement('span'))];
    const unwires = [a, b, c].map(({ host, button }) => window.glassA11y.wireLabel(host, button));
    console.warn = original;
    const applied = { a: [a.button.getAttribute('aria-label'), a.button.getAttribute('aria-labelledby')], b: b.button.getAttribute('aria-label') };
    const described = c.button.ariaDescribedByElements?.map((e) => e.id);
    for (const unwire of unwires) unwire();
    const gone = [a, b, c].map(({ button }) => ({
      attrs: ['aria-label', 'aria-labelledby', 'aria-describedby'].map((name) => button.hasAttribute(name)),
      labelled: button.ariaLabelledByElements,
      described: button.ariaDescribedByElements,
    }));
    return { warnings, applied, described, gone };
  });
  expect(result.warnings.length).toBe(3);
  expect(result.warnings.some((w) => w.includes('aria-labelledby'))).toBe(true);
  expect(result.warnings.some((w) => w.includes('own aria-label.'))).toBe(true);
  expect(result.warnings.some((w) => w.includes('aria-describedby'))).toBe(true);
  expect(result.applied).toEqual({ a: ['Host', null], b: 'Host' });
  expect(result.described).toEqual(['n']);
  for (const g of result.gone) expect(g).toEqual({ attrs: [false, false, false], labelled: null, described: null });
});

test('wireLabel: stateless, nothing is restored and the other name property is cleared', async () => {
  await mount(`<span id="n">By id</span><glass-a11y-test-element id="el" aria-label="Host"></glass-a11y-test-element>`);
  const state = () =>
    page.evaluate(() => {
      const button = (document.getElementById('el') as TestElement).button;
      return { label: button.getAttribute('aria-label'), labelledby: button.getAttribute('aria-labelledby'), elements: button.ariaLabelledByElements };
    });
  expect(await state()).toEqual({ label: 'Host', labelledby: null, elements: null });
  await page.evaluate(() => document.getElementById('el')!.removeAttribute('aria-label'));
  await settle();
  expect(await state()).toEqual({ label: null, labelledby: null, elements: null });
  await page.evaluate(() => document.getElementById('el')!.setAttribute('aria-labelledby', 'n'));
  await settle();
  expect((await state()).elements?.length).toBe(1);
  await page.evaluate(() => {
    document.getElementById('el')!.removeAttribute('aria-labelledby');
    document.getElementById('el')!.setAttribute('aria-label', 'Host');
  });
  await settle();
  expect(await state()).toEqual({ label: 'Host', labelledby: null, elements: null });
});

test('GlassLabelController: a replaced control gets the host name and the old one is cleared', async () => {
  await mount(`<glass-a11y-swap-test-element id="el" aria-label="Host" aria-describedby="el"></glass-a11y-swap-test-element>`);
  const result = await page.evaluate(async () => {
    const el = document.getElementById('el') as unknown as TestElement & { variant: number };
    const old = el.button;
    el.variant = 1;
    await el.updateComplete;
    const read = (button: HTMLButtonElement) => ({
      label: button.getAttribute('aria-label'),
      labelledby: button.hasAttribute('aria-labelledby'),
      describedby: button.hasAttribute('aria-describedby'),
    });
    return { same: old === el.button, old: read(old), current: read(el.button) };
  });
  expect(result.same).toBe(false);
  expect(result.old).toEqual({ label: null, labelledby: false, describedby: false });
  expect(result.current).toEqual({ label: 'Host', labelledby: false, describedby: true });
});

test('GlassLabelController: reconnecting a host re-applies the name without a dev warning', async () => {
  await mount(`<label for="el">Label</label><glass-a11y-test-element id="el" aria-label="Host"></glass-a11y-test-element>`);
  const result = await page.evaluate(async () => {
    const warnings: string[] = [];
    const original = console.warn;
    console.warn = (...args: unknown[]) => void warnings.push(args.join(' '));
    const el = document.getElementById('el') as TestElement;
    el.remove();
    document.body.append(el);
    await el.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 20));
    console.warn = original;
    return { warnings, label: el.button.getAttribute('aria-label'), labelledby: el.button.ariaLabelledByElements };
  });
  expect(result.warnings).toEqual([]);
  expect(result.label).toBe('Host');
  expect(result.labelledby).toBeNull();
  expect(await buttonNames()).toEqual(['Host']);
});

test('GlassLabelController: a moved host keeps its accessible name (label for and aria-labelledby)', async () => {
  await mount(
    `<label for="a">For label</label><glass-a11y-test-element id="a"></glass-a11y-test-element>
     <span id="n">By id</span><glass-a11y-test-element id="b" aria-labelledby="n"></glass-a11y-test-element>
     <div id="other"></div>`,
  );
  expect((await buttonNames()).sort()).toEqual(['By id', 'For label']);
  await page.evaluate(async () => {
    const other = document.getElementById('other')!;
    other.append(document.getElementById('a')!, document.getElementById('b')!);
    await Promise.all([...other.children].map((e) => (e as TestElement).updateComplete));
  });
  await settle();
  expect((await buttonNames()).sort()).toEqual(['By id', 'For label']);
  const lengths = await page.evaluate(() =>
    ['a', 'b'].map((id) => (document.getElementById(id) as TestElement).button.ariaLabelledByElements?.length ?? 0),
  );
  expect(lengths.every((length) => length > 0)).toBe(true);
});

test('GlassLabelController: a host moved into a different root is resolved in that root', async () => {
  await mount(`<span id="n">Outer</span><glass-a11y-test-element id="el" aria-labelledby="n"></glass-a11y-test-element><div id="shadow-host"></div>`);
  expect(await buttonNames()).toEqual(['Outer']);
  await page.evaluate(async () => {
    const root = document.getElementById('shadow-host')!.attachShadow({ mode: 'open' });
    root.innerHTML = '<span id="n">Inner</span>';
    const el = document.getElementById('el') as TestElement;
    root.append(el);
    await el.updateComplete;
  });
  await settle();
  expect(await buttonNames()).toEqual(['Inner']);
  await page.evaluate(async () => {
    const el = (document.getElementById('shadow-host')!.shadowRoot!.getElementById('el') ?? document.getElementById('el')) as TestElement;
    document.body.append(el);
    await el.updateComplete;
  });
  await settle();
  expect(await buttonNames()).toEqual(['Outer']);
});

test('wireLabel: a text change of the label updates the name without re-wiring', async () => {
  await mount(`<label for="el">One</label><glass-a11y-test-element id="el"></glass-a11y-test-element>`);
  expect(await buttonNames()).toEqual(['One']);
  await page.evaluate(() => {
    document.querySelector('label')!.firstChild!.textContent = 'Changed';
  });
  expect(await buttonNames()).toEqual(['Changed']);
});

test('wireLabel: one shared observer per root; unrelated changes cost nothing, a relevant one reads the labels once', async () => {
  await mount(
    Array.from({ length: 20 }, (_, i) => `<glass-a11y-test-element id="h${i}"></glass-a11y-test-element>`).join('') +
      `<p id="text">text</p>`,
  );
  const result = await page.evaluate(async () => {
    let calls = 0;
    for (const prototype of [Document.prototype, ShadowRoot.prototype]) {
      const original = prototype.querySelectorAll;
      prototype.querySelectorAll = function (this: ParentNode, selector: string) {
        calls++;
        return original.call(this, selector);
      } as typeof original;
    }
    const settleTask = () => new Promise((resolve) => setTimeout(resolve, 30));
    document.body.append(document.createElement('div'));
    document.getElementById('text')!.firstChild!.textContent = 'changed text';
    document.body.append(document.createTextNode('more'));
    await settleTask();
    const unrelated = calls;
    document.body.insertAdjacentHTML('afterbegin', '<label for="h3">Late label</label>');
    await settleTask();
    const relevant = calls - unrelated;
    const el = document.getElementById('h3') as TestElement;
    return { unrelated, relevant, labelled: el.button.ariaLabelledByElements?.length ?? 0 };
  });
  expect(result).toEqual({ unrelated: 0, relevant: 1, labelled: 1 });
  expect((await buttonNames()).filter((name) => name === 'Late label')).toHaveLength(1);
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
  // Media change events fire at the next rendering step, which can be late on a slow runner. Changes that
  // arrive together are reported as one call, so wait for each call before the next change.
  const callCount = (n: number) =>
    page.waitForFunction((count) => (window as unknown as { calls: unknown[] }).calls.length >= count, n);
  await emulate({ 'prefers-reduced-motion': 'reduce' });
  await callCount(1);
  await emulate({ 'prefers-reduced-motion': 'reduce', 'forced-colors': 'active' });
  await callCount(2);
  await emulate({ 'prefers-reduced-motion': 'reduce', 'forced-colors': 'active', 'prefers-reduced-transparency': 'reduce' });
  await callCount(3);
  await emulate({ 'prefers-reduced-motion': 'reduce', 'forced-colors': 'active', 'prefers-reduced-transparency': 'reduce', 'prefers-contrast': 'more' });
  await callCount(4);
  const calls = await page.evaluate(() => (window as unknown as { calls: unknown[] }).calls);
  expect(calls).toEqual([
    { motion: 'reduced', reducedTransparency: false, moreContrast: false, forcedColors: false },
    { motion: 'reduced', reducedTransparency: false, moreContrast: false, forcedColors: true },
    { motion: 'reduced', reducedTransparency: true, moreContrast: false, forcedColors: true },
    { motion: 'reduced', reducedTransparency: true, moreContrast: true, forcedColors: true },
  ]);
  await page.evaluate(() => {
    (window as unknown as { stop: () => void }).stop();
    // A probe listener added after the stop: once it fires, the stopped listeners would have fired too.
    const probe = matchMedia('(prefers-reduced-motion: reduce)');
    (window as unknown as { probed: Promise<void> }).probed = new Promise((resolve) =>
      probe.addEventListener('change', () => resolve(), { once: true }),
    );
  });
  await emulate({});
  await page.evaluate(() => (window as unknown as { probed: Promise<void> }).probed);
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
  await renderedMotion('reduced');
  const second = await page.evaluate(async () => {
    const el = document.getElementById('el') as TestElement;
    await el.updateComplete;
    return { renders: el.renders, motion: el.seen!.motion };
  });
  expect(second).toEqual({ renders: 2, motion: 'reduced' });
  // The host's own attribute fires no config event, but each render reads the preferences again.
  const own = await page.evaluate(async () => {
    const el = document.getElementById('el') as TestElement;
    el.setAttribute('motion', 'none');
    await el.updateComplete;
    const set = el.seen!.motion;
    el.removeAttribute('motion');
    await el.updateComplete;
    return { set, removed: el.seen!.motion };
  });
  expect(own).toEqual({ set: 'none', removed: 'reduced' });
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

test('preferences: the controller sees a change after the host attribute was removed (one last-seen value)', async () => {
  await mount(`<glass-a11y-test-element id="el" motion="reduced"></glass-a11y-test-element>`);
  const removed = await page.evaluate(async () => {
    const el = document.getElementById('el') as TestElement;
    const before = el.seen!.motion;
    el.removeAttribute('motion');
    await el.updateComplete;
    return { before, seen: el.seen!.motion, renders: el.renders };
  });
  expect(removed).toMatchObject({ before: 'reduced', seen: 'full' });
  await emulate({ 'prefers-reduced-motion': 'reduce' });
  await renderedMotion('reduced');
  const after = await page.evaluate(async () => {
    const el = document.getElementById('el') as TestElement;
    await el.updateComplete;
    return { seen: el.seen!.motion, renders: el.renders };
  });
  expect(after.seen).toBe('reduced');
  expect(after.renders).toBeGreaterThan(removed.renders);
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
    await window.__waitFor(() => [...document.querySelectorAll('[data-glass-announcer]')].every((region) => region.textContent !== ''));
  });
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`)).toEqual([]);
});
