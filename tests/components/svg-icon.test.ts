// glass-svg-icon (S02, D: S02-a): the `svg` string source, the allow-list cleaning, the slot fallback, no re-parse, box size.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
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
      lib: { entry: fileURLToPath(new URL('./svg-icon-fixture.ts', import.meta.url)), formats: ['iife'], name: 'fixture' },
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
  context = await browser.newContext();
  page = await context.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: code });
});

afterEach(async () => {
  await context.close();
});

const NS = 'xmlns="http://www.w3.org/2000/svg"';

/** Defines the tags, adds one `glass-svg-icon#i` with the string and optional light DOM, and waits for the update. */
async function mountIcon(svg: unknown, light = '', attributes = '') {
  await page.evaluate(
    async ([value, content, attrs]) => {
      window.glassSvgIcon.defineAll();
      document.body.innerHTML = `<glass-svg-icon id="i" ${attrs}>${content}</glass-svg-icon>`;
      const icon = document.querySelector('#i') as HTMLElement & { svg: unknown; updateComplete: Promise<unknown> };
      icon.svg = value;
      await icon.updateComplete;
    },
    [svg, light, attributes] as const,
  );
}

/** What the shadow root of `#i` holds: the markup of the drawing, and whether the slot is rendered. */
function shadow() {
  return page.evaluate(() => {
    const base = document.querySelector('#i')!.shadowRoot!.querySelector('.base')!;
    const svg = base.querySelector(':scope > svg');
    return { html: base.innerHTML, svg: svg?.outerHTML ?? null, slot: !!base.querySelector('slot') };
  });
}

/** True when any element in the drawing has this attribute name. */
function hasAttribute(name: string) {
  return page.evaluate((n) => !!document.querySelector('#i')!.shadowRoot!.querySelector(`.base [${CSS.escape(n)}]`), name);
}

function count(selector: string) {
  return page.evaluate((s) => document.querySelector('#i')!.shadowRoot!.querySelectorAll(`.base ${s}`).length, selector);
}

test('S02-1: a valid string draws the svg and not the slot', async () => {
  await mountIcon(
    `<svg ${NS} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 12h16"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>`,
  );
  const s = await shadow();
  expect(s.svg).not.toBeNull();
  expect(s.slot).toBe(false);
  expect(await count('path')).toBe(1);
  expect(await count('circle')).toBe(1);
  expect(await page.evaluate(() => document.querySelector('#i')!.shadowRoot!.querySelector('.base > svg')!.getAttribute('viewBox'))).toBe('0 0 24 24');
  expect(await page.evaluate(() => document.querySelector('#i')!.shadowRoot!.querySelector('.base > svg')!.getAttribute('stroke'))).toBe('currentColor');
});

test('S02-2: currentColor follows the text colour of the host', async () => {
  await mountIcon(`<svg ${NS} viewBox="0 0 24 24"><rect width="24" height="24" fill="currentColor"/></svg>`);
  const fill = await page.evaluate(() => {
    const host = document.querySelector('#i') as HTMLElement;
    host.style.color = 'rgb(1, 2, 3)';
    return getComputedStyle(host.shadowRoot!.querySelector('rect')!).fill;
  });
  expect(fill).toBe('rgb(1, 2, 3)');
});

/** A PNG of the icon `#i` as it is painted. */
function shot() {
  return page.locator('#i').screenshot();
}

test('S02-3: gradients, clip paths and their local references are kept', async () => {
  await mountIcon(
    `<svg ${NS} viewBox="0 0 24 24"><defs><linearGradient id="g" gradientUnits="objectBoundingBox"><stop offset="0" stop-color="red"/><stop offset="1" stop-color="blue"/></linearGradient><clipPath id="c"><rect width="10" height="10"/></clipPath></defs><rect id="x" width="24" height="24" fill="url(#g)" clip-path="url(#c)"/><use href="#x"/></svg>`,
  );
  expect(await count('linearGradient')).toBe(1);
  expect(await count('stop')).toBe(2);
  expect(await count('clipPath')).toBe(1);
  expect(await count('rect[fill="url(#g)"]')).toBe(1);
  expect(await count('rect[clip-path="url(#c)"]')).toBe(1);
  expect(await count('use[href="#x"]')).toBe(1);
});

