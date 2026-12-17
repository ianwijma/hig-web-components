// scripts/fix-dts-extensions.ts: the relative specifiers of built `.d.ts` files get an explicit `.js`, comments stay as
// they are. Runs on a temp folder that looks like `dist` (types only, no tsc).
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixDirectory, fixSpecifiers } from '../../scripts/fix-dts-extensions';

let root: string;
let file: string; // root/sub/main.d.ts: `./` is root/sub, `../` is root

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'fix-dts-'));
  mkdirSync(join(root, 'sub', 'mixins'), { recursive: true });
  mkdirSync(join(root, 'sub', 'both'), { recursive: true });
  for (const f of ['index.d.ts', 'a.d.ts', 'sub/index.d.ts', 'sub/define.d.ts', 'sub/mixins/index.d.ts', 'sub/both.d.ts', 'sub/both/index.d.ts']) writeFileSync(join(root, f), 'export {};\n');
  file = join(root, 'sub', 'main.d.ts');
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

const fix = (text: string) => fixSpecifiers(text, file);

describe('the specifiers', () => {
  test('a file gets .js, a folder gets /index.js (also with a trailing slash)', () => {
    expect(fix("import { x } from './define';")).toBe("import { x } from './define.js';");
    expect(fix("import { x } from './mixins';")).toBe("import { x } from './mixins/index.js';");
    expect(fix("import { x } from './mixins/';")).toBe("import { x } from './mixins/index.js';");
    expect(fix('import { x } from "../a";')).toBe('import { x } from "../a.js";');
  });
  test('a file wins over a folder with the same name', () => {
    expect(fix("import { x } from './both';")).toBe("import { x } from './both.js';");
  });
  test('`.`, `..`, `./` and `../` are the index of that folder', () => {
    expect(fix("import { x } from '.';")).toBe("import { x } from './index.js';");
    expect(fix("import { x } from './';")).toBe("import { x } from './index.js';");
    expect(fix("export { x } from '..';")).toBe("export { x } from '../index.js';");
    expect(fix("export { x } from '../';")).toBe("export { x } from '../index.js';");
  });
  test('an extension that is there stays (idempotent)', () => {
    const text = "import { x } from './define.js';\nimport y from './data.json';\nimport './x.css';";
    expect(fix(text)).toBe(text);
    const once = fix("import { x } from './define';");
    expect(fix(once)).toBe(once);
  });
  test('export *, export type, import type, import() types and side-effect imports', () => {
    expect(fix("export * from './define';")).toBe("export * from './define.js';");
    expect(fix("export type { X } from './define';")).toBe("export type { X } from './define.js';");
    expect(fix("import type { X } from './define';")).toBe("import type { X } from './define.js';");
    expect(fix("declare const a: import('./define').X;")).toBe("declare const a: import('./define.js').X;");
    expect(fix("import './define';")).toBe("import './define.js';");
  });
  test('a package specifier is left alone', () => {
    expect(fix("import { x } from 'lit';\nimport { y } from '@hig-design/core';")).toBe("import { x } from 'lit';\nimport { y } from '@hig-design/core';");
  });
  test('several in one file, in order', () => {
    expect(fix("import a from './define';\nimport b from '../a';\nexport * from './mixins';")).toBe(
      "import a from './define.js';\nimport b from '../a.js';\nexport * from './mixins/index.js';",
    );
  });
});

describe('comments', () => {
  test('text in a line comment, a block comment and a JSDoc example is not touched, even when the path does not exist', () => {
    const text = [
      "// import { x } from './nope';",
      "/* import { x } from './nope'; */",
      '/**',
      " * @example import { x } from './nope';",
      " * @example const x: import('./nope').X;",
      ' */',
      "import { real } from './define';",
    ].join('\n');
    expect(fix(text)).toBe(text.replace("'./define'", "'./define.js'"));
  });
  test('`//` inside a string is not a comment', () => {
    expect(fix("declare const url: 'http://x.y';\nimport { x } from './define';")).toBe("declare const url: 'http://x.y';\nimport { x } from './define.js';");
  });
  test('a comment after the import on the same line is untouched', () => {
    expect(fix("import { x } from './define'; // from './nope'")).toBe("import { x } from './define.js'; // from './nope'");
  });
});

describe('a missing target', () => {
  test('throws and names the file and the specifier', () => {
    expect(() => fix("import { x } from './missing';")).toThrow(/main\.d\.ts.*'\.\/missing'/);
  });
  test('`.` of a folder without an index throws', () => {
    mkdirSync(join(root, 'empty'), { recursive: true });
    expect(() => fixSpecifiers("import { x } from '.';", join(root, 'empty', 'main.d.ts'))).toThrow(/'\.'/);
  });
});

describe('a folder', () => {
  test('is rewritten file by file; the number of changed files is returned, a second run changes none', () => {
    const dir = mkdtempSync(join(tmpdir(), 'fix-dts-dir-'));
    try {
      mkdirSync(join(dir, 'inner'));
      writeFileSync(join(dir, 'index.d.ts'), "export * from './inner';\n");
      writeFileSync(join(dir, 'inner', 'index.d.ts'), "export { x } from '..';\n// from './nope'\n");
      writeFileSync(join(dir, 'other.d.ts'), 'export {};\n');
      expect(fixDirectory(dir)).toBe(2);
      expect(readFileSync(join(dir, 'index.d.ts'), 'utf8')).toBe("export * from './inner/index.js';\n");
      expect(readFileSync(join(dir, 'inner', 'index.d.ts'), 'utf8')).toBe("export { x } from '../index.js';\n// from './nope'\n");
      expect(fixDirectory(dir)).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
