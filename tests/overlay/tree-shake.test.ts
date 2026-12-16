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
