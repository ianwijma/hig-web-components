// Gives the relative specifiers in a folder of built `.d.ts` files a `.js` extension (`./define` -> `./define.js`,
// `./mixins` -> `./mixins/index.js`, `..` -> `../index.js`). tsc emits the specifiers as they are written in the
// source, and a consumer with `moduleResolution: nodenext` (or `node16`) cannot resolve an extensionless relative
// import in an ES module package: every core type would silently become `any` in their app. Part of the core build,
// after `tsc`. Idempotent. Comments (JSDoc examples included) are left alone.
// Why a script: `rewriteRelativeImportExtensions` needs `.ts` in every import of the core source, and a nodenext
// emit needs `.js` in every one: a diff over the whole package for a fix that is a few lines here.
//   bun scripts/fix-dts-extensions.ts [dir]      (default: packages/core/dist, from the folder this runs in)
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

/** The text with every comment replaced by spaces (newlines kept), so offsets stay the same. Strings are kept:
 *  a `//` inside one is not a comment. */
function maskComments(text: string): string {
  let out = '';
  let i = 0;
  while (i < text.length) {
    const c = text[i]!;
    const next = text[i + 1];
    let end = i + 1;
    if (c === '/' && next === '/') {
      end = text.indexOf('\n', i);
      if (end < 0) end = text.length;
      out += ' '.repeat(end - i);
    } else if (c === '/' && next === '*') {
      const close = text.indexOf('*/', i + 2);
      end = close < 0 ? text.length : close + 2;
      out += text.slice(i, end).replace(/[^\n]/g, ' ');
    } else if (c === "'" || c === '"' || c === '`') {
      end = i + 1;
      while (end < text.length && text[end] !== c) end += text[end] === '\\' ? 2 : 1;
      end = Math.min(end + 1, text.length);
      out += text.slice(i, end);
    } else out += c;
    i = end;
  }
  return out;
}

const SPECIFIER = /(\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)(['"])(\.{1,2}(?:\/[^'"]*)?)\2/g;

/** The specifier with its extension: `./a` -> `./a.js`, `./dir` -> `./dir/index.js`, `.`/`..`/`./`/`../` -> `<it>/index.js`. */
function explicit(spec: string, file: string): string {
  if (/\.(?:js|mjs|cjs|json|css)$/.test(spec)) return spec;
  const target = resolve(dirname(file), spec);
  const directory = spec.replace(/\/$/, '');
  if (!/^\.{1,2}$/.test(directory) && existsSync(`${target}.d.ts`)) return `${spec}.js`;
  if (existsSync(join(target, 'index.d.ts'))) return `${directory}/index.js`;
  throw new Error(`fix-dts-extensions: ${file}: '${spec}' is neither ${spec}.d.ts nor ${spec}/index.d.ts`);
}

/** The text with every relative specifier made explicit. `file` is the `.d.ts` the text belongs to. */
export function fixSpecifiers(text: string, file: string): string {
  const edits = [...maskComments(text).matchAll(SPECIFIER)].map((m) => {
    const start = m.index + m[1]!.length + 1; // after the opening quote
    return { start, end: start + m[3]!.length, spec: explicit(m[3]!, file) };
  });
  let out = text;
  for (const e of edits.reverse()) out = out.slice(0, e.start) + e.spec + out.slice(e.end);
  return out;
}

/** Rewrites every `.d.ts` under `dir`. Returns the number of files that changed. */
export function fixDirectory(dir: string): number {
  let changed = 0;
  for (const entry of readdirSync(dir, { recursive: true }) as string[]) {
    if (!entry.endsWith('.d.ts')) continue;
    const file = join(dir, entry);
    const before = readFileSync(file, 'utf8');
    const after = fixSpecifiers(before, file);
    if (after !== before) {
      writeFileSync(file, after);
      changed++;
    }
  }
  return changed;
}

if (import.meta.main) {
  const dir = resolve(process.argv[2] ?? 'dist');
  console.log(`fix-dts-extensions: ${fixDirectory(dir)} file(s) changed in ${dir}`);
}
