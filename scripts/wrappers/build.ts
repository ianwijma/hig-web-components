// Wrapper build (G25). Builds the wrapper model from the Custom Elements Manifest (model.ts), then runs
// every framework generator found next to this file (scripts/wrappers/<name>.ts, exporting `generator`).
//   bun scripts/wrappers/build.ts [--only react,vue] [--manifest path]   writes the generated files
//   bun scripts/wrappers/build.ts --check                                 exits 1 when a file is missing or out of date, writes nothing
// A module that exports no `generator` is a shared helper and is skipped; a malformed `generator` is an error.
// A generator may write only under packages/<its name>/. Generated files are gitignored, like the Tabler icons.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildModel, declaredTypeNames, type GeneratedFile, type WrapperGenerator } from './model';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const SKIP = new Set(['model.ts', 'build.ts']);

/**
 * Loads every generator module in `dir`, sorted by name. A module without a `generator` export is a helper that
 * generators share and is skipped; one whose `generator` is not a `WrapperGenerator` is an error.
 */
export async function discoverGenerators(dir: string): Promise<WrapperGenerator[]> {
  const files = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts') && !SKIP.has(f));
  const generators: WrapperGenerator[] = [];
  for (const file of files) {
    const mod = (await import(pathToFileURL(join(dir, file)).href)) as { generator?: WrapperGenerator };
    if (!('generator' in mod)) continue;
    if (!mod.generator || typeof mod.generator.generate !== 'function' || !mod.generator.name) {
      throw new Error(`wrappers/generator: ${file} must export \`generator: WrapperGenerator\``);
    }
    generators.push(mod.generator);
  }
  return generators.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/** Throws when a generated path is absolute, climbs with `..`, or is outside packages/<name>/. */
export function checkPaths(generator: WrapperGenerator, files: GeneratedFile[]): void {
  for (const f of files) {
    const bad = isAbsolute(f.path) || f.path.split(/[\\/]/).includes('..') || !f.path.startsWith(`packages/${generator.name}/`);
    if (bad) throw new Error(`wrappers/path: generator ${generator.name} may write only under packages/${generator.name}/, not ${f.path}`);
  }
}

/** Type names declared anywhere in the analysed source (the CEM lists no type aliases), for `buildModel`. */
export function sourceTypeNames(srcDir: string): string[] {
  const files = (readdirSync(srcDir, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts'));
  return files.flatMap((f) => declaredTypeNames(readFileSync(join(srcDir, f), 'utf8')));
}

/** The files whose content on disk differs from the generated content (a missing file is stale). */
export function staleFiles(files: GeneratedFile[], base: string): string[] {
  return files
    .filter((f) => !existsSync(join(base, f.path)) || readFileSync(join(base, f.path), 'utf8') !== f.contents)
    .map((f) => f.path);
}

function option(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

if (import.meta.main) {
  const core = join(root, 'packages/core');
  let manifestPath = option('--manifest');
  // A run for some generators (`--only`) is what the package typecheck scripts do, in parallel (`bun run --filter '*' typecheck`):
  // each writes its manifest into its own temporary folder, so no run reads a manifest that another run is still writing.
  const scratch = !manifestPath && option('--only') ? mkdtempSync(join(tmpdir(), 'cem-')) : undefined;
  /** Removes the temporary folder, then exits (`process.exit` does not run a `finally`). */
  const fail = (code: number): never => {
    if (scratch) rmSync(scratch, { recursive: true, force: true });
    return process.exit(code);
  };
  let model: ReturnType<typeof buildModel>;
  try {
    if (!manifestPath) {
      const analyze = Bun.spawnSync([join(root, 'node_modules/.bin/cem'), 'analyze', ...(scratch ? ['--outdir', relative(core, scratch)] : [])], { cwd: core, stdout: 'inherit', stderr: 'inherit' });
      if (analyze.exitCode !== 0) fail(analyze.exitCode ?? 1);
      manifestPath = join(scratch ?? core, 'custom-elements.json');
    }
    if (!existsSync(manifestPath)) {
      console.error(`wrappers/missing: ${manifestPath} was not written`);
      fail(1);
    }
    const packageName = (JSON.parse(readFileSync(join(core, 'package.json'), 'utf8')) as { name: string }).name;
    model = buildModel(JSON.parse(readFileSync(manifestPath, 'utf8')), { packageName, sourceTypes: sourceTypeNames(join(core, 'src')) });
  } finally {
    // A manifest that fails to parse, or a model that fails to build, throws: the folder goes anyway.
    if (scratch) rmSync(scratch, { recursive: true, force: true });
  }
  for (const p of model.problems) console.warn(`wrappers/problem: ${p.where}: ${p.message}`);

  const only = option('--only')?.split(',');
  const check = process.argv.includes('--check');
  const generators = (await discoverGenerators(here)).filter((g) => !only || only.includes(g.name));
  if (generators.length === 0) console.log('no wrapper generators found');
  let stale = 0;
  for (const g of generators) {
    const files = await g.generate(model);
    checkPaths(g, files);
    if (check) {
      const list = staleFiles(files, root);
      for (const path of list) console.error(`wrappers/stale: ${path}`);
      stale += list.length;
      continue;
    }
    const changed = files.filter((f) => staleFiles([f], root).length > 0);
    for (const f of changed) {
      mkdirSync(dirname(join(root, f.path)), { recursive: true });
      writeFileSync(join(root, f.path), f.contents);
    }
    console.log(`${g.name}: wrote ${changed.length} file(s)`);
  }
  if (stale > 0) process.exit(1);
}
