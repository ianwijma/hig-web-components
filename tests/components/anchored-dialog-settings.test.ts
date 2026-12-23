// The settings of glass-action-sheet and glass-activity-view (S21) at the four steps of D: P1: component, area, configure(), default.
// `share` has its own test in activity-view.test.ts. BROWSER=webkit or BROWSER=firefox runs the same tests in that engine.
import { expect, test } from 'bun:test';
import { TABLET, useDialogs } from './anchored-dialog-harness';

const h = useDialogs();

interface Look {
  placement: string;
  platform: string;
  motion: string;
  level: string;
  renderer: string;
}

/** Opens the dialog and reads what the settings came to. */
async function look(): Promise<Look> {
  await h.page.click('#opener');
  await h.rest();
  await h.page.waitForFunction(() => (document.getElementById('d')!.shadowRoot!.querySelector('glass-surface') as unknown as { activeRenderer: string | null }).activeRenderer !== null);
  return h.page.evaluate(() => {
    const host = document.getElementById('d')!;
    const surface = host.shadowRoot!.querySelector('glass-surface')!;
    const pick = (element: Element, prefix: string, names: string[]): string => names.find((name) => element.matches(`:state(${prefix}-${name})`)) ?? '';
    return {
      placement: pick(host, 'placement', ['bottom', 'anchored', 'centred']),
      platform: pick(host, 'platform', ['ios', 'macos']),
      motion: pick(host, 'motion', ['full', 'reduced', 'none']),
      level: pick(surface, 'glass-level', ['frosted', 'thick', 'regular', 'thin', 'clear']),
      renderer: (surface as unknown as { activeRenderer: string }).activeRenderer,
    };
  });
}

/** Setting, attribute, key of the look, and the value and result at the component, the area, configure() and the default. */
const CASES = [
  // In a 400px wide container on a tablet: `container` makes it a bottom card, `window` leaves it at its source.
  ['sheetBy', 'sheet-by', 'placement', ['container', 'bottom'], ['window', 'anchored'], ['container', 'bottom'], 'anchored'],
  ['platform', 'platform', 'platform', ['macos', 'macos'], ['ios', 'ios'], ['macos', 'macos'], 'ios'],
  ['motion', 'motion', 'motion', ['none', 'none'], ['reduced', 'reduced'], ['none', 'none'], 'full'],
  ['glassLevel', 'glass-level', 'level', ['thin', 'thin'], ['thick', 'thick'], ['frosted', 'frosted'], 'regular'],
] as const;

for (const [tag, attributes, content] of [
  ['glass-action-sheet', 'heading="Keep this draft?"', '<button value="save">Save</button>'],
  ['glass-activity-view', 'share="apple" heading="Trip" url="https://example.com/"', ''],
] as const) {
  const markup = (own = '', area = ''): string =>
    `<glass-config ${area}><div style="container: glass-layout / inline-size; width: 400px">
      <button id="opener" commandfor="d" command="--show" style="margin: 60px 0 0 160px">Open</button>
      <${tag} id="d" ${attributes} ${own}>${content}</${tag}></div></glass-config>`;

  for (const [setting, attribute, key, own, area, global, fallback] of CASES) {
    test(`${tag}: ${setting} from the component, the area, configure() and the default`, async () => {
      await h.openPage(TABLET);
      await h.mount(markup());
      expect((await look())[key]).toBe(fallback);
      await h.page.evaluate(([name, value]) => window.glassDialogs.configure({ [name]: value }), [setting, global[0]] as const);
      await h.mount(markup());
      expect((await look())[key]).toBe(global[1]);
      await h.mount(markup('', `${attribute}="${area[0]}"`));
      expect((await look())[key]).toBe(area[1]);
      await h.mount(markup(`${attribute}="${own[0]}"`, `${attribute}="${area[0]}"`));
      expect((await look())[key]).toBe(own[1]);
    });
  }

  test(`${tag}: renderer from the component, the area, configure() and the default`, async () => {
    // The svg renderer is Chromium only; the other engines step down to css at every level.
    const svg = await h.page.evaluate(() => 'chrome' in window || /Chrome/.test(navigator.userAgent)) ? 'svg' : 'css';
    await h.openPage(TABLET);
    await h.mount(markup());
    expect((await look()).renderer).toBe('css');
    await h.page.evaluate(() => window.glassDialogs.configure({ renderer: 'svg' }));
    await h.mount(markup());
    expect((await look()).renderer).toBe(svg);
    await h.mount(markup('', 'renderer="css"'));
    expect((await look()).renderer).toBe('css');
    await h.mount(markup('renderer="svg"', 'renderer="css"'));
    expect((await look()).renderer).toBe(svg);
  });
}
