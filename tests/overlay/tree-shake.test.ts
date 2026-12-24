// An app that imports the popover layer ships its code, an app that does not ships none of it, and importing runs
// nothing (D: Q24, G1-b: no module-level side effects).
import { expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { build, type Rollup } from 'vite';
import { babelDecorators } from '../../build/babel-decorators';

async function bundle(fixture: string): Promise<string> {
  const output = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [babelDecorators()],
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(new URL(fixture, import.meta.url)), formats: ['es'], fileName: 'out' },
      rolldownOptions: { external: [/^lit(\/|$)/, /^lit-html(\/|$)/, /^lit-element(\/|$)/, /^@lit\//] },
    },
  });
  const result = (Array.isArray(output) ? output[0]! : output) as Rollup.RollupOutput;
  return result.output
    .filter((chunk): chunk is Rollup.OutputChunk => chunk.type === 'chunk')
    .map((chunk) => chunk.code)
    .join('\n');
}

test('importing PopoverController ships the popover code and no press, listbox or invoker code', async () => {
  const code = await bundle('./tree-shake-popover.ts');
  expect(code).toContain('--glass-popover-anchor-');
  expect(code).toContain('position-anchor');
  expect(code).not.toContain('pointerdown');
  expect(code).not.toContain('aria-selected');
  expect(code).not.toContain('commandForElement');
});

test('importing other parts of the package ships no popover code', async () => {
  const code = await bundle('./tree-shake-none.ts');
  for (const marker of ['--glass-popover-anchor-', 'position-anchor', 'data-glass-placement']) expect(code).not.toContain(marker);
});

test('the popover module defines no element', async () => {
  const code = await bundle('./tree-shake-popover.ts');
  // Running nothing at load is checked in a real browser (popover-browser.test.ts).
  expect(code).not.toContain('customElements.define');
});

const MODAL_MARKERS = ['data-closing', 'scrollbar-gutter', 'data-glass-motion', 'closedby'];

test('importing ModalController ships the modal code and no popover, press, listbox or invoker code', async () => {
  const code = await bundle('./tree-shake-modal.ts');
  for (const marker of MODAL_MARKERS) expect(code).toContain(marker);
  expect(code).not.toContain('--glass-popover-anchor-');
  expect(code).not.toContain('position-anchor');
  expect(code).not.toContain('aria-selected');
  expect(code).not.toContain('commandForElement');
});

test('importing other parts of the package ships no modal code', async () => {
  const code = await bundle('./tree-shake-none.ts');
  for (const marker of MODAL_MARKERS) expect(code).not.toContain(marker);
});

test('the modal module defines no element', async () => {
  const code = await bundle('./tree-shake-modal.ts');
  // Running nothing at load is checked in a real browser (modal-browser.test.ts).
  expect(code).not.toContain('customElements.define');
});

const SHEET_MARKERS = ['--glass-sheet-offset', '--glass-sheet-fill-from', 'glass-detent-change'];

test('importing GlassSheet ships the sheet and the modal code, and no popover, press or invoker code', async () => {
  const code = await bundle('./tree-shake-sheet.ts');
  for (const marker of [...SHEET_MARKERS, ...MODAL_MARKERS]) expect(code).toContain(marker);
  expect(code).not.toContain('--glass-popover-anchor-');
  expect(code).not.toContain('position-anchor');
  expect(code).not.toContain('aria-selected');
});

test('importing other parts of the package ships no sheet code', async () => {
  const code = await bundle('./tree-shake-none.ts');
  for (const marker of SHEET_MARKERS) expect(code).not.toContain(marker);
});

test('importing GlassSheet registers nothing: no define call, no top-level work beyond the class', async () => {
  const code = await bundle('./tree-shake-sheet.ts');
  // The tag is registered by define(GlassSheet), called by the app.
  expect(code).not.toContain('customElements.define');
  expect(code).not.toContain('customElements.get');
  // The only top-level statements are declarations: no call at the start of a line outside a function or class.
  const topLevelCalls = code.split('\n').filter((line) => /^(?:document|window|globalThis|navigator)\./.test(line));
  expect(topLevelCalls).toEqual([]);
});

const ALERT_MARKERS = ['button-layout', '--glass-alert-from-scale'];

