// Generates the colour token files from packages/core/src/tokens/colors.ts.
//   bun scripts/build-tokens.ts                  writes colors.generated.ts
//   bun scripts/build-tokens.ts --css <path>     also writes a plain CSS file (selector :root)
//   bun scripts/build-tokens.ts --check          exits 1 when the committed file is out of date
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { generateColorModule, generateColorStylesheet } from '../packages/core/src/tokens/generate';

const generatedPath = resolve(import.meta.dir, '../packages/core/src/tokens/colors.generated.ts');
const args = process.argv.slice(2);
const moduleText = generateColorModule();

if (args.includes('--check')) {
  let current = '';
  try {
    current = readFileSync(generatedPath, 'utf8');
  } catch {
    // A missing file counts as out of date.
  }
  if (current !== moduleText) {
    console.error('packages/core/src/tokens/colors.generated.ts is out of date. Run: bun run tokens');
    process.exit(1);
  }
  console.log('Colour tokens OK.');
} else {
  writeFileSync(generatedPath, moduleText);
  const cssFlag = args.indexOf('--css');
  if (cssFlag !== -1) {
    const target = args[cssFlag + 1];
    if (!target) {
      console.error('--css needs a file path.');
      process.exit(1);
    }
    const cssPath = resolve(process.cwd(), target);
    mkdirSync(dirname(cssPath), { recursive: true });
    writeFileSync(cssPath, generateColorStylesheet());
  }
}
