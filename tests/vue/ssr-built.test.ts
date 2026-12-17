// Server rendering of the BUILT packages (G26 S1): `packages/vue/dist` importing `packages/core/dist`, in a process
// with no DOM. This is what an app on Node or Bun would install. It needs both builds, so it runs after `bun run
// build` (CI: right after the build step). If a build is missing the test makes it, which is slow (the core build
// runs the icon, font and token scripts, Vite, tsc and the manifest analyzer).
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'bun:test';
import { expectServerOutput, runNoDom } from './ssr-shared';

const root = resolve(import.meta.dir, '../..');

async function build(filter: string): Promise<void> {
  const proc = Bun.spawn([process.execPath, 'run', '--filter', filter, 'build'], { cwd: root, stdout: 'pipe', stderr: 'pipe' });
  const [code, out, err] = await Promise.all([proc.exited, new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
  if (code !== 0) throw new Error(`build of ${filter} failed (${code}):\n${out}\n${err}`);
}

test('built: dist of the Vue and core packages loads with no DOM, and renderToString gives plain markup', async () => {
  if (!existsSync(resolve(root, 'packages/core/dist/index.js'))) await build('@hig-design/core');
  if (!existsSync(resolve(root, 'packages/vue/dist/index.js'))) await build('@hig-design/vue');
  expectServerOutput(await runNoDom('built', resolve(root, 'packages/vue/dist/index.js')));
}, 600_000);