test('S02-3b: use href="#x" resolves inside the shadow root', async () => {
  await mountIcon(`<svg ${NS} viewBox="0 0 24 24"><defs><rect id="x" width="24" height="24" fill="red"/></defs><use href="#x"/></svg>`);
  const box = await page.evaluate(() => {
    const r = document.querySelector('#i')!.shadowRoot!.querySelector('use')!.getBoundingClientRect();
    return [r.width, r.height];
  });
  expect(box[0]).toBeGreaterThan(0);
  expect(box[1]).toBeGreaterThan(0);
  const used = await shot();
  await mountIcon(`<svg ${NS} viewBox="0 0 24 24"><defs><rect id="x" width="24" height="24" fill="red"/></defs></svg>`);
  expect(used.equals(await shot())).toBe(false);
});

test('S02-3c: fill="url(#g)" resolves to the gradient inside the shadow root', async () => {
  const fill = (paint: string) =>
    `<svg ${NS} viewBox="0 0 24 24"><defs><linearGradient id="g"><stop offset="0" stop-color="red"/><stop offset="1" stop-color="blue"/></linearGradient></defs><rect width="24" height="24" fill="${paint}"/></svg>`;
  await mountIcon(fill('url(#g)'));
  const painted = await shot();
  await mountIcon(fill('none'));
  const empty = await shot();
  // An unresolved paint server draws nothing, like `none`.
  expect(painted.equals(empty)).toBe(false);
});

test('S02-3d: mask="url(#m)" resolves inside the shadow root', async () => {
  const masked = (attribute: string) =>
    `<svg ${NS} viewBox="0 0 24 24"><defs><mask id="m"><rect width="12" height="24" fill="white"/></mask></defs><rect width="24" height="24" fill="red" ${attribute}/></svg>`;
  await mountIcon(masked('mask="url(#m)"'));
  const withMask = await shot();
  await mountIcon(masked(''));
  const without = await shot();
  await mountIcon(masked('display="none"'));
  const hidden = await shot();
  // A resolved mask shows the left half: neither the whole rect (reference ignored) nor nothing (reference failed).
  expect(withMask.equals(without)).toBe(false);
  expect(withMask.equals(hidden)).toBe(false);
});

test('S02-4: <script> is removed with its content and does not run', async () => {
  await page.evaluate(() => ((window as unknown as { ran?: boolean }).ran = undefined));
  await mountIcon(`<svg ${NS} viewBox="0 0 24 24"><script>window.ran = true</script><path d="M0 0h1"/></svg>`);
  expect(await count('script')).toBe(0);
  expect(await count('path')).toBe(1);
  expect(await page.evaluate(() => (window as unknown as { ran?: boolean }).ran)).toBeUndefined();
});

test('S02-5: on* attributes are removed and do not run', async () => {
  await page.evaluate(() => ((window as unknown as { ran?: boolean }).ran = undefined));
  await mountIcon(
    `<svg ${NS} viewBox="0 0 24 24" onload="window.ran = true"><circle cx="1" cy="1" r="1" onclick="window.ran = true" onmouseover="window.ran = true"/></svg>`,
  );
  expect(await hasAttribute('onload')).toBe(false);
  expect(await hasAttribute('onclick')).toBe(false);
  expect(await hasAttribute('onmouseover')).toBe(false);
  expect(await count('circle')).toBe(1);
  await page.evaluate(() => document.querySelector('#i')!.shadowRoot!.querySelector('circle')!.dispatchEvent(new MouseEvent('click')));
  expect(await page.evaluate(() => (window as unknown as { ran?: boolean }).ran)).toBeUndefined();
});

test('S02-6: <foreignObject> with HTML is removed with its children', async () => {
  await mountIcon(`<svg ${NS} viewBox="0 0 24 24"><foreignObject width="10" height="10"><div xmlns="http://www.w3.org/1999/xhtml"><img src="x" onerror="window.ran = true"/></div></foreignObject><path d="M0 0h1"/></svg>`);
  expect(await count('foreignObject')).toBe(0);
  expect(await count('div')).toBe(0);
  expect(await count('img')).toBe(0);
  expect(await count('path')).toBe(1);
});

