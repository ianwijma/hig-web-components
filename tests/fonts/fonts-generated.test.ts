// The generated Inter add-on is complete: a rule per file, every url exists, the licence sits next to it (G6).
import { expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../../packages/core/src/fonts/inter/', import.meta.url));
const css = readFileSync(resolve(dir, 'inter.css'), 'utf8');

test('inter.css starts with the licence banner', () => {
  expect(css.startsWith('/*! Inter')).toBe(true);
  expect(css.split('\n')[0]).toContain('SIL Open Font License 1.1');
  expect(css.split('\n')[0]).toContain('LICENSE');
});

test('there is one @font-face per woff2 file and every url exists', () => {
  const files = readdirSync(dir).filter((name) => name.endsWith('.woff2'));
  const urls = [...css.matchAll(/url\(\.\/([^)]+\.woff2)\) format\("woff2"\)/g)].map((m) => m[1]!);
  const faces = css.match(/@font-face\s*\{/g) ?? [];
  expect(faces.length).toBe(files.length);
  expect(new Set(urls)).toEqual(new Set(files));
  expect(urls.length).toBe(files.length);
  for (const url of urls) expect(existsSync(resolve(dir, url))).toBe(true);
  expect(css.match(/font-style: italic/g)?.length).toBe(files.length / 2);
  expect(css.match(/font-weight: 100 900;/g)?.length).toBe(files.length);
  expect(css.match(/unicode-range:/g)?.length).toBe(files.length);
});

test('the OFL licence is next to the css and the token rule has no specificity', () => {
  expect(readFileSync(resolve(dir, 'LICENSE'), 'utf8')).toContain('SIL OPEN FONT LICENSE Version 1.1');
  expect(css).toMatch(/:where\(:root\) \{\s*--glass-font: "Inter Variable", system-ui,/);
});
