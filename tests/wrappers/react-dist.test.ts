// The BUILT React package as an app sees it (G25): plain Node ESM (no bundler, no Bun) and a TypeScript
// consumer with `moduleResolution: nodenext`. Both need relative specifiers with a `.js` extension, in the
// package and in core. The other wrapper tests read ../src and cannot catch this.
// Needs `bun run build` first (CI: `bun run test:dist` right after the build).
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dir, '../..');
const coreDist = join(root, 'packages/core/dist/index.js');
const reactDist = join(root, 'packages/react/dist/index.js');

/** A consumer folder whose node_modules point at the workspace packages (what `npm install` would give an app). */
let consumer = '';

beforeAll(() => {
  for (const file of [coreDist, reactDist]) {
    if (!existsSync(file)) throw new Error(`react-dist: ${file} is missing. Run \`bun run build\` first.`);
  }
  consumer = mkdtempSync(join(tmpdir(), 'hig-react-dist-'));
  const modules = join(consumer, 'node_modules');
  mkdirSync(join(modules, '@hig-design'), { recursive: true });
  mkdirSync(join(modules, '@types'), { recursive: true });
  const link = (target: string, name: string): void => symlinkSync(target, join(modules, name), 'dir');
  link(join(root, 'packages/react'), '@hig-design/react');
  link(join(root, 'packages/core'), '@hig-design/core');
  const reactModules = join(root, 'packages/react/node_modules');
  for (const name of ['react', 'react-dom', '@types/react', '@types/react-dom']) link(realpathSync(join(reactModules, name)), name);
  writeFileSync(join(consumer, 'package.json'), JSON.stringify({ name: 'consumer', private: true, type: 'module' }));
});

afterAll(() => {
  if (consumer) rmSync(consumer, { recursive: true, force: true });
});

function run(cmd: string[]): { code: number; out: string } {
  const p = Bun.spawnSync(cmd, { cwd: consumer, stdout: 'pipe', stderr: 'pipe' });
  return { code: p.exitCode ?? 1, out: `${p.stdout.toString()}${p.stderr.toString()}` };
}

describe('the built package in plain Node ESM', () => {
  test('imports and renders a GlassButton on the server', () => {
    writeFileSync(
      join(consumer, 'ssr.mjs'),
      [
        "import { createElement } from 'react';",
        "import { renderToString } from 'react-dom/server';",
        "const { GlassButton, GlassSwitch } = await import('@hig-design/react');",
        "console.log(renderToString(createElement(GlassButton, { variant: 'glass' }, 'Save')));",
        "console.log(renderToString(createElement(GlassSwitch, { defaultChecked: true })));",
      ].join('\n'),
    );
    const { code, out } = run(['node', 'ssr.mjs']);
    expect(out).not.toMatch(/ERR_MODULE_NOT_FOUND|Cannot find/);
    expect(code).toBe(0);
    expect(out.trim().split('\n')).toEqual(['<glass-button variant="glass">Save</glass-button>', '<glass-switch CHECKED=""></glass-switch>']);
  });
});

// Next.js App Router: a server component may import the package only when its modules are marked client code,
// because they use hooks. The mark is the "use client" directive as the first statement of the module.
describe('"use client" (React Server Components)', () => {
  const dist = join(root, 'packages/react/dist');
  const files = (): string[] => readdirSync(dist).filter((f) => f.endsWith('.js'));

  const read = (file: string): string => readFileSync(join(dist, file), 'utf8');

  test('the components and the runtime start with the directive', () => {
    expect(files().sort()).toEqual(['components.js', 'index.js', 'runtime.js']);
    for (const file of ['components.js', 'runtime.js']) expect([file, read(file).split('\n')[0]]).toEqual([file, "'use client';"]);
  });

  // Next.js (webpack) fails the build on `export *` in a client module ("It's currently unsupported to use "export *"
  // in a client boundary"), so the entry has no directive and holds nothing but re-exports.
  test('the entry has no directive and nothing but re-exports', () => {
    const code = read('index.js')
      .split('\n')
      .filter((line) => line.trim() !== '' && !line.trim().startsWith('//'));
    expect(code.length).toBeGreaterThan(0);
    for (const line of code) expect(line).toMatch(/^export \* from '\.\/[a-z]+\.js';$/);
    expect(read('index.js')).not.toMatch(/^\s*['"]use client['"]/m);
  });

  test('no file with the directive contains `export *`', () => {
    for (const file of files()) {
      const text = read(file);
      if (/^['"]use client['"]/.test(text)) expect([file, /^\s*export\s*\*/m.test(text)]).toEqual([file, false]);
    }
  });

  // Not tested: `node --conditions=react-server -e "import('@hig-design/react')"` still fails, because plain Node
  // ignores the directive and loads the react-server build of `react`, which has no hooks. Next.js (webpack and
  // Turbopack) reads the directive and swaps the module for a client reference in the server graph.
});

describe('the built package under module/moduleResolution nodenext', () => {
  function tsc(source: string): { code: number; out: string } {
    writeFileSync(join(consumer, 'app.tsx'), source);
    writeFileSync(
      join(consumer, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: {
          module: 'nodenext',
          moduleResolution: 'nodenext',
          target: 'es2022',
          lib: ['es2023', 'dom', 'dom.iterable'],
          jsx: 'react-jsx',
          strict: true,
          noEmit: true,
          skipLibCheck: true,
        },
        files: ['app.tsx'],
      }),
    );
    return run([join(root, 'node_modules/.bin/tsc'), '-p', 'tsconfig.json']);
  }

  test('exports the wrappers, element and props types, and the types are real', () => {
    const { code, out } = tsc(
      [
        "import { GlassButton, type GlassButtonElement, type GlassSwitchProps } from '@hig-design/react';",
        'export const props: GlassSwitchProps = { defaultChecked: true, name: "n" };',
        'export const variant: GlassButtonElement["variant"] = "glass";',
        'export const ok = <GlassButton variant="glass" controlSize="small">Save</GlassButton>;',
        '// @ts-expect-error not a variant: only a typed prop rejects it',
        'export const bad = <GlassButton variant="nope">Save</GlassButton>;',
      ].join('\n'),
    );
    expect(out).toBe('');
    expect(code).toBe(0);
  });
});