test('S02-7: <a href="javascript:..."> is removed, also with the xlink namespace', async () => {
  await mountIcon(
    `<svg ${NS} xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24"><a href="javascript:window.ran=true"><path d="M0 0h1"/></a><a xlink:href="javascript:window.ran=true"><path d="M0 0h2"/></a><path d="M0 0h3"/></svg>`,
  );
  expect(await count('a')).toBe(0);
  expect(await count('path')).toBe(1);
  expect(await page.evaluate(() => document.querySelector('#i')!.shadowRoot!.querySelector('.base')!.innerHTML.includes('javascript'))).toBe(false);
});

test('S02-8: javascript: in a kept href is removed, hidden by whitespace or case too', async () => {
  await mountIcon(
    `<svg ${NS} xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24"><use id="a" href="JaVa&#9;script:window.ran=true"/><use id="b" xlink:href="#a"/><use id="c" xlink:href="javascript:window.ran=true"/></svg>`,
  );
  expect(await count('use#a[href]')).toBe(0);
  expect(await count('use#c')).toBe(1);
  expect(await page.evaluate(() => document.querySelector('#i')!.shadowRoot!.querySelector('use#c')!.attributes.length)).toBe(1);
  expect(await page.evaluate(() => document.querySelector('#i')!.shadowRoot!.querySelector('.base')!.innerHTML.toLowerCase().includes('script:'))).toBe(false);
});

test('S02-9: use href to another document is removed, a local one is kept', async () => {
  await mountIcon(
    `<svg ${NS} viewBox="0 0 24 24"><symbol id="x"><path d="M0 0h1"/></symbol><use id="u1" href="https://example.com/a.svg#x"/><use id="u2" href="//example.com/a.svg#x"/><use id="u3" href="a.svg#x"/><use id="u4" href="#x"/></svg>`,
  );
  expect(await count('use#u1[href]')).toBe(0);
  expect(await count('use#u2[href]')).toBe(0);
  expect(await count('use#u3[href]')).toBe(0);
  expect(await count('use#u4[href="#x"]')).toBe(1);
});

test('S02-10: url() that leaves the document is removed, url(#id) is kept', async () => {
  await mountIcon(
    `<svg ${NS} viewBox="0 0 24 24"><defs><linearGradient id="g"/></defs><rect id="r1" width="1" height="1" fill="url(https://example.com/a.svg#g)"/><rect id="r2" width="1" height="1" fill="url(#g)"/><rect id="r3" width="1" height="1" fill="url(#g) url(https://example.com/x)"/><rect id="r4" width="1" height="1" stroke="URL( 'data:image/svg+xml,x' )"/><rect id="r5" width="1" height="1" mask="url('#m')"/></svg>`,
  );
  expect(await count('#r1[fill]')).toBe(0);
  expect(await count('#r2[fill="url(#g)"]')).toBe(1);
  expect(await count('#r3[fill]')).toBe(0);
  expect(await count('#r4[stroke]')).toBe(0);
  expect(await count(`#r5[mask="url('#m')"]`)).toBe(1);
});

test('S02-11: <style> and the style attribute are removed', async () => {
  await mountIcon(
    `<svg ${NS} viewBox="0 0 24 24" style="background: url(https://example.com/x)"><style>rect { fill: red }</style><rect id="r" width="24" height="24" style="fill: red" class="big" fill="blue"/></svg>`,
  );
  expect(await count('style')).toBe(0);
  expect(await hasAttribute('style')).toBe(false);
  expect(await hasAttribute('class')).toBe(false);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('#i')!.shadowRoot!.querySelector('#r')!).fill)).toBe('rgb(0, 0, 255)');
});

test('S02-12: <animate>, <set>, <animateTransform> and other unlisted elements are removed', async () => {
  await mountIcon(
    `<svg ${NS} viewBox="0 0 24 24"><rect width="1" height="1"><animate attributeName="fill" to="red"/><set attributeName="href" to="javascript:window.ran=true"/><animateTransform attributeName="transform" type="rotate" to="90"/></rect><title>t</title><desc>d</desc><text>x</text><image href="https://example.com/a.png"/><iframe/><path d="M0 0h1"/></svg>`,
  );
  for (const name of ['animate', 'set', 'animateTransform', 'title', 'desc', 'text', 'image', 'iframe']) {
    expect(await count(name), name).toBe(0);
  }
  expect(await count('rect')).toBe(1);
  expect(await count('path')).toBe(1);
});

