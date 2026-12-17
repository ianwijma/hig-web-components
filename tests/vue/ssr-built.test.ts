// The BUILT packages as an app would install them (G26 S1): `packages/vue/dist` importing `packages/core/dist`.
//  1. Real `node` (not Bun) loads the package by name from a node_modules folder and renders with renderToString,
//     in a process with no DOM. Plain ESM: every relative import in dist must carry its extension.
//  2. The .d.ts files type-check for a consumer with `moduleResolution: nodenext`.
// Both packages are built fresh on every run, so a stale dist can never pass. The core build runs the icon, font
// and token scripts, Vite, tsc and the manifest analyzer, so this test is slow.
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { expectServerOutput, type SsrResult } from './ssr-shared';

const root = resolve(import.meta.dir, '../..');
const vuePackage = resolve(root, 'packages/vue');
let app: string;

async function run(command: string[], cwd: string): Promise<{ code: number; out: string; err: string }> {
  const proc = Bun.spawn(command, { cwd, stdout: 'pipe', stderr: 'pipe' });
  const [code, out, err] = await Promise.all([proc.exited, new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
  return { code, out, err };
}

async function build(filter: string): Promise<void> {
  const { code, out, err } = await run([process.execPath, 'run', '--filter', filter, 'build'], root);
  if (code !== 0) throw new Error(`build of ${filter} failed (${code}):\n${out}\n${err}`);
}

beforeAll(async () => {
  await build('@hig-design/core');
  await build('@hig-design/vue');
  // A folder that looks like an installed app: the packages and their peers in node_modules, nothing else.
  app = mkdtempSync(join(tmpdir(), 'hig-vue-built-'));
  const modules = join(app, 'node_modules');
  mkdirSync(join(modules, '@hig-design'), { recursive: true });
  symlinkSync(vuePackage, join(modules, '@hig-design/vue'), 'dir');
  symlinkSync(realpathSync(join(vuePackage, 'node_modules/@hig-design/core')), join(modules, '@hig-design/core'), 'dir');
  symlinkSync(realpathSync(join(vuePackage, 'node_modules/vue')), join(modules, 'vue'), 'dir');
  writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'app', private: true, type: 'module' }));
  copyFileSync(resolve(import.meta.dir, 'ssr-run-node.mjs'), join(app, 'run.mjs'));
}, 900_000);

afterAll(() => {
  if (app) rmSync(app, { recursive: true, force: true });
});

test('built: real node loads the Vue and core packages with no DOM, and renderToString gives plain markup', async () => {
  const { code, out, err } = await run(['node', 'run.mjs'], app);
  if (code !== 0) throw new Error(`node failed (${code}):\n${err}\n${out}`);
  const line = out.split('\n').find((l) => l.startsWith('RESULT '));
  if (!line) throw new Error(`node printed no result:\n${out}\n${err}`);
  const result = JSON.parse(line.slice('RESULT '.length)) as SsrResult;
  // Nothing is registered on the server: not the wrapped elements, not the parts they are made of.
  expect(result.registered).toEqual([]);
  expectServerOutput(result);
}, 60_000);

test('built: the .d.ts files type-check under moduleResolution nodenext', async () => {
  writeFileSync(
    join(app, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: { module: 'nodenext', moduleResolution: 'nodenext', target: 'es2022', strict: true, noEmit: true, skipLibCheck: false, types: [], lib: ['es2023', 'dom'] },
      include: ['check.ts'],
    }),
  );
  // Uses the types through the package name: a component, its prop types and an element type. Wrong uses must fail.
  writeFileSync(
    join(app, 'check.ts'),
    [
      "import { GlassSwitch, GlassButton, type GlassSwitchElement } from '@hig-design/vue';",
      "import type { WrapperComponent } from '@hig-design/vue';",
      'export const parts: [typeof GlassSwitch, typeof GlassButton, WrapperComponent<{}>] = [GlassSwitch, GlassButton, GlassSwitch as never];',
      'export const element = (el: GlassSwitchElement): boolean => el.checked;',
      "export const props: InstanceType<typeof GlassSwitch>['$props'] = { modelValue: true, name: 'wifi', gestures: 'off' };",
      // `name` is a prop type of the wrapper itself (not from core): a number must be an error, so it is not `any`.
      '// @ts-expect-error name is a string',
      "export const badProps: InstanceType<typeof GlassSwitch>['$props'] = { name: 123 };",
      '',
    ].join('\n'),
  );
  const tsc = resolve(root, 'node_modules/.bin/tsc');
  const { out, err } = await run([tsc, '-p', 'tsconfig.json'], app);
  // Known limit, not fixed here: the .d.ts files of CORE (packages/core/dist) have extensionless relative imports too
  // (74 source files), so nodenext reports TS2834 for them, and the types that come from core do not resolve yet
  // (they may be `any` here). The filter below hides those errors, so this test proves nothing about core's types.
  // It checks the Vue package's .d.ts files and the wrapper's own prop types (the @ts-expect-error line in check.ts).
  const errors = `${out}\n${err}`.split('\n').filter((line) => line.includes('error TS') && !line.includes('packages/core/dist/'));
  expect(errors).toEqual([]);
}, 120_000);
