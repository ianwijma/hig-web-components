// Generates the optional Inter font add-on from @fontsource-variable/inter (decision Q14, task G6).
//   bun scripts/build-fonts.ts                 writes packages/core/src/fonts/inter/
//   bun scripts/build-fonts.ts --out <dir>     writes the same set into <dir> (the core build uses dist/fonts/inter)
// Writes inter.css (the @font-face rules and the font token), the woff2 files and the OFL LICENSE.
// The output is not committed (.gitignore). It is made by `postinstall` and the core build.
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, resolve } from 'node:path';
import { FONT_FAMILIES } from '../packages/core/src/tokens/metrics';

const require = createRequire(import.meta.url);
const packageDir = dirname(require.resolve('@fontsource-variable/inter/package.json'));
const defaultOut = resolve(import.meta.dir, '../packages/core/src/fonts/inter');

/** The family name Fontsource uses; kept so an app that already loads Inter Variable gets the same name. */
const FAMILY = 'Inter Variable';
const SOURCES = ['opsz.css', 'opsz-italic.css'] as const;

/** The fallback list of the sans token, taken from metrics.ts so the two cannot drift. */
function systemStack(): string {
  const sans = FONT_FAMILIES.find((family) => family.name === 'sans');
  const match = /^var\(--glass-font, (.+)\)$/.exec(sans?.value ?? '');
  if (!match) throw new Error('FONT_FAMILIES "sans" in metrics.ts no longer has the form var(--glass-font, <stack>).');
  return match[1]!;
}

interface Face {
  /** File name inside `files/` of the package. */
  file: string;
  /** The rule, rewritten for the add-on. */
  rule: string;
}

/** Reads one Fontsource stylesheet and rewrites its rules. Throws when the shape is not the expected one. */
function readFaces(sheet: string): Face[] {
  const text = readFileSync(resolve(packageDir, sheet), 'utf8');
  const blocks = text.match(/@font-face\s*\{[^}]*\}/g) ?? [];
  if (blocks.length === 0) throw new Error(`${sheet} has no @font-face rule.`);
  return blocks.map((block) => {
    const family = /font-family:\s*'([^']+)'/.exec(block)?.[1];
    const style = /font-style:\s*(normal|italic)\s*;/.exec(block)?.[1];
    const weight = /font-weight:\s*([^;]+);/.exec(block)?.[1]?.trim();
    const src = /src:\s*url\(\.\/files\/([^)]+\.woff2)\)/.exec(block)?.[1];
    const range = /unicode-range:\s*([^;]+);/.exec(block)?.[1]?.trim();
    if (family !== FAMILY) throw new Error(`${sheet}: expected the family "${FAMILY}", found "${family}".`);
    if (!style || !src || !range) throw new Error(`${sheet}: an @font-face rule is missing font-style, src or unicode-range.`);
    if (weight !== '100 900') throw new Error(`${sheet}: ${src} declares font-weight "${weight}", expected "100 900" (the wght axis).`);
    return {
      file: src,
      rule: [
        '@font-face {',
        `  font-family: "${FAMILY}";`,
        `  font-style: ${style};`,
        '  font-display: swap;',
        '  font-weight: 100 900;',
        `  src: url(./${src}) format("woff2");`,
        `  unicode-range: ${range};`,
        '}',
      ].join('\n'),
    };
  });
}

/** Banner with the Inter copyright and the licence name, read from the installed package. `/*!` keeps it in minified output. */
function banner(license: string): string {
  const copyright = /^Copyright .+$/m.exec(license)?.[0];
  if (!copyright) throw new Error('The Inter LICENSE has no copyright line.');
  if (!/SIL Open Font License, Version 1\.1/.test(license)) throw new Error('The Inter LICENSE is not the SIL OFL 1.1.');
  const firstLine = copyright.split(' Inter-Italic')[0]!;
  return `/*! Inter (https://rsms.me/inter). ${firstLine}. Licensed under the SIL Open Font License 1.1, see LICENSE next to this file. */`;
}

/** Writes the add-on into `out`. Returns the woff2 files that were copied. */
export function buildFonts(out: string): string[] {
  const license = readFileSync(resolve(packageDir, 'LICENSE'), 'utf8');
  const faces = SOURCES.flatMap(readFaces);
  const seen = new Set<string>();
  for (const face of faces) {
    if (seen.has(face.file)) throw new Error(`The font file ${face.file} is used twice.`);
    seen.add(face.file);
  }
  const css = [
    banner(license),
    ...faces.map((face) => face.rule),
    '/* The font token, with the lowest specificity: an unlayered app rule or configure({ font }) wins; a rule inside a cascade layer does not. */',
    `:where(:root) {\n  --glass-font: "${FAMILY}", ${systemStack()};\n}`,
  ].join('\n\n');

  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const face of faces) copyFileSync(resolve(packageDir, 'files', face.file), resolve(out, basename(face.file)));
  writeFileSync(resolve(out, 'LICENSE'), license);
  writeFileSync(resolve(out, 'inter.css'), `${css}\n`);
  return faces.map((face) => face.file);
}

if (import.meta.main) {
  const flag = process.argv.indexOf('--out');
  const target = flag === -1 ? defaultOut : resolve(process.argv[flag + 1] ?? '');
  if (flag !== -1 && !process.argv[flag + 1]) throw new Error('--out needs a folder.');
  buildFonts(target);
}