test('S02-13: attributes that are not on the list are removed (aria-*, role, class, id kept)', async () => {
  await mountIcon(
    `<svg ${NS} viewBox="0 0 24 24" role="img" aria-label="x" class="a" data-x="1" tabindex="0" xml:space="preserve"><path id="p" d="M0 0h1" aria-hidden="false" focusable="true"/></svg>`,
  );
  for (const name of ['role', 'aria-label', 'class', 'data-x', 'tabindex', 'aria-hidden', 'focusable', 'xml:space']) {
    expect(await hasAttribute(name), name).toBe(false);
  }
  expect(await count('path#p')).toBe(1);
});

test('S02-14: invalid markup draws nothing and the slot shows', async () => {
  await mountIcon(`<svg ${NS} viewBox="0 0 24 24"><path d="M0 0h1"></svg>`, '<svg id="own" viewBox="0 0 24 24"><circle r="1"/></svg>');
  const s = await shadow();
  expect(s.svg).toBeNull();
  expect(s.slot).toBe(true);
  expect(await count('path')).toBe(0);
});

test('S02-15: a root that is not <svg> (or has another namespace) draws nothing and the slot shows', async () => {
  for (const markup of [
    '<div xmlns="http://www.w3.org/1999/xhtml">x</div>',
    `<g ${NS}><path d="M0 0h1"/></g>`,
    '<g viewBox="0 0 24 24"><path d="M0 0h1"/></g>',
    'just text',
    '<svg xmlns="http://example.com/other"><path d="M0 0h1"/></svg>',
    `<svg ${NS} viewBox="0 0 24 24"><path d="M0 0h1"></svg>`,
    '<div><path d="M0 0h1"></div>',
  ]) {
    await mountIcon(markup);
    const s = await shadow();
    expect(s.svg, markup).toBeNull();
    expect(s.slot, markup).toBe(true);
  }
});

test('S02-15b: a root <svg> without xmlns draws, as real SVG elements', async () => {
  await mountIcon('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M4 12h16"/><circle cx="12" cy="12" r="3"></circle></svg>');
  const s = await shadow();
  expect(s.svg).not.toBeNull();
  expect(s.slot).toBe(false);
  expect(await count('path')).toBe(1);
  expect(await count('circle')).toBe(1);
  const real = await page.evaluate(() => {
    const svg = document.querySelector('#i')!.shadowRoot!.querySelector('.base > svg')!;
    return (
      svg instanceof SVGSVGElement &&
      svg.querySelector('path') instanceof SVGPathElement &&
      svg.getAttribute('viewBox') === '0 0 24 24' &&
      svg.ownerDocument === document
    );
  });
  expect(real).toBe(true);
});

test('S02-15c: a root <svg> without xmlns is cleaned the same way and runs nothing', async () => {
  await page.evaluate(() => ((window as unknown as { ran?: boolean }).ran = undefined));
  await mountIcon(
    `<svg viewBox="0 0 24 24" onload="window.ran = true" style="fill: red"><script>window.ran = true</script><foreignObject><img src="x" onerror="window.ran = true"/></foreignObject><a href="javascript:window.ran=true"><path d="M0 0h2"/></a><rect id="r" width="24" height="24" mask="image-set(&quot;http://evil.test/x.png&quot; 1x)" fill="url(http://evil.test/x.svg#g)" onclick="window.ran = true"/><use id="u" href="http://evil.test/a.svg#x"/><path d="M0 0h1"/></svg>`,
  );
  expect(await count('script')).toBe(0);
  expect(await count('foreignObject')).toBe(0);
  expect(await count('img')).toBe(0);
  expect(await count('a')).toBe(0);
  expect(await count('path')).toBe(1);
  expect(await count('rect')).toBe(1);
  for (const name of ['onload', 'onclick', 'style', 'mask', 'fill', 'href']) expect(await hasAttribute(name), name).toBe(false);
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(await page.evaluate(() => (window as unknown as { ran?: boolean }).ran)).toBeUndefined();
});

