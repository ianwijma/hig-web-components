// Generates the token files from packages/core/src/tokens/colors.ts, metrics.ts, motion.ts and material.ts.
//   bun scripts/build-tokens.ts                  writes colors.generated.ts, metrics.generated.ts, motion.generated.ts and material.generated.ts
//   bun scripts/build-tokens.ts --css <path>     also writes a plain CSS file (colours, metrics, motion, then material; selector :root)
//   bun scripts/build-tokens.ts --check          exits 1 when a committed file is out of date
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import {
  generateColorModule,
  generateMaterialModule,
  generateMetricModule,
  generateMotionModule,
  generateTokenStylesheet,
} from '../packages/core/src/tokens/generate';

const tokensDir = resolve(import.meta.dir, '../packages/core/src/tokens');
const args = process.argv.slice(2);
const files = [
  { path: resolve(tokensDir, 'colors.generated.ts'), text: generateColorModule(), label: 'colors.generated.ts' },
  { path: resolve(tokensDir, 'metrics.generated.ts'), text: generateMetricModule(), label: 'metrics.generated.ts' },
  { path: resolve(tokensDir, 'motion.generated.ts'), text: generateMotionModule(), label: 'motion.generated.ts' },
  { path: resolve(tokensDir, 'material.generated.ts'), text: generateMaterialModule(), label: 'material.generated.ts' },
];

if (args.includes('--check')) {
  let stale = false;
  for (const file of files) {
    let current = '';
    try {
      current = readFileSync(file.path, 'utf8');
    } catch {
      // A missing file counts as out of date.
    }
    if (current !== file.text) {
      console.error(`packages/core/src/tokens/${file.label} is out of date. Run: bun run tokens`);
      stale = true;
    }
  }
  if (stale) process.exit(1);
  console.log('Tokens OK.');
} else {
  for (const file of files) writeFileSync(file.path, file.text);
  const cssFlag = args.indexOf('--css');
  if (cssFlag !== -1) {
    const target = args[cssFlag + 1];
    if (!target) {
      console.error('--css needs a file path.');
      process.exit(1);
    }
    const cssPath = resolve(process.cwd(), target);
    mkdirSync(dirname(cssPath), { recursive: true });
    writeFileSync(cssPath, generateTokenStylesheet());
  }
}
