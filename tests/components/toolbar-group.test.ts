// glass-toolbar-group (S32 C5-04): role and name, the merge into one capsule and the split back, the roving focus of the bar
// that covers the items of a group, the overflow of a group as a whole, a standalone group, axe.
// BROWSER=webkit or BROWSER=firefox runs the same tests in that engine. Default: chromium.
import { expect } from 'bun:test';
import { axeViolations } from '../visual/support/axe';
import { toolbarHarness } from './toolbar-harness';

const { test, mount, settle, page, errors } = toolbarHarness();

const GROUP = (id: string, label = 'Text style') =>
  `<glass-toolbar-group id="${id}" label="${label}"><glass-button id="${id}0" variant="glass">Bold</glass-button><glass-button id="${id}1" variant="glass">Italic</glass-button></glass-toolbar-group>`;

/** The merged shapes of an effect group (a bar or a group), as boxes. */
const shapes = (id: string) =>
  page().evaluate(
    (host) =>
      [...document.getElementById(host)!.shadowRoot!.querySelectorAll('.shapes > glass-surface')].map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height };
      }),
    id,
  );

const box = (id: string) =>
  page().evaluate((target) => {
    const r = document.getElementById(target)!.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  }, id);

test('role and name: a group named by its label; aria-label wins over it', async () => {
  await mount(`${GROUP('g')}<glass-toolbar-group id="h" label="Label" aria-label="Aria"><glass-button variant="glass">A</glass-button></glass-toolbar-group>`);
  expect(
    await page().evaluate(() =>
      ['g', 'h'].map((id) => {
        const el = document.getElementById(id) as unknown as { internals: ElementInternals } & HTMLElement;
        return { role: el.internals.role, name: el.internals.ariaLabel, attribute: el.getAttribute('role') };
      }),
    ),
  ).toEqual([
    { role: 'group', name: 'Text style', attribute: null },
    { role: 'group', name: 'Label', attribute: null },
  ]);
  if ((process.env.BROWSER ?? 'chromium') === 'chromium') {
    const session = await page().context().newCDPSession(page());
    const { nodes } = (await session.send('Accessibility.getFullAXTree')) as { nodes: { role?: { value: string }; name?: { value: string } }[] };
    expect(nodes.filter((node) => node.role?.value === 'group' && node.name?.value === 'Text style').length).toBe(1);
    expect(nodes.filter((node) => node.role?.value === 'group' && node.name?.value === 'Aria').length).toBe(1);
  }
  expect(errors()).toEqual([]);
});

test('standalone it is a button group: the glass buttons merge into one capsule, Tab moves through every button, no gap', async () => {
  await mount(`<button id="before">Before</button>${GROUP('g')}<button id="after">After</button>`);
  const list = await shapes('g');
  expect(list).toHaveLength(1);
  const group = await box('g');
  expect(Math.abs(list[0]!.w - group.w)).toBeLessThan(1.5);
  await page().focus('#before');
  await page().keyboard.press('Tab');
  expect(await page().evaluate(() => document.activeElement?.id)).toBe('g0');
  await page().keyboard.press('Tab');
  expect(await page().evaluate(() => document.activeElement?.id)).toBe('g1');
  await page().keyboard.press('ArrowRight');
  expect(await page().evaluate(() => document.activeElement?.id)).toBe('g1');
  expect(await page().evaluate(() => ['g0', 'g1'].map((id) => document.getElementById(id)!.hasAttribute('tabindex')))).toEqual([false, false]);
  const a = await box('g0');
  const b = await box('g1');
  expect(Math.abs(a.x + a.w - b.x)).toBeLessThan(1);
});

test('in a toolbar the items of a group merge into one capsule, and split back into separate capsules when they leave', async () => {
  await mount(`<glass-toolbar id="bar" platform="ios" aria-label="A" style="inline-size: 700px">${GROUP('g')}</glass-toolbar>`);
  const group = await shapes('g');
  expect(group).toHaveLength(1);
  // The bar merges nothing of its own: the group's buttons belong to the group's effect group.
  expect(await shapes('bar')).toHaveLength(0);
  // Moved out of the group into the bar: the buttons are glass shapes of the bar, and the gap between items (5 on iOS) is wider than
  // the merge reach of the bar, so they are two separate capsules.
  await page().evaluate(() => {
    const bar = document.getElementById('bar')!;
    const group = document.getElementById('g')!;
    bar.append(...group.children);
    group.remove();
  });
  await settle();
  expect(await shapes('bar')).toHaveLength(2);
  // Further apart still, they stay two capsules.
  await page().evaluate(() => {
    const [first, second] = [document.getElementById('g0')!, document.getElementById('g1')!];
    first.style.marginInlineEnd = '120px';
    second.style.marginInlineStart = '0';
  });
  await settle();
  expect(await shapes('bar')).toHaveLength(2);
  // And back into a group: one capsule.
  await page().evaluate(() => {
    const bar = document.getElementById('bar')!;
    const group = document.createElement('glass-toolbar-group');
    group.setAttribute('label', 'Again');
    group.id = 'again';
    const [first, second] = [document.getElementById('g0')!, document.getElementById('g1')!];
    first.style.marginInlineEnd = '';
    group.append(first, second);
    bar.append(group);
  });
  await settle();
  expect(await shapes('again')).toHaveLength(1);
  expect(errors()).toEqual([]);
});