test('S02-15d: without xmlns, an undeclared xlink prefix or an unclosed element still draws, with the same cleaning', async () => {
  await mountIcon('<svg viewBox="0 0 24 24"><path id="a" d="M0 0h1"/><use id="u1" xlink:href="#a"/><use id="u2" xlink:href="https://evil.test/a.svg#a"/></svg>');
  expect((await shadow()).svg).not.toBeNull();
  expect(await count('path')).toBe(1);
  // The HTML parser puts `xlink:href` in the xlink namespace: the same `#id` rule keeps the local one and drops the other.
  expect(await page.evaluate(() => document.querySelector('#i')!.shadowRoot!.querySelector('#u1')!.getAttributeNS('http://www.w3.org/1999/xlink', 'href'))).toBe('#a');
  expect(await page.evaluate(() => document.querySelector('#i')!.shadowRoot!.querySelector('#u2')!.attributes.length)).toBe(1);

  await mountIcon('<svg viewBox="0 0 24 24" onload="window.ran = true"><path d="M0 0h1"><circle cx="1" cy="1" r="1" fill="image-set(&quot;http://evil.test/x.png&quot; 1x)"></svg>');
  expect((await shadow()).svg).not.toBeNull();
  expect(await count('path')).toBe(1);
  expect(await hasAttribute('onload')).toBe(false);
  expect(await hasAttribute('fill')).toBe(false);
  const real = await page.evaluate(() => document.querySelector('#i')!.shadowRoot!.querySelector('.base > svg path') instanceof SVGPathElement);
  expect(real).toBe(true);
});

test('S02-28: a drawing without viewBox but with width and height scales with the box', async () => {
  const markup = `<svg ${NS} width="24" height="24"><rect width="24" height="24" fill="red"/></svg>`;
  const sizes: number[] = [];
  for (const [style, scale] of [['footnote', 'small'], ['large-title', 'large']]) {
    await mountIcon(markup, '', `text-style="${style}" scale="${scale}"`);
    const m = await page.evaluate(() => {
      const root = document.querySelector('#i')!.shadowRoot!;
      return {
        viewBox: root.querySelector('.base > svg')!.getAttribute('viewBox'),
        host: document.querySelector('#i')!.getBoundingClientRect().width,
        rect: root.querySelector('rect')!.getBoundingClientRect().width,
      };
    });
    expect(m.viewBox).toBe('0 0 24 24');
    expect(m.rect).toBeCloseTo(m.host, 1);
    sizes.push(m.host);
  }
  expect(sizes[1]).toBeGreaterThan(sizes[0]!);
  await mountIcon(`<svg ${NS} width="abc" height="24"><rect width="1" height="1"/></svg>`);
  expect(await page.evaluate(() => document.querySelector('#i')!.shadowRoot!.querySelector('.base > svg')!.hasAttribute('viewBox'))).toBe(false);
  await mountIcon(`<svg ${NS} viewBox="0 0 10 10" width="24" height="24"><rect width="1" height="1"/></svg>`);
  expect(await page.evaluate(() => document.querySelector('#i')!.shadowRoot!.querySelector('.base > svg')!.getAttribute('viewBox'))).toBe('0 0 10 10');
});

test('S02-29: a use bomb is cut: use inside referenceable elements and use beyond the cap are removed, and it renders fast', async () => {
  let symbols = '<symbol id="s0"><rect width="1" height="1"/></symbol>';
  for (let k = 1; k <= 30; k += 1) symbols += `<symbol id="s${k}"><use href="#s${k - 1}"/><use href="#s${k - 1}" x="1"/></symbol>`;
  const started = Date.now();
  await mountIcon(`<svg ${NS} viewBox="0 0 24 24"><defs>${symbols}</defs><use href="#s30"/></svg>`);
  await shot();
  expect(Date.now() - started).toBeLessThan(5000);
  expect(await count('symbol use')).toBe(0);
  expect(await count('use')).toBe(1);

  let many = '<rect id="r" width="1" height="1"/>';
  for (let k = 0; k < 50; k += 1) many += `<use href="#r" x="${k}"/>`;
  await mountIcon(`<svg ${NS} viewBox="0 0 24 24">${many}</svg>`);
  expect(await count('use')).toBe(32);
  await mountIcon(`<svg ${NS} viewBox="0 0 24 24"><g id="a"><use href="#b"/></g><rect id="b" width="1" height="1"/><use href="#a"/></svg>`);
  expect(await count('g use')).toBe(0);
  expect(await count('svg > use')).toBe(1);
});

