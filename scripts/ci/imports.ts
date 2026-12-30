// Which files does a file use? Follows imports and the relative paths in strings (a test names its fixture in `new URL()`).
import { dirname, join, normalize } from 'node:path';
import { parseSync } from 'vite';

/** The index of the core package. Nearly every fixture imports from it, so an import by name counts for the module of that name only. */
export const BARREL = 'packages/core/src/index.ts';
const PACKAGE = /^@hig-design\/(core|react|vue)$/;

interface Import {
  readonly target: string;
  /** The names it imports, or null for the whole module. */
  readonly names: readonly string[] | null;
}
type Node = Record<string, unknown>;

/** Reads the imports of one file. `find` gives the repository path of a relative path, or undefined when there is no such file. */
export function importsOf(file: string, code: string, find: (path: string) => string | undefined): Import[] {
  const { program, errors } = parseSync(file, code);
  if (errors.length > 0) throw new Error(`${file}: ${errors[0]!.message}`);
  const found: Import[] = [];
  const add = (path: string, names: readonly string[] | null): void => {
    const name = PACKAGE.exec(path)?.[1];
    if (!name && !/^\.\.?\//.test(path)) return;
    const target = find(name ? `packages/${name}/src/index` : normalize(join(dirname(file), path.replace(/\?.*$/, ''))));
    if (target && target !== file) found.push({ target, names });
  };
  /** The names of an import or export list; undefined when all of them are types, which have no effect in a browser. */
  const namesOf = (list: Node[], kind: 'importKind' | 'exportKind', key: 'imported' | 'local'): string[] | null | undefined => {
    const values = list.filter((item) => item[kind] !== 'type');
    if (list.length > 0 && values.length === 0) return undefined;
    if (list.length === 0 || values.some((item) => !item[key] || item.type === 'ImportDefaultSpecifier' || item.type === 'ImportNamespaceSpecifier')) return null;
    return values.map((item) => String((item[key] as Node).name ?? (item[key] as Node).value));
  };
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (!value || typeof value !== 'object') return;
    const node = value as Node;
    const source = (node.source as Node | null | undefined)?.value;
    if (node.type === 'ImportDeclaration' || node.type === 'ExportNamedDeclaration' || node.type === 'ExportAllDeclaration') {
      if (typeof source === 'string') {
        if (node.importKind === 'type' || node.exportKind === 'type') return;
        const list = (node.specifiers ?? []) as Node[];
        const names = node.type === 'ImportDeclaration' ? namesOf(list, 'importKind', list[0]?.type === 'ImportSpecifier' ? 'imported' : 'local') : node.type === 'ExportNamedDeclaration' ? namesOf(list, 'exportKind', 'local') : null;
        if (names !== undefined) add(source, names);
        return;
      }
    } else if (node.type === 'Literal' && typeof node.value === 'string') add(node.value, null);
    else if (node.type === 'TemplateElement') add(String((node.value as Node).cooked ?? ''), null);
    for (const child of Object.values(node)) visit(child);
  };
  visit(program.body);
  return found;
}

/** For every name that the index exports: the module it comes from. */
export function exportsOf(code: string, find: (path: string) => string | undefined): Map<string, string> {
  const origin = new Map<string, string>();
  for (const node of parseSync(BARREL, code).program.body as unknown as Node[]) {
    const source = (node.source as Node | null | undefined)?.value;
    if (node.type !== 'ExportNamedDeclaration' || typeof source !== 'string') continue;
    const target = find(normalize(join(dirname(BARREL), source)));
    for (const item of node.specifiers as Node[]) if (target) origin.set(String((item.exported as Node).name), target);
  }
  return origin;
}

export class Graph {
  readonly #imports = new Map<string, Import[]>();
  readonly #exports: Map<string, string>;

  /** `files` are all files in git, `read` gives the text of one. */
  constructor(files: readonly string[], read: (file: string) => string) {
    const known = new Set(files);
    const find = (path: string): string | undefined =>
      [path, `${path}.ts`, `${path}.tsx`, `${path}/index.ts`, path.replace(/\.js$/, '.ts')].find((candidate) => known.has(candidate));
    for (const file of files) if (/\.(ts|tsx|mts|mjs)$/.test(file)) this.#imports.set(file, importsOf(file, read(file), find));
    this.#exports = exportsOf(read(BARREL), find);
  }

  has(file: string): boolean {
    return this.#imports.has(file);
  }

  /** The names whose module is not the same as in `code`, an older version of the index. */
  movedExports(code: string): Set<string> {
    const before = exportsOf(code, (path) => (this.has(`${path}.ts`) ? `${path}.ts` : undefined));
    return new Set([...this.#exports].filter(([name, target]) => before.get(name) !== target).map(([name]) => name));
  }

  /** Does `file` import the whole index, or one of `names` from it? */
  usesBarrel(file: string, names: ReadonlySet<string>): boolean {
    return (this.#imports.get(file) ?? []).some((item) => item.target === BARREL && (!item.names || item.names.some((name) => names.has(name))));
  }

  /** `file` and everything it uses. */
  uses(file: string): Set<string> {
    const seen = new Set([file]);
    for (const current of seen) {
      for (const { target, names } of this.#imports.get(current) ?? []) {
        const modules = target === BARREL && names ? names.map((name) => this.#exports.get(name) ?? BARREL) : [target];
        for (const module of modules) seen.add(module);
      }
    }
    return seen;
  }
}
