// Gives the relative specifiers in a folder of built `.d.ts` files a `.js` extension (`./define` -> `./define.js`,
// `./mixins` -> `./mixins/index.js`). tsc emits the specifiers as they are written in the source, and a consumer with
// `moduleResolution: nodenext` (or `node16`) cannot resolve an extensionless relative import in an ES module package:
// every core type would silently become `any` in their app. Part of the core build, after `tsc`. Idempotent.
//   bun scripts/fix-dts-extensions.ts [dir]      (default: packages/core/dist, from the folder this runs in)
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

/** The text with every relative specifier made explicit. `file` is the `.d.ts` the text belongs to. */
export function fixSpecifiers(text: string, file: string): string {
  return text.replace(/(\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)(['"])(\.{1,2}\/[^'"]*)\2/g, (_all, lead: string, quote: string, spec: string) => {
    if (/\.(?:js|mjs|cjs|json|css)$/.test(spec)) return `${lead}${quote}${spec}${quote}`;
    const target = resolve(dirname(file), spec);
    if (existsSync(`${target}.d.ts`)) return `${lead}${quote}${spec}.js${quote}`;
    if (existsSync(join(target, 'index.d.ts'))) return `${lead}${quote}${spec.replace(/\/$/, '')}/index.js${quote}`;
    throw new Error(`fix-dts-extensions: ${file}: '${spec}' is neither ${spec}.d.ts nor ${spec}/index.d.ts`);
  });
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