/** Draws `<rect id="r" ATTRIBUTE="VALUE">` and returns the kept value of the attribute, or null when it was removed. */
async function keptValue(attribute: string, value: string): Promise<string | null> {
  await mountIcon(`<svg ${NS} viewBox="0 0 24 24"><defs><mask id="m"/><clipPath id="c"/><linearGradient id="g"/></defs><rect id="r" width="1" height="1" ${attribute}="${value}"/></svg>`);
  return page.evaluate((a) => document.querySelector('#i')!.shadowRoot!.querySelector('#r')!.getAttribute(a), attribute);
}

const FETCHING_VALUES = [
  'image-set(&quot;http://evil.test/x.png&quot; 1x)',
  'IMAGE-SET(&quot;http://evil.test/x.png&quot; 1x)',
  '-webkit-image-set(url(http://evil.test/x.png) 1x)',
  'url(#m), image-set(&quot;http://evil.test/x.png&quot; 1x)',
  'url(#m),image-set(&quot;http://evil.test/x.png&quot; 1x)',
  'cross-fade(url(#m), url(http://evil.test/x.png), 50%)',
  'Cross-Fade(url(#m), url(#m), 50%)',
  'image(&quot;http://evil.test/x.png&quot;)',
  'url(&quot;http://evil.test/x.png&quot;)',
  'url(http://evil.test/x.png)',
  'URL( http://evil.test/x.png )',
  'url(//evil.test/x.png)',
  'url(data:image/svg+xml,x)',
  'url(#m), url(#m)',
  'url(#m) url(#m)',
  'url(#m) red',
  'url(#m), none',
  'rgb(url(#m))',
  'rgb(image-set(&quot;http://evil.test/x.png&quot; 1x))',
  'red, blue',
  'none none',
  '  ',
  '',
  'url(#m',
  'url(#m)x',
  'url(#a&#92;29 )',
  'u&#92;72l(http://evil.test/x.png)',
  'element(#m)',
  'paint(x)',
];

for (const attribute of ['mask', 'clip-path', 'fill', 'stroke']) {
  test(`S02-25: ${attribute} keeps only a plain value or one url(#id); fetching functions and lists are removed`, async () => {
    for (const value of FETCHING_VALUES) {
      expect(await keptValue(attribute, value), `${attribute}="${value}"`).toBeNull();
    }
  });
}

test('S02-26: safe paint and reference values are kept', async () => {
  for (const attribute of ['fill', 'stroke']) {
    for (const value of ['none', 'NONE', ' none ', 'currentColor', 'currentcolor', 'red', 'transparent', '#fff', '#FF00ff80', 'rgb(1, 2, 3)', 'rgba(1 2 3 / 50%)', 'hsl(10 20% 30%)', 'url(#g)', 'URL(#g)', ' url( #g ) ', "url('#g')", 'url( &quot;#g&quot; )']) {
      expect(await keptValue(attribute, value), `${attribute}="${value}"`).toBe(value.replaceAll('&quot;', '"'));
    }
  }
  for (const attribute of ['mask', 'clip-path']) {
    for (const value of ['none', 'url(#m)', 'URL( #m )', "url('#m')", ' url(#m) ']) {
      expect(await keptValue(attribute, value), `${attribute}="${value}"`).toBe(value);
    }
    // A colour means nothing for a reference attribute.
    expect(await keptValue(attribute, 'red'), attribute).toBeNull();
  }
});