test('importing GlassAlert and alert() ships the alert and the modal code, and no sheet, popover or invoker-popover code', async () => {
  const code = await bundle('./tree-shake-alert.ts');
  for (const marker of [...ALERT_MARKERS, ...MODAL_MARKERS]) expect(code).toContain(marker);
  expect(code).not.toContain('--glass-sheet-offset');
  expect(code).not.toContain('--glass-popover-anchor-');
  expect(code).not.toContain('position-anchor');
});

test('importing other parts of the package ships no alert code', async () => {
  const code = await bundle('./tree-shake-none.ts');
  for (const marker of ALERT_MARKERS) expect(code).not.toContain(marker);
});

test('importing GlassAlert registers nothing: alert() defines the tags when it is called, not at load', async () => {
  const code = await bundle('./tree-shake-alert.ts');
  // `customElements.define` is in the code (the `define()` that alert() calls), but only inside functions.
  const topLevelDefine = code.split('\n').filter((line) => /^(?:customElements|define)\b/.test(line));
  expect(topLevelDefine).toEqual([]);
  const topLevelCalls = code.split('\n').filter((line) => /^(?:document|window|globalThis|navigator)\./.test(line));
  expect(topLevelCalls).toEqual([]);
});

const PAGE_SHEET_MARKERS = ['--glass-page-sheet-inline-size'];
const FORM_SHEET_MARKERS = ['--glass-form-sheet-inline-size'];

test('importing GlassPageSheet ships the sheet and the modal code, and no form sheet, alert or popover code', async () => {
  const code = await bundle('./tree-shake-page-sheet.ts');
  for (const marker of [...PAGE_SHEET_MARKERS, ...SHEET_MARKERS, ...MODAL_MARKERS]) expect(code).toContain(marker);
  expect(code).not.toContain('--glass-form-sheet-inline-size');
  expect(code).not.toContain('button-layout');
  expect(code).not.toContain('--glass-popover-anchor-');
});

test('importing GlassFormSheet ships the sheet and the modal code, and no page sheet, alert or popover code', async () => {
  const code = await bundle('./tree-shake-form-sheet.ts');
  for (const marker of [...FORM_SHEET_MARKERS, ...SHEET_MARKERS, ...MODAL_MARKERS]) expect(code).toContain(marker);
  expect(code).not.toContain('--glass-page-sheet-inline-size');
  expect(code).not.toContain('button-layout');
  expect(code).not.toContain('--glass-popover-anchor-');
});

test('importing other parts of the package ships no page sheet or form sheet code', async () => {
  const code = await bundle('./tree-shake-none.ts');
  for (const marker of [...PAGE_SHEET_MARKERS, ...FORM_SHEET_MARKERS]) expect(code).not.toContain(marker);
});

test('importing GlassPageSheet and GlassFormSheet registers nothing: no define call, no top-level work beyond the class', async () => {
  for (const entry of ['./tree-shake-page-sheet.ts', './tree-shake-form-sheet.ts']) {
    const code = await bundle(entry);
    expect(code).not.toContain('customElements.define');
    expect(code).not.toContain('customElements.get');
    const topLevelCalls = code.split('\n').filter((line) => /^(?:document|window|globalThis|navigator)\./.test(line));
    expect(topLevelCalls).toEqual([]);
  }
});

const COVER_MARKERS =['--glass-full-screen-cover-padding-block-start'];

test('importing GlassFullScreenCover ships the cover and the modal code, and no sheet, alert, popover or invoker-popover code', async () => {
  const code = await bundle('./tree-shake-full-screen-cover.ts');
  for (const marker of [...COVER_MARKERS, ...MODAL_MARKERS]) expect(code).toContain(marker);
  expect(code).not.toContain('--glass-sheet-offset');
  expect(code).not.toContain('button-layout');
  expect(code).not.toContain('--glass-popover-anchor-');
  expect(code).not.toContain('position-anchor');
});

test('importing other parts of the package ships no full-screen cover code', async () => {
  const code = await bundle('./tree-shake-none.ts');
  for (const marker of COVER_MARKERS) expect(code).not.toContain(marker);
});

test('importing GlassFullScreenCover registers nothing: no define call, no top-level work beyond the class', async () => {
  const code = await bundle('./tree-shake-full-screen-cover.ts');
  expect(code).not.toContain('customElements.define');
  expect(code).not.toContain('customElements.get');
  const topLevelCalls = code.split('\n').filter((line) => /^(?:document|window|globalThis|navigator)\./.test(line));
  expect(topLevelCalls).toEqual([]);
});

