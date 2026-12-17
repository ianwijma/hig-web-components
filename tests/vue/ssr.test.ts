// Server rendering of the Vue wrappers from source (G26 S1): in a process with no DOM the entry loads, setup
// registers nothing (there is no registry), and renderToString writes plain attributes and light-DOM children.
// The built packages are checked by ssr-built.test.ts.
import { test } from 'bun:test';
import { serverBundle } from './bundle';
import { expectServerOutput, runNoDom } from './ssr-shared';

test('source: the wrapper entry loads with no DOM, and renderToString gives plain markup', async () => {
  // Vite SSR bundle with core from source (babelDecorators), nothing external, tree shaking off.
  const entry = await serverBundle('./ssr-entry.ts');
  expectServerOutput(await runNoDom('source', entry));
}, 120_000);
