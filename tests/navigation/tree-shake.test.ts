// An app that uses the undo, selection or restore helpers must not ship the navigation stack, and importing the
// navigation code registers nothing and touches no global at load (D: Q24, no module-level side effects).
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

test('importing the undo, selection and restore helpers ships no navigation stack', async () => {
  const code = await bundle('./tree-shake-helpers.ts');
  for (const name of ['UndoManager', 'SelectionModel', 'RestoreRegistry']) expect(code).toContain(name);
  for (const marker of ['NavigationStack', 'popstate', 'startViewTransition', 'lostpointercapture', 'DragTracker', 'glass-push']) {
    expect(code).not.toContain(marker);
  }
});

test('importing the navigation stack ships its code, and the module runs nothing at load', async () => {
  const code = await bundle('./tree-shake-stack.ts');
  for (const marker of ['NavigationStack', 'popstate', 'startViewTransition']) expect(code).toContain(marker);
  // The library does not open or register anything at the top level: no define call, no listener, no history call.
  const topLevel = code.split('\n').filter((line) => /^[A-Za-z_$]/.test(line) && !/^(export|import|class|const|let|var|function|async|\/\/)/.test(line));
  for (const line of topLevel) expect(line).not.toMatch(/customElements|addEventListener|pushState|navigation\./);
});