test('in a bar a filled (glass-prominent) item never merges with a plain glass item; a toolbar group still merges its members (S06-f)', async () => {
  await mount(`<glass-toolbar-group id="mix" label="Mixed"><glass-button variant="glass">A</glass-button><glass-button variant="glass-prominent">B</glass-button></glass-toolbar-group>
    <glass-toolbar id="bar" platform="ios" aria-label="A" style="inline-size: 700px"><glass-button variant="glass">A</glass-button><glass-button variant="glass-prominent">Send</glass-button></glass-toolbar>
    <glass-toolbar id="narrow" platform="ios" aria-label="B" style="inline-size: 200px">${Array.from({ length: 6 }, (_, i) => `<glass-button variant="glass" style="inline-size: 80px">I${i}</glass-button>`).join('')}<glass-button slot="trailing" variant="glass-prominent">Send</glass-button></glass-toolbar>`);
  expect(await shapes('mix')).toHaveLength(1);
  expect(await shapes('bar')).toHaveLength(2);
  // The overflow button is shown beside the Send button: they are two shapes at least (the button, the filled item).
  expect(await page().evaluate(() => (document.getElementById('narrow')!.shadowRoot!.querySelector('.overflow') as HTMLElement).hidden)).toBe(false);
  expect((await shapes('narrow')).length).toBeGreaterThanOrEqual(2);
  expect(errors()).toEqual([]);
});

test('the bar roves over the items of a group, in order, and the group has no Tab stops of its own', async () => {
  await mount(`<button id="before">Before</button><glass-toolbar id="bar" platform="ios" aria-label="A" style="inline-size: 700px">
    <glass-button id="a" variant="glass">A</glass-button>${GROUP('g')}<glass-button id="z" variant="glass">Z</glass-button>
  </glass-toolbar><button id="after">After</button>`);
  await page().focus('#before');
  await page().keyboard.press('Tab');
  const order: (string | undefined)[] = [await page().evaluate(() => document.activeElement?.id)];
  for (let step = 0; step < 3; step++) {
    await page().keyboard.press('ArrowRight');
    order.push(await page().evaluate(() => document.activeElement?.id));
  }
  expect(order).toEqual(['a', 'g0', 'g1', 'z']);
  expect(await page().evaluate(() => ['a', 'g0', 'g1', 'z'].map((id) => document.getElementById(id)!.getAttribute('tabindex')))).toEqual(['-1', '-1', '-1', '0']);
  await page().keyboard.press('Tab');
  expect(await page().evaluate(() => document.activeElement?.id)).toBe('after');
  // A disabled item of the group is skipped.
  await page().evaluate(() => document.getElementById('g1')!.setAttribute('disabled', ''));
  await page().focus('#g0');
  await page().keyboard.press('ArrowRight');
  expect(await page().evaluate(() => document.activeElement?.id)).toBe('z');
});

test('a group that does not fit overflows as a whole into one menu section named by its label', async () => {
  await mount(`<glass-toolbar id="bar" platform="ios" aria-label="A" style="inline-size: 210px">
    <glass-button id="a" variant="glass" style="inline-size: 80px">A</glass-button>${GROUP('g', 'Style')}
  </glass-toolbar>`);
  expect(await page().evaluate(() => document.getElementById('g')!.hasAttribute('data-glass-overflowed'))).toBe(true);
  expect(await page().evaluate(() => ['g0', 'g1'].map((id) => document.getElementById(id)!.hasAttribute('data-glass-overflowed')))).toEqual([false, false]);
  expect(
    await page().evaluate(() => {
      const menu = document.getElementById('bar')!.shadowRoot!.querySelector('.menu')!;
      return [...menu.querySelectorAll('glass-menu-section')].map((section) => ({ label: section.getAttribute('label'), items: [...section.children].map((item) => item.textContent) }));
    }),
  ).toEqual([{ label: 'Style', items: ['Bold', 'Italic'] }]);
  // Choosing Italic clicks the original button.
  await page().evaluate(() => {
    (window as unknown as { clicks: string[] }).clicks = [];
    document.getElementById('g1')!.addEventListener('click', () => (window as unknown as { clicks: string[] }).clicks.push('g1'));
    document.getElementById('bar')!.shadowRoot!.querySelector<HTMLElement>('.overflow')!.click();
  });
  await page().waitForFunction(() => document.getElementById('bar')!.shadowRoot!.querySelector('.menu')!.matches(':popover-open'));
  await page().evaluate(() => [...document.getElementById('bar')!.shadowRoot!.querySelectorAll<HTMLElement>('glass-menu-item')].find((item) => item.textContent === 'Italic')!.click());
  expect(await page().evaluate(() => (window as unknown as { clicks: string[] }).clicks)).toEqual(['g1']);
});

test('axe: a toolbar with two named groups has no violations', async () => {
  await mount(`<div id="storybook-root"><main><h1>Test page</h1><glass-toolbar id="bar" platform="ios" aria-label="Editor" style="inline-size: 700px">${GROUP('g')}${GROUP('h', 'Clipboard')}</glass-toolbar></main></div>`);
  expect(await axeViolations(page())).toEqual([]);
});
