// An app that does not use the native window helper must not ship it, and the helper must import nothing native and
// run nothing at load (D: Q9, Q24).
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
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

test('an app without the helper ships no native window code', async () => {
  const code = await bundle('./tree-shake-without.ts');
  expect(code).toContain('GlassSurface');
  for (const marker of ['setVibrancy', 'setBackgroundMaterial', 'setEffects', 'clearEffects', 'underWindowBackground']) {
    expect(code).not.toContain(marker);
  }
});

test('an app with the helper ships it, runs nothing at load and imports nothing native', async () => {
  const code = await bundle('./tree-shake-with.ts');
  for (const marker of ['setVibrancy', 'setEffects']) expect(code).toContain(marker);
  const topLevel = code.split('\n').filter((line) => /^[A-Za-z_$]/.test(line) && !/^(export|import|class|const|let|var|function|async|\/\/)/.test(line));
  for (const line of topLevel) expect(line).not.toMatch(/customElements|addEventListener|setVibrancy|setEffects/);
  expect(code).not.toMatch(/from\s*['"](electron|@tauri-apps)/);
  expect(code).not.toMatch(/require\(\s*['"](electron|@tauri-apps)/);
});

test('evaluating the built helper touches no global', async () => {
  const code = await bundle('../../packages/core/src/native-window/native-window.ts');
  expect(code).not.toMatch(/^\s*import\s/m);
  const body = code.replace(/^export\s*\{[^}]*\};?\s*$/m, '');
  expect(body).not.toMatch(/^\s*export\s/m);
  const names = ['process', 'window', 'document', 'navigator', 'require', 'globalThis', 'self', 'customElements', 'Bun'];
  const trap = (name: string) =>
    new Proxy(function () {}, {
      get: () => {
        throw new Error(`module load touched ${name}`);
      },
      apply: () => {
        throw new Error(`module load called ${name}`);
      },
    });
  // Each name is shadowed by a parameter that throws on any use, so a global read at load fails here.
  expect(() => new Function(...names, body)(...names.map(trap))).not.toThrow();
});

test('the helper source has no import, and the package depends on no native package', () => {
  const source = readFileSync(new URL('../../packages/core/src/native-window/native-window.ts', import.meta.url), 'utf8');
  expect(source).not.toMatch(/^\s*import\s/m);
  expect(source).not.toMatch(/\brequire\(/);
  const pkg = JSON.parse(readFileSync(new URL('../../packages/core/package.json', import.meta.url), 'utf8')) as {
    dependencies: Record<string, string>;
    peerDependencies?: Record<string, string>;
  };
  const names = [...Object.keys(pkg.dependencies), ...Object.keys(pkg.peerDependencies ?? {})];
  expect(names.filter((n) => /electron|tauri/.test(n))).toEqual([]);
});