const ACTION_SHEET_MARKERS = ['placement-anchored', 'cancel-label'];
const ACTIVITY_VIEW_MARKERS = ['placement-anchored', 'web-share', 'mailto:'];

test('importing GlassActionSheet ships the sheet and the modal code, and no share, collection, popover layer or detent code', async () => {
  const code = await bundle('./tree-shake-action-sheet.ts');
  for (const marker of [...ACTION_SHEET_MARKERS, ...MODAL_MARKERS]) expect(code).toContain(marker);
  for (const marker of ['mailto:', 'glass-reorder', '--glass-popover-anchor-', '--glass-sheet-offset']) expect(code).not.toContain(marker);
});

test('importing other parts of the package ships no action sheet or activity view code', async () => {
  const code = await bundle('./tree-shake-none.ts');
  for (const marker of ['placement-anchored', 'cancel-label', 'mailto:']) expect(code).not.toContain(marker);
});

const COMMAND_PALETTE_MARKERS = ['empty-label', '--glass-size-command-palette-width'];

test('importing GlassCommandPalette ships no menu, popover layer or detent code, and other parts ship no command palette', async () => {
  const code = await bundle('./tree-shake-command-palette.ts');
  for (const marker of [...COMMAND_PALETTE_MARKERS, ...MODAL_MARKERS]) expect(code).toContain(marker);
  for (const marker of ['glass-menu-section', '--glass-popover-anchor-', '--glass-sheet-offset']) expect(code).not.toContain(marker);
  expect(await bundle('./tree-shake-none.ts')).not.toContain('empty-label');
}, 20_000);

const PANEL_MARKERS = ['aria-keyshortcuts', '--glass-size-panel-min-width'];

test('importing GlassPanel ships the panel and the modal code, and no glass, sheet or alert code; the HUD panel brings the glass surface', async () => {
  const code = await bundle('./tree-shake-panel.ts');
  for (const marker of [...PANEL_MARKERS, ...MODAL_MARKERS]) expect(code).toContain(marker);
  for (const marker of ['glass-press-glow', '--glass-sheet-offset', 'button-layout', '--glass-popover-anchor-']) expect(code).not.toContain(marker);
  expect(await bundle('./tree-shake-hud-panel.ts')).toContain('glass-press-glow');
}, 20_000);

test('importing other parts of the package ships no panel code', async () => {
  const code = await bundle('./tree-shake-none.ts');
  expect(code).not.toContain('move-label');
});

for (const [name, entry, markers] of [
  ['GlassPanel', './tree-shake-panel.ts', PANEL_MARKERS],
  ['GlassHudPanel', './tree-shake-hud-panel.ts', PANEL_MARKERS],
  ['GlassCommandPalette', './tree-shake-command-palette.ts', COMMAND_PALETTE_MARKERS],
  ['GlassActionSheet', './tree-shake-action-sheet.ts', ACTION_SHEET_MARKERS],
  ['GlassActivityView', './tree-shake-activity-view.ts', ACTIVITY_VIEW_MARKERS],
] as const) {
  // The activity view brings the collection and its menu, a large bundle: more than the default 5 seconds on a busy machine.
  test(`importing ${name} registers nothing and runs nothing`, async () => {
    const code = await bundle(entry);
    for (const marker of markers) expect(code).toContain(marker);
    expect(code).not.toContain('customElements.define');
    expect(code.split('\n').filter((line) => /^(?:document|window|globalThis|navigator)\./.test(line))).toEqual([]);
  }, 20_000);
}

test('importing the modal layer and announce() in Bun without a DOM does not throw', async () => {
  expect(typeof (globalThis as { document?: unknown }).document).toBe('undefined');
  const modal = await import('../../packages/core/src/overlay/modal');
  const manager = await import('../../packages/core/src/overlay/modal-manager');
  const lock = await import('../../packages/core/src/overlay/scroll-lock');
  const announce = await import('../../packages/core/src/a11y/announce');
  expect(typeof modal.ModalController).toBe('function');
  expect(typeof announce.announce).toBe('function');
  // Nothing is open, and nothing touched a document.
  expect(manager.topModal()).toBeUndefined();
  expect(lock.isScrollLocked()).toBe(false);
});
