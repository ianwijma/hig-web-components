// Runs the convention checks on packages/core. See docs/conventions.md.
import { resolve } from 'node:path';
import { checkConventions } from './conventions/check';

const repoRoot = resolve(import.meta.dir, '..');
const packageRoot = resolve(repoRoot, 'packages/core');
const violations = checkConventions(packageRoot);

if (violations.length > 0) {
  for (const v of violations) {
    const where = v.line === undefined ? v.file : `${v.file}:${v.line}`;
    console.error(`packages/core/${where} ${v.rule} ${v.message}`);
  }
  console.error(`${violations.length} convention violation(s).`);
  process.exit(1);
}
console.log('Conventions OK (packages/core).');