test('S02-27: stop-color takes only a plain colour, the style attribute is never kept', async () => {
  expect(await keptValue('stop-color', 'currentColor')).toBe('currentColor');
  expect(await keptValue('stop-color', 'url(http://evil.test/x.png)')).toBeNull();
  expect(await keptValue('stop-color', 'image-set(&quot;http://evil.test/x.png&quot; 1x)')).toBeNull();
  for (const value of ['mask: image-set(&quot;http://evil.test/x.png&quot; 1x)', 'fill: red', 'mask-image: url(#m)']) {
    expect(await keptValue('style', value), value).toBeNull();
  }
  for (const attribute of ['filter', 'marker-start', 'cursor']) {
    expect(await keptValue(attribute, 'url(#m)'), attribute).toBeNull();
  }
});

test('S02-16: null, undefined, empty and non-string values show the slot without an error', async () => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  for (const value of [null, undefined, '', '   ', 5, {}]) {
    await mountIcon(value);
    const s = await shadow();
    expect(s.svg, String(value)).toBeNull();
    expect(s.slot, String(value)).toBe(true);
  }
  expect(errors).toEqual([]);
});

test('S02-17: the string wins over the slotted svg, and clearing it shows the slot again', async () => {
  await mountIcon(`<svg ${NS} viewBox="0 0 24 24"><path d="M0 0h1"/></svg>`, '<svg id="own" viewBox="0 0 24 24"><circle r="1"/></svg>');
  expect((await shadow()).slot).toBe(false);
  expect(await count('path')).toBe(1);
  for (const cleared of [undefined, null, '']) {
    await page.evaluate(async (value) => {
      const icon = document.querySelector('#i') as HTMLElement & { svg: unknown; updateComplete: Promise<unknown> };
      icon.svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h1"/></svg>`;
      await icon.updateComplete;
      icon.svg = value;
      await icon.updateComplete;
    }, cleared);
    const s = await shadow();
    expect(s.svg).toBeNull();
    expect(s.slot).toBe(true);
    const assigned = await page.evaluate(() => (document.querySelector('#i')!.shadowRoot!.querySelector('slot') as HTMLSlotElement).assignedElements().length);
    expect(assigned).toBe(1);
  }
});

test('S02-18: a value set before the element is defined and upgraded shows', async () => {
  await page.evaluate(async () => {
    // Created and set while `glass-svg-icon` is still an unknown element: `svg` is a plain own property of the element.
    const icon = document.createElement('glass-svg-icon') as HTMLElement & { svg: string; updateComplete?: Promise<unknown> };
    icon.id = 'i';
    icon.svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h1"/></svg>';
    document.body.append(icon);
    if (icon.updateComplete) throw new Error('the element was upgraded too early');
    window.glassSvgIcon.defineAll();
    await customElements.whenDefined('glass-svg-icon');
    await icon.updateComplete;
  });
  expect((await shadow()).svg).not.toBeNull();
  expect(await count('path')).toBe(1);
});

test('S02-19: a value set right after connecting, before the first render, shows', async () => {
  await page.evaluate(async () => {
    window.glassSvgIcon.defineAll();
    document.body.innerHTML = '<glass-svg-icon id="i"></glass-svg-icon>';
    const icon = document.querySelector('#i') as HTMLElement & { svg: string; updateComplete: Promise<unknown> };
    icon.svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h1"/></svg>';
    await icon.updateComplete;
  });
  expect((await shadow()).svg).not.toBeNull();
});

test('S02-20: text-style, scale, label, flip-rtl and other changes do not parse again', async () => {
  await mountIcon(`<svg ${NS} viewBox="0 0 24 24"><path d="M0 0h1"/></svg>`);
  const parses = await page.evaluate(async () => {
    const original = DOMParser.prototype.parseFromString;
    let calls = 0;
    DOMParser.prototype.parseFromString = function (this: DOMParser, ...args: Parameters<typeof original>) {
      calls += 1;
      return original.apply(this, args);
    };
    try {
      const icon = document.querySelector('#i') as HTMLElement & { updateComplete: Promise<unknown> };
      const before = icon.shadowRoot!.querySelector('.base > svg');
      for (const [name, value] of [['text-style', 'title-1'], ['scale', 'large'], ['label', 'Ring'], ['flip-rtl', ''], ['platform', 'macos']]) {
        icon.setAttribute(name!, value!);
        await icon.updateComplete;
      }
      return { calls, same: icon.shadowRoot!.querySelector('.base > svg') === before };
    } finally {
      DOMParser.prototype.parseFromString = original;
    }
  });
  expect(parses.calls).toBe(0);
  expect(parses.same).toBe(true);
});

test('S02-21: a new string parses once', async () => {
  await mountIcon(`<svg ${NS} viewBox="0 0 24 24"><path d="M0 0h1"/></svg>`);
  const calls = await page.evaluate(async () => {
    const original = DOMParser.prototype.parseFromString;
    let n = 0;
    DOMParser.prototype.parseFromString = function (this: DOMParser, ...args: Parameters<typeof original>) {
      n += 1;
      return original.apply(this, args);
    };
    try {
      const icon = document.querySelector('#i') as HTMLElement & { svg: string; updateComplete: Promise<unknown> };
      icon.svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle r="1"/></svg>';
      await icon.updateComplete;
      icon.setAttribute('scale', 'small');
      await icon.updateComplete;
      return n;
    } finally {
      DOMParser.prototype.parseFromString = original;
    }
  });
  expect(calls).toBe(1);
});

test('S02-22: the box equals glass-tabler-icon at the same text style and scale, and the drawing fills it', async () => {
  const cases = [
    ['ios', 'body', 'medium'],
    ['ios', 'title-1', 'large'],
    ['macos', 'footnote', 'small'],
    ['macos', 'headline', 'medium'],
  ] as const;
  for (const [platform, style, scale] of cases) {
    const sizes = await page.evaluate(
      async ([p, st, sc]) => {
        window.glassSvgIcon.defineAll();
        document.body.innerHTML = `<glass-tabler-icon id="t" platform="${p}" text-style="${st}" scale="${sc}"></glass-tabler-icon><glass-svg-icon id="i" platform="${p}" text-style="${st}" scale="${sc}"></glass-svg-icon>`;
        const icon = document.querySelector('#i') as HTMLElement & { svg: string; updateComplete: Promise<unknown> };
        icon.svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="99" height="3"><circle cx="12" cy="12" r="10"/></svg>';
        await icon.updateComplete;
        const tabler = document.querySelector('#t')!.getBoundingClientRect();
        const own = icon.getBoundingClientRect();
        const drawing = icon.shadowRoot!.querySelector('.base > svg')!.getBoundingClientRect();
        return { tabler: [tabler.width, tabler.height], own: [own.width, own.height], drawing: [drawing.width, drawing.height] };
      },
      [platform, style, scale] as const,
    );
    expect(sizes.own[0], `${platform} ${style} ${scale}`).toBeCloseTo(sizes.tabler[0]!, 2);
    expect(sizes.own[1], `${platform} ${style} ${scale}`).toBeCloseTo(sizes.tabler[1]!, 2);
    expect(sizes.drawing[0]).toBeCloseTo(sizes.own[0]!, 2);
    expect(sizes.drawing[1]).toBeCloseTo(sizes.own[1]!, 2);
  }
});

test('S02-23: the accessible name comes from label only; the drawing is hidden from assistive technology', async () => {
  await mountIcon(`<svg ${NS} viewBox="0 0 24 24" role="img" aria-label="Own shape"><path d="M0 0h1"/></svg>`, '', 'label="Ring"');
  const base = await page.evaluate(() => document.querySelector('#i')!.shadowRoot!.querySelector('.base')!.getAttribute('aria-hidden'));
  expect(base).toBe('true');
  expect(await hasAttribute('aria-label')).toBe(false);
  expect(await hasAttribute('role')).toBe(false);
});

test('S02-24: the rendered svg is a real SVG element in the SVG namespace', async () => {
  await mountIcon(`<svg ${NS} viewBox="0 0 24 24"><path d="M0 0h1"/></svg>`);
  const ok = await page.evaluate(() => {
    const svg = document.querySelector('#i')!.shadowRoot!.querySelector('.base > svg')!;
    const path = svg.querySelector('path')!;
    return svg instanceof SVGSVGElement && path instanceof SVGPathElement && svg.ownerDocument === document;
  });
  expect(ok).toBe(true);
});
