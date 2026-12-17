// Checks a package against the rules in docs/conventions.md.
// The rule IDs here and the table in that page must stay in sync.
//
// Parsing: TypeScript 7 has no compiler API and Bun.Transpiler cannot parse
// TS standard decorators (`accessor`). So files are parsed with @babel/parser
// (typescript + decorators plugins) and the rules read the real TS AST,
// including comments (for `@fires`) and exact line numbers.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parse } from '@babel/parser';
import { isEventConstructorName, STANDARD_DOM_EVENTS } from './dom-events';

export interface Violation {
  rule: string;
  file: string;
  line?: number;
  message: string;
}

const KEBAB = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const GLASS_EVENT = /^glass-[a-z0-9]+(-[a-z0-9]+)*$/;
const ALLOWED_SUFFIXES = ['.ts', '.styles.ts', '.stories.ts', '.test.ts'];

// Side effects (Q24): calls that are fine at load time. Tagged templates are
// pure (their interpolations are still checked). The rest only create values.
const ALLOWED_TEMPLATE_TAGS = new Set(['css', 'html', 'svg']);
const ALLOWED_CALL_NAMES = new Set(['unsafeCSS', 'Symbol']);
const ALLOWED_MEMBER_CALLS = new Set(['Symbol.for', 'Object.freeze']);

// Class decorators allowed on a component class (the class in components/<f>/<f>.ts).
// `@customElement` is never allowed. The list starts empty; adding a name needs a decision.
const ALLOWED_CLASS_DECORATORS = new Set<string>();

const GLOBAL_OBJECTS = new Set(['window', 'globalThis', 'self']);
// Top-level assignments to these (any depth) run on import.
const GLOBAL_ASSIGN_ROOTS = new Set(['window', 'globalThis', 'self', 'document']);
const CUSTOM_ELEMENT_IMPORT_SOURCES = new Set(['lit/decorators.js', 'lit/decorators/custom-element.js']);

// Loose AST node: only the fields we read.
type AnyNode = { type: string; loc?: { start: { line: number } }; [key: string]: any };

const SKIP_KEYS = new Set(['loc', 'leadingComments', 'trailingComments', 'innerComments', 'extra']);

interface ParsedFile {
  path: string;
  rel: string;
  program: AnyNode;
  comments: AnyNode[];
  names: FileNames;
}

/** Names a file imports and declares, to tell globals from local and imported classes. */
interface FileNames {
  /** local name -> where it came from. Default and namespace imports use imported "default" / "*". */
  imports: Map<string, { source: string; imported: string }>;
  /** Classes, functions and variables declared anywhere in the file. */
  declared: Set<string>;
}

function collectNames(program: AnyNode): FileNames {
  const imports = new Map<string, { source: string; imported: string }>();
  const declared = new Set<string>();
  for (const stmt of program.body as AnyNode[]) {
    if (stmt.type !== 'ImportDeclaration') continue;
    for (const spec of stmt.specifiers as AnyNode[]) {
      let imported = 'default';
      if (spec.type === 'ImportNamespaceSpecifier') imported = '*';
      else if (spec.type === 'ImportSpecifier') {
        imported = spec.imported.type === 'Identifier' ? spec.imported.name : spec.imported.value;
      }
      imports.set(spec.local.name, { source: stmt.source.value, imported });
    }
  }
  visitAll(program, (n) => {
    if ((n.type === 'ClassDeclaration' || n.type === 'FunctionDeclaration') && n.id) declared.add(n.id.name);
    if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier') declared.add(n.id.name);
  });
  return { imports, declared };
}

function parseSource(raw: string): { program: AnyNode; comments: AnyNode[]; names: FileNames } {
  const file = parse(raw, {
    sourceType: 'module',
    plugins: ['typescript', 'decorators', 'decoratorAutoAccessors'],
    errorRecovery: false,
  });
  const program = file.program as AnyNode;
  return { program, comments: (file.comments ?? []) as AnyNode[], names: collectNames(program) };
}

function toPascal(name: string): string {
  return name
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

function isStoryOrTest(file: string): boolean {
  return file.endsWith('.stories.ts') || file.endsWith('.test.ts');
}

function walkTs(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkTs(full));
    else if (entry.name.endsWith('.ts')) out.push(full);
  }
  return out.sort();
}

const TS_EXPRESSION_WRAPPERS = new Set([
  'TSAsExpression',
  'TSSatisfiesExpression',
  'TSNonNullExpression',
  'TSTypeAssertion',
  'TSInstantiationExpression',
]);

/** TS nodes that hold only types (skipped at load time). Enums and modules emit code. */
const TS_RUNTIME_NODES = new Set([
  'TSEnumDeclaration',
  'TSEnumBody',
  'TSEnumMember',
  'TSModuleDeclaration',
  'TSModuleBlock',
  'TSExportAssignment',
]);

/** Removes TS-only wrappers: `x as const`, `x satisfies T`, `x!`, `(x)`. */
function unwrap(node: AnyNode | undefined | null): AnyNode | undefined {
  let n = node ?? undefined;
  while (n && (TS_EXPRESSION_WRAPPERS.has(n.type) || n.type === 'ParenthesizedExpression')) {
    n = n.expression;
  }
  return n;
}

/** String value of a string literal or an expression-free template literal. */
function staticString(node: AnyNode | undefined | null): string | undefined {
  const n = unwrap(node);
  if (!n) return undefined;
  if (n.type === 'StringLiteral') return n.value;
  if (n.type === 'TemplateLiteral' && n.expressions.length === 0) {
    return n.quasis[0]?.value.cooked ?? undefined;
  }
  return undefined;
}

/**
 * Visits every node with its ancestors (nearest last). `visit` returns false
 * to skip the node's children.
 */
function visitAll(
  node: AnyNode,
  visit: (n: AnyNode, ancestors: AnyNode[]) => boolean | void,
  ancestors: AnyNode[] = [],
): void {
  if (visit(node, ancestors) === false) return;
  ancestors.push(node);
  for (const key of Object.keys(node)) {
    if (SKIP_KEYS.has(key)) continue;
    const value = node[key];
    if (Array.isArray(value)) {
      for (const child of value) {
        if (child && typeof child.type === 'string') visitAll(child, visit, ancestors);
      }
    } else if (value && typeof value.type === 'string') {
      visitAll(value, visit, ancestors);
    }
  }
  ancestors.pop();
}

function isMember(node: AnyNode): boolean {
  return node.type === 'MemberExpression' || node.type === 'OptionalMemberExpression';
}

function isCall(node: AnyNode): boolean {
  return node.type === 'CallExpression' || node.type === 'OptionalCallExpression';
}

/** Name of `x.name` or `x['name']`. */
function memberName(node: AnyNode): string | undefined {
  if (!isMember(node)) return undefined;
  if (!node.computed) return node.property.type === 'Identifier' ? node.property.name : undefined;
  return staticString(node.property);
}

function isStaticTagName(node: AnyNode): boolean {
  return (
    (node.type === 'ClassProperty' || node.type === 'ClassAccessorProperty') &&
    node.static === true &&
    !node.computed &&
    node.key.type === 'Identifier' &&
    node.key.name === 'tagName'
  );
}

/** The string literal `static tagName` of a class, if it has one. */
function classTag(cls: AnyNode): string | undefined {
  const field = (cls.body.body as AnyNode[]).find(isStaticTagName);
  return field ? staticString(field.value) : undefined;
}

/** Entries of custom-events.json: names, and (name, tag) pairs written as "name|tag". */
interface EventList {
  names: Set<string>;
  pairs: Set<string>;
}

/**
 * Names from `@fires name - reason` or `@event name - reason` in JSDoc comments.
 * The value says whether the line has a non-empty reason.
 */
function documentedEvents(comments: AnyNode[]): Map<string, boolean> {
  const names = new Map<string, boolean>();
  for (const comment of comments) {
    if (comment.type !== 'CommentBlock' || !String(comment.value).startsWith('*')) continue;
    for (const line of String(comment.value).split('\n')) {
      const text = line.replace(/^\s*\*?\s?/, '').trim();
      const m = /^@(?:fires|event)\s+(?:\{[^}]*\}\s+)?(\S+)(.*)$/.exec(text);
      if (!m?.[1]) continue;
      const hasReason = /^\s+-\s+\S/.test(m[2] ?? '');
      names.set(m[1], (names.get(m[1]) ?? false) || hasReason);
    }
  }
  return names;
}

/** The JSDoc comments that belong to a class (they sit on the `export` when there is one). */
function classComments(cls: AnyNode, parent: AnyNode | undefined): AnyNode[] {
  const comments = [...(cls.leadingComments ?? [])];
  if (parent && (parent.type === 'ExportNamedDeclaration' || parent.type === 'ExportDefaultDeclaration')) {
    comments.push(...(parent.leadingComments ?? []));
  }
  return comments;
}

// ---------------------------------------------------------------------------
// Aliases (per file): customElement decorator imports, customElements objects.

interface Aliases {
  decoratorNames: Set<string>;
  decoratorNamespaces: Set<string>;
  /** Local names that hold the customElements registry (`const ce = customElements`). */
  registryNames: Set<string>;
  /** Local names bound to `customElements.define` (`const { define: d } = customElements`). */
  defineNames: Set<string>;
}

function isRegistry(node: AnyNode | undefined | null, aliases: Aliases): boolean {
  const n = unwrap(node);
  if (!n) return false;
  if (n.type === 'Identifier') return n.name === 'customElements' || aliases.registryNames.has(n.name);
  if (isMember(n) && memberName(n) === 'customElements') {
    const obj = unwrap(n.object);
    return obj?.type === 'Identifier' && GLOBAL_OBJECTS.has(obj.name);
  }
  return false;
}

function collectAliases(program: AnyNode): Aliases {
  const aliases: Aliases = {
    decoratorNames: new Set(),
    decoratorNamespaces: new Set(),
    registryNames: new Set(),
    defineNames: new Set(),
  };
  for (const stmt of program.body as AnyNode[]) {
    if (stmt.type !== 'ImportDeclaration' || !CUSTOM_ELEMENT_IMPORT_SOURCES.has(stmt.source.value)) continue;
    for (const spec of stmt.specifiers as AnyNode[]) {
      if (spec.type === 'ImportNamespaceSpecifier') aliases.decoratorNamespaces.add(spec.local.name);
      else if (spec.type === 'ImportSpecifier') {
        const imported = spec.imported.type === 'Identifier' ? spec.imported.name : spec.imported.value;
        if (imported === 'customElement') aliases.decoratorNames.add(spec.local.name);
      }
    }
  }
  // Two passes so an alias used before a later alias of it still resolves.
  for (let pass = 0; pass < 2; pass++) {
    visitAll(program, (node) => {
      if (node.type !== 'VariableDeclarator' || !isRegistry(node.init, aliases)) return;
      if (node.id.type === 'Identifier') aliases.registryNames.add(node.id.name);
      if (node.id.type === 'ObjectPattern') {
        for (const prop of node.id.properties as AnyNode[]) {
          if (prop.type !== 'ObjectProperty') continue;
          const key = prop.computed ? staticString(prop.key) : prop.key.name ?? prop.key.value;
          if (key !== 'define') continue;
          const local = prop.value.type === 'AssignmentPattern' ? prop.value.left : prop.value;
          if (local.type === 'Identifier') aliases.defineNames.add(local.name);
        }
      }
    });
  }
  return aliases;
}

function isDefineCall(node: AnyNode, aliases: Aliases): boolean {
  if (!isCall(node)) return false;
  const callee = unwrap(node.callee);
  if (!callee) return false;
  if (callee.type === 'Identifier') return aliases.defineNames.has(callee.name);
  return memberName(callee) === 'define' && isRegistry(callee.object, aliases);
}

function isCustomElementDecorator(node: AnyNode, aliases: Aliases): boolean {
  let expr = unwrap(node.expression);
  if (expr && isCall(expr)) expr = unwrap(expr.callee);
  if (!expr) return false;
  if (expr.type === 'Identifier') return expr.name === 'customElement' || aliases.decoratorNames.has(expr.name);
  if (isMember(expr) && memberName(expr) === 'customElement') {
    const obj = unwrap(expr.object);
    return obj?.type === 'Identifier' && aliases.decoratorNamespaces.has(obj.name);
  }
  return false;
}

// ---------------------------------------------------------------------------
// Event classes (across all files).

interface EventClassInfo {
  /** The known constructor at the bottom of the extends chain. */
  root: string;
  /** Static names passed to `super(...)`. Empty when the class has no own constructor. */
  names: string[];
  hasConstructor: boolean;
}

interface ResolvedCtor {
  /**
   * global: not declared in the file, or `window.X` / `globalThis.X` / `self.X`.
   * local: declared in this file.
   * relative: imported from a relative path (the name is the exported name).
   * external: imported from a package.
   */
  kind: 'global' | 'local' | 'relative' | 'external';
  name: string;
  /** The name as written in this file. */
  local: string;
}

/** Resolves the class in `new X()` or `extends X`. */
function resolveCtor(node: AnyNode | undefined | null, names: FileNames): ResolvedCtor | undefined {
  const n = unwrap(node);
  if (!n) return undefined;
  if (n.type === 'Identifier') {
    const imp = names.imports.get(n.name);
    if (imp) {
      return {
        kind: imp.source.startsWith('.') ? 'relative' : 'external',
        name: imp.imported === 'default' || imp.imported === '*' ? n.name : imp.imported,
        local: n.name,
      };
    }
    return { kind: names.declared.has(n.name) ? 'local' : 'global', name: n.name, local: n.name };
  }
  if (isMember(n)) {
    const obj = unwrap(n.object);
    const name = memberName(n);
    if (obj?.type === 'Identifier' && GLOBAL_OBJECTS.has(obj.name) && name) {
      return { kind: 'global', name, local: name };
    }
  }
  return undefined;
}

/** Name of a class: its id, or the variable it is assigned to (`const E = class extends ...`). */
function classNameOf(cls: AnyNode, ancestors: AnyNode[]): string | undefined {
  if (cls.id) return cls.id.name;
  const parent = ancestors[ancestors.length - 1];
  if (parent?.type === 'VariableDeclarator' && parent.id.type === 'Identifier') return parent.id.name;
  return undefined;
}

function superCalls(cls: AnyNode): AnyNode[] {
  const calls: AnyNode[] = [];
  for (const member of cls.body.body as AnyNode[]) {
    if (member.type === 'ClassMethod' && member.kind === 'constructor') {
      visitAll(member.body, (n) => {
        if (n.type === 'CallExpression' && n.callee.type === 'Super') calls.push(n);
      });
    }
  }
  return calls;
}

function hasConstructor(cls: AnyNode): boolean {
  return (cls.body.body as AnyNode[]).some((m) => m.type === 'ClassMethod' && m.kind === 'constructor');
}

/** Classes that extend a known event constructor or another such class, by name, across files. */
function collectEventClasses(files: ParsedFile[]): Map<string, EventClassInfo> {
  const classes: Array<{ name: string; cls: AnyNode; names: FileNames }> = [];
  for (const file of files) {
    visitAll(file.program, (n, ancestors) => {
      if (n.type !== 'ClassDeclaration' && n.type !== 'ClassExpression') return;
      const name = classNameOf(n, ancestors);
      if (name) classes.push({ name, cls: n, names: file.names });
    });
  }
  const result = new Map<string, EventClassInfo>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const { name, cls, names: fileNames } of classes) {
      if (result.has(name)) continue;
      const parent = resolveCtor(cls.superClass, fileNames);
      if (!parent) continue;
      let root: string | undefined;
      let inherited: EventClassInfo | undefined;
      if (parent.kind === 'global') {
        if (isEventConstructorName(parent.name)) root = parent.name;
      } else if (parent.kind === 'local' || parent.kind === 'relative') {
        inherited = result.get(parent.name);
        root = inherited?.root;
      }
      if (!root) continue;
      const own = hasConstructor(cls);
      const names = own
        ? superCalls(cls).flatMap((c) => {
            const s = staticString(c.arguments[0]);
            return s === undefined ? [] : [s];
          })
        : (inherited?.names ?? []);
      result.set(name, {
        root,
        names,
        hasConstructor: own || (inherited?.hasConstructor ?? false),
      });
      changed = true;
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// Layout and tag rules.

function checkLayout(root: string, violations: Violation[]): void {
  const componentsDir = join(root, 'src', 'components');
  if (!existsSync(componentsDir)) return;
  const rel = (p: string) => relative(root, p);

  for (const entry of readdirSync(componentsDir, { withFileTypes: true })) {
    const full = join(componentsDir, entry.name);
    if (!entry.isDirectory()) {
      violations.push({
        rule: 'layout/loose-file',
        file: rel(full),
        message: 'Files may not sit directly in src/components/. Put them in a component folder.',
      });
      continue;
    }

    const name = entry.name;
    if (!KEBAB.test(name) || name.startsWith('glass-')) {
      violations.push({
        rule: 'layout/folder-name',
        file: rel(full),
        message: `Folder "${name}" must be kebab-case and must not start with "glass-".`,
      });
    }

    const allowed = new Set(ALLOWED_SUFFIXES.map((s) => `${name}${s}`));
    const children = readdirSync(full, { withFileTypes: true });
    for (const child of children) {
      if (child.isDirectory()) {
        violations.push({
          rule: 'layout/nested-folder',
          file: rel(join(full, child.name)),
          message: `Component folder "${name}" may not contain sub-folders.`,
        });
      } else if (!allowed.has(child.name)) {
        violations.push({
          rule: 'layout/unexpected-file',
          file: rel(join(full, child.name)),
          message: `Unexpected file. Allowed: ${[...allowed].join(', ')}.`,
        });
      }
    }
    if (!children.some((c) => c.isFile() && c.name === `${name}.ts`)) {
      violations.push({
        rule: 'layout/missing-main',
        file: rel(full),
        message: `Folder "${name}" must contain ${name}.ts.`,
      });
    }
  }
}

function checkMainFile(root: string, files: Map<string, ParsedFile>, violations: Violation[]): void {
  const componentsDir = join(root, 'src', 'components');
  if (!existsSync(componentsDir)) return;
  for (const entry of readdirSync(componentsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const name = entry.name;
    const parsed = files.get(join(componentsDir, name, `${name}.ts`));
    if (!parsed) continue; // layout/missing-main or parse-error covers it
    const className = `Glass${toPascal(name)}`;

    const exported = new Set<string>();
    const classes = new Map<string, AnyNode>();
    for (const stmt of parsed.program.body as AnyNode[]) {
      if (stmt.type === 'ClassDeclaration' && stmt.id) classes.set(stmt.id.name, stmt);
      if (stmt.type === 'ExportNamedDeclaration') {
        const decl = stmt.declaration as AnyNode | null;
        if (decl?.type === 'ClassDeclaration' && decl.id) {
          classes.set(decl.id.name, decl);
          exported.add(decl.id.name);
        }
        for (const spec of (stmt.specifiers ?? []) as AnyNode[]) exported.add(spec.local.name);
      }
    }

    const cls = exported.has(className) ? classes.get(className) : undefined;
    const tagField = (cls?.body.body as AnyNode[] | undefined)?.find(isStaticTagName);
    const tag = staticString(tagField?.value);

    if (!cls || !tagField || tag === undefined) {
      violations.push({
        rule: 'tag/missing',
        file: parsed.rel,
        message: `Must export class ${className} with a string literal \`static tagName\`.`,
      });
      continue;
    }
    if (tag !== `glass-${name}`) {
      violations.push({
        rule: 'tag/mismatch',
        file: parsed.rel,
        line: tagField.loc?.start.line,
        message: `tagName "${tag}" must be "glass-${name}".`,
      });
    }
    checkDependencies(cls, tag, parsed, violations);
  }
}

/** Every `<glass-*>` in an `html`/`svg` template of the class, with its line. */
function templateTags(node: AnyNode | undefined | null, found: Array<{ tag: string; line?: number }>): void {
  if (!node || typeof node.type !== 'string') return;
  if (
    node.type === 'TaggedTemplateExpression' &&
    node.tag.type === 'Identifier' &&
    (node.tag.name === 'html' || node.tag.name === 'svg')
  ) {
    for (const quasi of node.quasi.quasis as AnyNode[]) {
      for (const m of String(quasi.value.cooked ?? quasi.value.raw).matchAll(/<(glass-[a-z0-9]+(?:-[a-z0-9]+)*)/g)) {
        found.push({ tag: m[1] as string, line: quasi.loc?.start.line });
      }
    }
  }
  for (const [key, value] of Object.entries(node)) {
    if (key === 'loc' || key === 'leadingComments' || key === 'trailingComments' || key === 'innerComments') continue;
    if (Array.isArray(value)) for (const child of value) templateTags(child as AnyNode, found);
    else if (value && typeof value === 'object') templateTags(value as AnyNode, found);
  }
}

/** G26-e: a component whose template uses another glass element lists its class in `static dependencies`. */
function checkDependencies(cls: AnyNode, ownTag: string, parsed: ParsedFile, violations: Violation[]): void {
  const found: Array<{ tag: string; line?: number }> = [];
  templateTags(cls.body, found);
  const isStaticDependencies = (m: AnyNode): boolean =>
    m.static === true && !m.computed && m.key?.type === 'Identifier' && m.key.name === 'dependencies';
  const members = cls.body.body as AnyNode[];
  const field = members.find(
    (m) => (m.type === 'ClassProperty' || m.type === 'ClassAccessorProperty') && isStaticDependencies(m),
  );
  // The lazy form: `static get dependencies() { return [X]; }` (needed when two modules import each other).
  const getter = members.find((m) => m.type === 'ClassMethod' && m.kind === 'get' && isStaticDependencies(m));
  const list: AnyNode | undefined = field
    ? field.value
    : (getter?.body?.body as AnyNode[] | undefined)?.find((s) => s.type === 'ReturnStatement')?.argument;
  const listed = new Set<string>();
  if (list?.type === 'ArrayExpression') {
    for (const el of list.elements as AnyNode[]) if (el?.type === 'Identifier') listed.add(el.name);
  }
  const reported = new Set<string>();
  for (const { tag, line } of found) {
    if (tag === ownTag || reported.has(tag)) continue;
    const className = `Glass${toPascal(tag.slice('glass-'.length))}`;
    if (listed.has(className)) continue;
    reported.add(tag);
    violations.push({
      rule: 'dependencies/missing',
      file: parsed.rel,
      line,
      message: `The template uses <${tag}> but \`static dependencies\` does not list ${className}.`,
    });
  }
}

// ---------------------------------------------------------------------------
// Side effects at load time.

type Report = (node: AnyNode, message: string) => void;

function scanLoadTime(node: AnyNode | undefined | null, aliases: Aliases, report: Report): void {
  if (!node || typeof node.type !== 'string') return;
  if (node.declare) return;
  const scan = (n: AnyNode | undefined | null) => scanLoadTime(n, aliases, report);
  const scanAll = (list: AnyNode[] | undefined | null) => list?.forEach(scan);

  switch (node.type) {
    case 'ImportDeclaration':
    case 'ExportAllDeclaration':
    case 'FunctionDeclaration':
    case 'FunctionExpression':
    case 'ArrowFunctionExpression':
      return;
    case 'ExportNamedDeclaration':
      if (!node.source) scan(node.declaration);
      return;
    case 'ObjectMethod':
      if (node.computed) scan(node.key);
      return;
    case 'ClassDeclaration':
    case 'ClassExpression': {
      // Decorators are skipped on purpose (side-effects/decorator covers them).
      // Calls in the extends clause are allowed (mixins: `extends A(B(LitElement))`),
      // except customElements.define.
      if (node.superClass) {
        visitAll(node.superClass, (n) => {
          if (isDefineCall(n, aliases)) {
            report(n, 'customElements.define at load time runs on import. Use define() from src/define.ts.');
          }
        });
      }
      for (const member of node.body.body as AnyNode[]) {
        if (member.type === 'StaticBlock') {
          scanAll(member.body);
          continue;
        }
        if (member.computed) scan(member.key);
        const isStaticField =
          (member.type === 'ClassProperty' ||
            member.type === 'ClassAccessorProperty' ||
            member.type === 'ClassPrivateProperty') &&
          member.static;
        if (isStaticField) scan(member.value);
      }
      return;
    }
    case 'AwaitExpression':
      report(node, 'Top-level await runs on import. Move it into a function.');
      return;
    case 'ForOfStatement':
      if (node.await) report(node, 'Top-level `for await` runs on import. Move it into a function.');
      break;
    case 'AssignmentExpression': {
      // `globalThis.x = 1`, `window.a.b ||= 2`, `document.title = 'x'`.
      let target: AnyNode | undefined = unwrap(node.left);
      while (target && isMember(target)) target = unwrap(target.object);
      if (target?.type === 'Identifier' && GLOBAL_ASSIGN_ROOTS.has(target.name) && isMember(unwrap(node.left) as AnyNode)) {
        report(node, 'Assigning to a global at load time runs on import. Move it into a function.');
      }
      break;
    }
    case 'TaggedTemplateExpression': {
      const tag = unwrap(node.tag);
      if (tag?.type === 'Identifier' && ALLOWED_TEMPLATE_TAGS.has(tag.name)) {
        scanAll(node.quasi.expressions);
      } else {
        report(node, 'Top-level tagged template calls a function on import. Move it into a function.');
      }
      return;
    }
    case 'CallExpression':
    case 'OptionalCallExpression': {
      if (isDefineCall(node, aliases)) {
        report(node, 'customElements.define at load time runs on import. Use define() from src/define.ts.');
        return;
      }
      const callee = unwrap(node.callee);
      const calleeName =
        callee?.type === 'Identifier'
          ? callee.name
          : callee && isMember(callee) && !callee.computed && unwrap(callee.object)?.type === 'Identifier'
            ? `${unwrap(callee.object)?.name}.${memberName(callee)}`
            : undefined;
      if (calleeName && (ALLOWED_CALL_NAMES.has(calleeName) || ALLOWED_MEMBER_CALLS.has(calleeName))) {
        scanAll(node.arguments);
        return;
      }
      report(node, 'Call at load time runs on import. Move it into a function.');
      return;
    }
    case 'NewExpression':
      report(node, '`new` at load time runs on import. Move it into a function.');
      return;
    default:
  }

  if (node.type.startsWith('TS') && !TS_EXPRESSION_WRAPPERS.has(node.type) && !TS_RUNTIME_NODES.has(node.type)) {
    return; // type-only
  }
  for (const key of Object.keys(node)) {
    if (SKIP_KEYS.has(key) || key === 'decorators') continue;
    const value = node[key];
    if (Array.isArray(value)) scanAll(value);
    else if (value && typeof value.type === 'string') scan(value);
  }
}

// ---------------------------------------------------------------------------
// Per-file rules.

/** The keys of the `SETTINGS` table in `src/config/settings.ts`. Empty when the package has no such file. */
function loadSettingNames(packageRoot: string): Set<string> {
  const names = new Set<string>();
  const path = join(packageRoot, 'src', 'config', 'settings.ts');
  if (!existsSync(path)) return names;
  try {
    const { program } = parseSource(readFileSync(path, 'utf8'));
    visitAll(program, (n) => {
      if (n.type !== 'VariableDeclarator' || n.id.type !== 'Identifier' || n.id.name !== 'SETTINGS') return true;
      let table = unwrap(n.init);
      if (table && isCall(table)) table = unwrap(table.arguments[0]);
      if (table?.type !== 'ObjectExpression') return false;
      for (const prop of table.properties as AnyNode[]) {
        if (prop.computed || (prop.type !== 'ObjectProperty' && prop.type !== 'ObjectMethod')) continue;
        if (prop.key.type === 'Identifier') names.add(prop.key.name);
        else if (prop.key.type === 'StringLiteral') names.add(prop.key.value);
      }
      return false;
    });
  } catch {
    // An unreadable settings file is reported by `parse-error`.
  }
  return names;
}

/** True for `@property(...)`: the public reactive property. `@state()` is internal, so it is not the setting. */
function isPropertyDecorator(decorator: AnyNode): boolean {
  const expr = decorator.expression;
  const callee = expr?.type === 'CallExpression' ? expr.callee : expr;
  return callee?.type === 'Identifier' && callee.name === 'property';
}

/**
 * member/setting-name: a class that extends another (an element, a mixin) may not declare a public instance field,
 * accessor or method named like a setting, such as `readonly motion = new MotionController(this)`. React 19 and Vue 3
 * set a property when the element has it, so the field would shadow the setting and the app's value would overwrite it.
 * A reactive property (`@property`) is the setting itself and is fine; `@state` is not. Use `#motion` (private) or another name.
 */
function checkSettingNames(
  cls: AnyNode,
  settingNames: Set<string>,
  addRule: (rule: string, node: AnyNode, message: string) => void,
): void {
  if (settingNames.size === 0 || !cls.superClass) return;
  for (const member of cls.body.body as AnyNode[]) {
    const kinds = ['ClassProperty', 'ClassAccessorProperty', 'ClassMethod', 'TSDeclareMethod'];
    if (!kinds.includes(member.type) || member.static || member.computed || member.kind === 'constructor') continue;
    const key = member.key;
    const name = key.type === 'Identifier' ? key.name : key.type === 'StringLiteral' ? key.value : undefined;
    if (name === undefined || !settingNames.has(name)) continue;
    if ((member.decorators as AnyNode[] | undefined)?.some(isPropertyDecorator)) continue;
    addRule(
      'member/setting-name',
      member,
      `"${name}" is a setting name. A public member with that name shadows the setting for frameworks that set properties. Make it private (#${name}) or rename it.`,
    );
  }
}

function checkSourceFile(
  parsed: ParsedFile,
  eventClasses: Map<string, EventClassInfo>,
  listed: EventList | undefined,
  settingNames: Set<string>,
  violations: Violation[],
): void {
  const { program, rel: relFile, names: fileNames } = parsed;
  const skipEventsAndEffects = isStoryOrTest(parsed.path);
  const isComponentMain = /^src\/components\/([^/]+)\/\1\.ts$/.test(relFile.split('\\').join('/'));
  const aliases = collectAliases(program);

  const addRule = (rule: string, node: AnyNode, message: string) => {
    violations.push({
      rule,
      file: relFile,
      ...(node.loc ? { line: node.loc.start.line } : {}),
      message,
    });
  };

  // `@fires` docs live in the leading JSDoc of the class that contains the `new`.
  const docCache = new Map<AnyNode, Map<string, boolean>>();
  const classDocs = (cls: AnyNode, parent: AnyNode | undefined): Map<string, boolean> => {
    let docs = docCache.get(cls);
    if (!docs) {
      docs = documentedEvents(classComments(cls, parent));
      docCache.set(cls, docs);
    }
    return docs;
  };

  /** Name rules for one event. `ancestors` is only used when `requireDoc` is set. */
  const checkEvent = (
    kind: string,
    nameNode: AnyNode | undefined,
    site: AnyNode,
    requireDoc: boolean,
    ancestors: AnyNode[],
  ) => {
    const name = staticString(nameNode);
    if (name === undefined) {
      addRule(
        'event/dynamic-name',
        site,
        `Event name must be a string literal or a template literal without expressions.`,
      );
      return;
    }
    checkEventName(kind, name, site, requireDoc, ancestors);
  };

  const checkEventName = (
    kind: string,
    name: string,
    site: AnyNode,
    requireDoc: boolean,
    ancestors: AnyNode[],
  ) => {
    if (STANDARD_DOM_EVENTS.has(name)) {
      if (kind === 'CustomEvent') {
        addRule('event/prefix', site, `CustomEvent may not reuse the standard DOM event name "${name}".`);
      }
      return;
    }
    if (!GLASS_EVENT.test(name)) {
      addRule('event/prefix', site, `Event "${name}" must be a standard DOM event or match glass-<kebab-name>.`);
      return;
    }
    if (!requireDoc) return;
    let clsIndex = -1;
    for (let i = ancestors.length - 1; i >= 0; i--) {
      const t = ancestors[i]?.type;
      if (t === 'ClassDeclaration' || t === 'ClassExpression') {
        clsIndex = i;
        break;
      }
    }
    if (clsIndex < 0) {
      addRule(
        'event/undocumented',
        site,
        `Event "${name}" is built outside a class. Custom events must be dispatched from a class with "@fires ${name} - <reason>" in its JSDoc.`,
      );
    } else {
      const cls = ancestors[clsIndex] as AnyNode;
      const reason = classDocs(cls, ancestors[clsIndex - 1]).get(name);
      if (reason === undefined) {
        addRule(
          'event/undocumented',
          site,
          `Event "${name}" needs "@fires ${name} - <reason>" in the JSDoc of the class that dispatches it.`,
        );
      } else if (!reason) {
        addRule('event/no-reason', site, `"@fires ${name}" needs " - <reason>" (why no native event fits).`);
      }
    }
    flagNotListed(name, clsIndex < 0 ? undefined : (ancestors[clsIndex] as AnyNode), site);
  };

  /**
   * G1-c: the list is keyed on (event name, component tag). In a class with a
   * static tagName the entry must match both. Elsewhere (base or helper class,
   * or no class) it matches by name only. One report per class and name.
   */
  const notListedSeen = new Map<AnyNode, Set<string>>();
  const flagNotListed = (name: string, cls: AnyNode | undefined, site: AnyNode) => {
    if (!listed) return;
    const tag = cls ? classTag(cls) : undefined;
    if (tag ? listed.pairs.has(`${name}|${tag}`) : listed.names.has(name)) return;
    const owner = cls ?? site;
    const seen = notListedSeen.get(owner) ?? new Set<string>();
    notListedSeen.set(owner, seen);
    if (seen.has(name)) return;
    seen.add(name);
    addRule(
      'event-list/not-listed',
      site,
      tag
        ? `Event "${name}" of ${tag} must be listed in custom-events.json with tag "${tag}".`
        : `Event "${name}" must be listed in custom-events.json.`,
    );
  };

  visitAll(program, (node, ancestors) => {
    // side-effects/decorator: @customElement anywhere, any other class decorator on a component.
    if (!skipEventsAndEffects && node.type === 'Decorator') {
      const parent = ancestors[ancestors.length - 1];
      const onClass = parent?.type === 'ClassDeclaration' || parent?.type === 'ClassExpression';
      if (isCustomElementDecorator(node, aliases)) {
        addRule('side-effects/decorator', node, '@customElement registers on import. Use define() instead.');
      } else if (onClass && isComponentMain) {
        let expr = unwrap(node.expression);
        if (expr && isCall(expr)) expr = unwrap(expr.callee);
        const name = expr?.type === 'Identifier' ? expr.name : undefined;
        if (!name || !ALLOWED_CLASS_DECORATORS.has(name)) {
          addRule(
            'side-effects/decorator',
            node,
            `Class decorator ${name ? `@${name}` : ''} is not in the allowed list (ALLOWED_CLASS_DECORATORS).`,
          );
        }
      }
    }

    // tag/prefix: applies to every file in src/.
    if (isDefineCall(node, aliases)) {
      const tag = staticString(node.arguments[0]);
      if (tag !== undefined && !tag.startsWith('glass-')) {
        addRule('tag/prefix', node, `Tag "${tag}" must start with "glass-".`);
      }
    }
    if (isStaticTagName(node)) {
      const tag = staticString(node.value);
      if (tag !== undefined && !tag.startsWith('glass-')) {
        addRule('tag/prefix', node, `Tag "${tag}" must start with "glass-".`);
      }
    }

    if (node.type === 'ClassDeclaration' || node.type === 'ClassExpression') {
      checkSettingNames(node, settingNames, addRule);
    }

    if (skipEventsAndEffects) return true;

    if (node.type === 'ClassDeclaration' || node.type === 'ClassExpression') {
      // A @fires glass-x on a component class needs its (name, tag) list entry,
      // even when nothing dispatches it.
      if (listed && classTag(node)) {
        const docs = classDocs(node, ancestors[ancestors.length - 1]);
        for (const name of docs.keys()) {
          if (name.startsWith('glass-')) flagNotListed(name, node, node);
        }
      }
      // Event subclasses: the name rules apply to their super(...) calls.
      const clsName = classNameOf(node, ancestors);
      const info = clsName ? eventClasses.get(clsName) : undefined;
      if (info && hasConstructor(node)) {
        for (const call of superCalls(node)) checkEvent(info.root, call.arguments[0], call, false, ancestors);
      }
    }

    if (node.type === 'NewExpression') {
      const ctor = resolveCtor(node.callee, fileNames);
      const unresolved = () =>
        addRule('event/unresolved', node, `Cannot verify the event name of "new ${ctor?.local}(...)".`);
      if (ctor?.kind === 'global') {
        if (isEventConstructorName(ctor.name)) checkEvent(ctor.name, node.arguments[0], node, true, ancestors);
      } else if (ctor && (ctor.kind === 'local' || ctor.kind === 'relative')) {
        const info = eventClasses.get(ctor.name);
        if (info) {
          if (!info.hasConstructor) checkEvent(info.root, node.arguments[0], node, true, ancestors);
          else for (const name of info.names) checkEventName(info.root, name, node, true, ancestors);
        } else if (isEventConstructorName(ctor.name) || isEventConstructorName(ctor.local)) {
          unresolved();
        }
      } else if (ctor?.kind === 'external') {
        if (isEventConstructorName(ctor.name) || isEventConstructorName(ctor.local)) unresolved();
      }
    }
    return true;
  });

  if (skipEventsAndEffects) return;

  // side-effects/top-level: code that runs when the module loads.
  for (const stmt of program.body as AnyNode[]) {
    scanLoadTime(stmt, aliases, (node, message) => addRule('side-effects/top-level', node, message));
  }
}

/**
 * G1-c: the central list of custom events (custom-events.json).
 * Returns the listed names and (name, tag) pairs, or undefined when the list is unusable
 * (then `event-list/not-listed` is not reported, `event-list/missing` is).
 */
function checkEventList(
  root: string,
  files: Map<string, ParsedFile>,
  violations: Violation[],
): EventList | undefined {
  const file = 'custom-events.json';
  const path = join(root, file);
  const report = (rule: string, message: string) => violations.push({ rule, file, message });
  if (!existsSync(path)) {
    report('event-list/missing', 'custom-events.json is missing.');
    return undefined;
  }
  let json: any;
  try {
    json = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    report('event-list/missing', 'custom-events.json is not valid JSON.');
    return undefined;
  }
  if (!json || typeof json !== 'object' || !Array.isArray(json.events)) {
    report('event-list/missing', 'custom-events.json must be { "$comment": "...", "events": [] }.');
    return undefined;
  }

  const names = new Set<string>();
  const pairs = new Set<string>();
  const seen = new Set<string>();
  for (const entry of json.events as unknown[]) {
    const e = entry as Record<string, unknown> | null;
    const isObject = !!e && typeof e === 'object';
    const hasTag = isObject && typeof e.tag === 'string';
    const hasClass = isObject && typeof e.class === 'string' && typeof e.file === 'string';
    // Exactly one of "tag" (a component) or "class" + "file" (a helper class without a tagName).
    if (!isObject || typeof e.name !== 'string' || hasTag === hasClass || (hasTag && ('class' in e || 'file' in e))) {
      report(
        'event-list/missing',
        'Each entry needs string "name" and exactly one of "tag" or "class" + "file" (and a "reason").',
      );
      continue;
    }
    const owner = hasTag ? (e.tag as string) : `class:${e.class as string}`;
    const key = `${e.name}|${owner}`;
    if (seen.has(key)) {
      report('event-list/missing', `Duplicate entry for "${e.name}" on "${hasTag ? e.tag : e.class}".`);
      continue;
    }
    seen.add(key);
    names.add(e.name);
    if (hasTag) pairs.add(key);

    if (typeof e.reason !== 'string' || !e.reason.trim()) {
      report('event-list/no-reason', `Entry "${e.name}" needs a reason (why no native event fits).`);
    }

    if (!hasTag) {
      // A helper class: the file must exist and hold the class, which has no static tagName and documents the event.
      const className = e.class as string;
      const parsed = files.get(join(root, e.file as string));
      let decl: AnyNode | undefined;
      let declStmt: AnyNode | undefined;
      for (const stmt of (parsed?.program.body ?? []) as AnyNode[]) {
        const d = stmt.type === 'ExportNamedDeclaration' ? (stmt.declaration as AnyNode | null) : stmt;
        if (d?.type === 'ClassDeclaration' && d.id?.name === className) {
          decl = d;
          declStmt = stmt;
        }
      }
      if (!decl || !declStmt) {
        report('event-list/unknown-class', `Entry "${e.name}": class ${className} not found in "${e.file}".`);
      } else if (classTag(decl) !== undefined) {
        report(
          'event-list/class-has-tag',
          `Entry "${e.name}": class ${className} has a static tagName. List it with "tag" instead.`,
        );
      } else if (!documentedEvents(classComments(decl, declStmt)).has(e.name)) {
        report(
          'event-list/no-fires',
          `Entry "${e.name}": class ${className} has no "@fires ${e.name} - <reason>" in its JSDoc.`,
        );
      }
      continue;
    }

    const tag = e.tag as string;
    const folder = /^glass-(.+)$/.exec(tag)?.[1];
    const parsed = folder
      ? files.get(join(root, 'src', 'components', folder, `${folder}.ts`))
      : undefined;
    if (!folder || !parsed) {
      report('event-list/unknown-tag', `Entry "${e.name}": tag "${tag}" is not a component (glass-<folder>).`);
      continue;
    }
    const className = `Glass${toPascal(folder)}`;
    for (const stmt of parsed.program.body as AnyNode[]) {
      const decl = stmt.type === 'ExportNamedDeclaration' ? (stmt.declaration as AnyNode | null) : stmt;
      if (decl?.type !== 'ClassDeclaration' || decl.id?.name !== className) continue;
      if (!documentedEvents(classComments(decl, stmt)).has(e.name)) {
        report(
          'event-list/no-fires',
          `Entry "${e.name}": class ${className} has no "@fires ${e.name} - <reason>" in its JSDoc.`,
        );
      }
    }
  }
  return { names, pairs };
}

function checkPackageJson(root: string, violations: Violation[]): void {
  const file = 'package.json';
  const path = join(root, file);
  const fail = (message: string): void => {
    violations.push({ rule: 'side-effects/package-json', file, message });
  };
  if (!existsSync(path)) return fail('package.json is missing.');
  let json: { sideEffects?: unknown };
  try {
    json = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return fail('package.json is not valid JSON.');
  }
  const value = json.sideEffects;
  const ok =
    value === false ||
    (Array.isArray(value) && value.every((v) => typeof v === 'string' && v.endsWith('.css')));
  if (!ok) fail('"sideEffects" must be false or an array of *.css globs.');
}

// ---------------------------------------------------------------------------
// Tokens: no hard-coded values in component styles (docs/conventions.md, section 8).
// Scans `css` and `unsafeCSS` text, `html`/`svg` attribute values (incl. inline
// `style="..."`) and `styleMap({...})` objects of component sources (not stories
// or tests), under any local name or namespace of the lit imports. Interpolations
// are treated as tokens (pure helpers such as concentric()), unless a unit or `#`
// is glued to them: `${n}px` and `#${x}` are hand-built values.

const LENGTH_UNITS = [
  'px|rem|em|pt|pc|q|cm|mm|in|ch|ex|cap|ic|lh|rlh|rex|rch|ric|rcap',
  'vh|vw|vi|vb|vmin|vmax|dvh|dvw|dvmin|dvmax|svh|svw|svmin|svmax|lvh|lvw|lvmin|lvmax',
  'cqw|cqh|cqi|cqb|cqmin|cqmax',
].join('|');
const LENGTH_RE = new RegExp(`(?<![\\w.#])(\\d*\\.\\d+|\\d+)(?:${LENGTH_UNITS})(?![\\w%])`, 'gi');
const EXPR_UNIT_RE = new RegExp(`__EXPR__(?:${LENGTH_UNITS})(?![\\w%])`, 'gi');
const HEX_COLOUR_RE = /(?<![\w#&-])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/gi;
const EXPR_HEX_RE = /(?<![\w#&-])#__EXPR__/g;
/** A declaration value: `:` up to `;` or `}` (a `{` first means it was a selector). */
const VALUE_RE = /:([^;{}]*)(?=[;}])/g;
const PERCENT_ONLY = /^(?:\d*\.?\d+%|0)(?:\s*\/?\s*(?:\d*\.?\d+%|0))*$/;
const COLOUR_ATTRS = new Set(['fill', 'stroke', 'color', 'stop-color', 'flood-color', 'lighting-color']);
const LENGTH_PROPS =
  /^(?:(?:min-|max-)?(?:width|height)|top|right|bottom|left|inset(?:-.+)?|(?:row-|column-)?gap|margin(?:-.+)?|padding(?:-.+)?|font-size|letter-spacing|border-.*(?:width|radius)|border-radius|border-width|outline-(?:width|offset)|text-indent|flex-basis)$/;
const COLOUR_FN_RE = /(?<![\w-])(?:rgba?|hsla?|hwb|oklch|oklab|lab|lch|color)\(/gi;
const DECLARATION_RE =
  /(?<![\w-])(font-size|line-height|font-weight|letter-spacing|border-radius|border-(?:top|bottom)-(?:left|right)-radius|border-(?:start|end)-(?:start|end)-radius|font-family|font)\s*:\s*([^;}{]*)/gi;
const CSS_WIDE = /^(?:inherit|initial|unset|revert|revert-layer|0)$/i;
const UNITLESS_RE = /^\d*\.?\d+$/;
/** Presentation attributes that hold geometry (path data, points), not CSS lengths. */
const GEOMETRY_ATTRS = new Set(['d', 'points', 'viewbox', 'transform']);
const STYLE_BLOCK_RE = /(<style\b[^>]*>)([\s\S]*?)(<\/style\s*>)/gi;
const EXPR = '__EXPR__';
const ALLOW_RE = /glass-allow-value:([^\n]*)/;

interface ValueFinding {
  offset: number;
  rule: string;
  message: string;
}

/** Blanks CSS comments (keeps newlines and offsets). */
function blankCssComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
}

function scanCssText(raw: string, base: number): ValueFinding[] {
  const text = blankCssComments(raw);
  const out: ValueFinding[] = [];
  const literalOffsets: number[] = [];

  for (const m of text.matchAll(LENGTH_RE)) {
    const i = m.index;
    // `--foo-2px` and `a-2px` are part of an identifier; `calc(1px -2px)` has a sign.
    if (text[i - 1] === '-' && /[\w]/.test(text[i - 2] ?? '')) continue;
    literalOffsets.push(i);
    out.push({
      offset: base + i,
      rule: 'no-hard-coded-values/length',
      message: `Hard-coded length "${m[0]}". Use a --glass-space-*, --glass-radius-* or --glass-size-* token.`,
    });
  }
  for (const m of text.matchAll(EXPR_UNIT_RE)) {
    literalOffsets.push(m.index);
    out.push({
      offset: base + m.index,
      rule: 'no-hard-coded-values/length',
      message: `Hard-coded length: a unit glued to an interpolation ("\${...}${m[0].slice(EXPR.length)}"). Use a --glass-space-*, --glass-radius-* or --glass-size-* token.`,
    });
  }
  // Colours only count in a declaration value, not in selectors (`#face {`).
  for (const v of (text + ';').matchAll(VALUE_RE)) {
    const value = v[1] ?? '';
    const valueStart = v.index + 1;
    const colours = [...value.matchAll(HEX_COLOUR_RE), ...value.matchAll(EXPR_HEX_RE)];
    for (const m of colours) {
      if (/url\(\s*['"]?$/i.test(value.slice(0, m.index))) continue; // `url(#clip)` is a fragment id
      literalOffsets.push(valueStart + m.index);
      out.push({
        offset: base + valueStart + m.index,
        rule: 'no-hard-coded-values/colour',
        message: `Hard-coded colour "${m[0]}". Use a --glass-color-* token.`,
      });
    }
  }
  for (const m of text.matchAll(COLOUR_FN_RE)) {
    literalOffsets.push(m.index);
    out.push({
      offset: base + m.index,
      rule: 'no-hard-coded-values/colour',
      message: `Hard-coded colour function "${m[0]}". Use a --glass-color-* token.`,
    });
  }
  for (const m of text.matchAll(DECLARATION_RE)) {
    const start = m.index;
    const end = start + m[0].length;
    if (literalOffsets.some((o) => o >= start && o < end)) continue; // already reported
    const value = (m[2] ?? '').replace(/!important/i, '').trim();
    if (value === '' || CSS_WIDE.test(value) || PERCENT_ONLY.test(value)) continue;
    if (value.includes('var(--') || value.includes(EXPR)) continue;
    if ((m[1] ?? '').toLowerCase() === 'line-height' && UNITLESS_RE.test(value)) continue;
    out.push({
      offset: base + start,
      rule: 'no-hard-coded-values/declaration',
      message: `\`${(m[1] ?? '').toLowerCase()}\` must use a --glass-* token, not "${value}".`,
    });
  }
  out.push(...scanPhysicalProperties(text, base));
  return out;
}

// RTL: component CSS uses logical properties (docs/conventions.md, section 8).
const PHYSICAL_BOX_RE =
  /(?<![\w.#:-])((?:margin|padding|scroll-margin|scroll-padding)-(?:left|right|top|bottom)|border-(?:left|right|top|bottom)(?:-(?:width|style|color))?|border-(?:top|bottom)-(?:left|right)-radius|left|right|top|bottom)\s*:/gi;
const PHYSICAL_KEYWORD_RE = /(?<![\w.#:-])(text-align|float|clear)\s*:\s*(left|right)(?![\w-])/gi;
const SIDE_TO_LOGICAL: Record<string, string> = {
  left: 'inline-start',
  right: 'inline-end',
  top: 'block-start',
  bottom: 'block-end',
};

function logicalFor(prop: string): string {
  const p = prop.toLowerCase();
  const corner = /^border-(top|bottom)-(left|right)-radius$/.exec(p);
  if (corner) {
    const block = corner[1] === 'top' ? 'start' : 'end';
    const inline = corner[2] === 'left' ? 'start' : 'end';
    return `border-${block}-${inline}-radius`;
  }
  const side = /^(.*?)-?(left|right|top|bottom)(-(?:width|style|color))?$/.exec(p);
  const sideName = SIDE_TO_LOGICAL[side?.[2] ?? ''] ?? '';
  const [axis, edge] = sideName.split('-') as [string, string];
  const prefix = side?.[1] ?? '';
  const suffix = side?.[3] ?? '';
  if (prefix === '') return `inset-${axis}-${edge}`;
  return `${prefix}-${axis}-${edge}${suffix}`;
}

const BACKGROUND_POSITION_RE = /(?<![\w.#:-])(background-position(?:-x)?)\s*:\s*([^;{}]*)/gi;
const FOUR_VALUE_RE =
  /(?<![\w.#:-])(margin|padding|scroll-margin|scroll-padding|border-width|border-style|border-color|border-radius|inset)\s*:\s*([^;{}]*)/gi;

/** Splits a value on spaces outside parentheses. */
function splitValue(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const ch of value) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    if (/\s/.test(ch) && depth === 0) {
      if (current !== '') parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  if (current !== '') parts.push(current);
  return parts;
}

function scanPhysicalProperties(text: string, base: number): ValueFinding[] {
  const out: ValueFinding[] = [];
  for (const m of text.matchAll(BACKGROUND_POSITION_RE)) {
    if (!/(?<![\w-])(left|right)(?![\w-])/i.test(m[2] ?? '')) continue;
    out.push({
      offset: base + m.index,
      rule: 'css/physical-property',
      message: `\`${(m[1] ?? '').toLowerCase()}\` with \`left\`/\`right\` does not mirror. Use a direction-aware value (a custom property, or a \`:host(:dir(rtl))\` rule).`,
    });
  }
  // Four values with left != right (the 4th and 2nd; for `border-radius` the two corners of each edge) name physical sides.
  // Symmetric values (`0 8px 0 8px`) and shorter forms (they are symmetric) pass. A `/` in `border-radius` is skipped: known limit.
  for (const m of text.matchAll(FOUR_VALUE_RE)) {
    const prop = (m[1] ?? '').toLowerCase();
    const value = (m[2] ?? '').replace(/!important/i, '').trim();
    if (value.includes('/') || value.includes(EXPR)) continue;
    const v = splitValue(value);
    if (v.length !== 4) continue;
    const asymmetric =
      prop === 'border-radius' ? v[0] !== v[1] || v[3] !== v[2] : v[1] !== v[3];
    if (!asymmetric) continue;
    out.push({
      offset: base + m.index,
      rule: 'css/physical-property',
      message: `Four-value \`${prop}\` sets physical sides (left differs from right). Use the logical longhands (\`${prop === 'inset' ? 'inset-inline-start' : prop === 'border-radius' ? 'border-start-start-radius' : `${prop}-inline-start`}\`, ...).`,
    });
  }
  for (const m of text.matchAll(PHYSICAL_BOX_RE)) {
    const prop = (m[1] ?? '').toLowerCase();
    out.push({
      offset: base + m.index,
      rule: 'css/physical-property',
      message: `Physical property \`${prop}\`. Use the logical \`${logicalFor(prop)}\` (RTL and writing modes).`,
    });
  }
  for (const m of text.matchAll(PHYSICAL_KEYWORD_RE)) {
    const prop = (m[1] ?? '').toLowerCase();
    const value = (m[2] ?? '').toLowerCase();
    const logical =
      prop === 'text-align' ? (value === 'left' ? 'start' : 'end') : `inline-${value === 'left' ? 'start' : 'end'}`;
    out.push({
      offset: base + m.index,
      rule: 'css/physical-property',
      message: `Physical \`${prop}: ${value}\`. Use \`${prop}: ${logical}\` (RTL and writing modes).`,
    });
  }
  return out;
}

function checkHardCodedValues(parsed: ParsedFile, violations: Violation[]): void {
  if (!parsed.rel.split(/[\\/]/).join('/').startsWith('src/components/') || isStoryOrTest(parsed.rel)) return;

  // Escape hatch: `glass-allow-value: <reason>` on the same line or the line above.
  const allowed = new Set<number>();
  readFileSync(parsed.path, 'utf8')
    .split('\n')
    .forEach((line, idx) => {
      const m = ALLOW_RE.exec(line);
      if (!m) return;
      const reason = (m[1] ?? '').replace(/\*\/.*$/, '').replace(/-->.*$/, '').trim();
      if (reason === '') {
        violations.push({
          rule: 'no-hard-coded-values/allow-no-reason',
          file: parsed.rel,
          line: idx + 1,
          message: '`glass-allow-value:` needs a reason.',
        });
        return;
      }
      allowed.add(idx + 1);
    });

  const { kinds, namespaces } = litBindings(parsed.program);
  const kindOf = (callee: AnyNode): LitKind | undefined => {
    if (callee.type === 'Identifier') return kinds.get(callee.name as string);
    if (
      callee.type === 'MemberExpression' &&
      !callee.computed &&
      callee.object.type === 'Identifier' &&
      namespaces.has(callee.object.name as string) &&
      callee.property.type === 'Identifier'
    ) {
      return LIT_KINDS.get(callee.property.name as string);
    }
    return undefined;
  };

  const report = (src: SourceText, findings: ValueFinding[]): void => {
    for (const f of findings) {
      const line = src.lineAt(f.offset);
      if (allowed.has(line) || allowed.has(line - 1)) continue;
      violations.push({ rule: f.rule, file: parsed.rel, line, message: f.message });
    }
  };

  // `const X = '...'` / `` `...` `` bindings, so `unsafeCSS(X)` scans the literal.
  const constLiterals = new Map<string, AnyNode>();
  visitAll(parsed.program, (n) => {
    if (n.type !== 'VariableDeclaration' || n.kind !== 'const') return;
    for (const d of n.declarations as AnyNode[]) {
      const init = unwrap(d.init);
      if (
        d.id.type === 'Identifier' &&
        init &&
        (init.type === 'StringLiteral' || init.type === 'TemplateLiteral' || init.type === 'BinaryExpression')
      ) {
        constLiterals.set(d.id.name as string, init);
      }
    }
  });

  /** `x.style` or a bare `style` identifier. */
  const isStyleObject = (node: AnyNode | undefined): boolean => {
    const o = unwrap(node);
    if (!o) return false;
    if (o.type === 'Identifier') return o.name === 'style';
    return isMember(o) && !o.computed && o.property.type === 'Identifier' && o.property.name === 'style';
  };
  const propName = (node: AnyNode): string | undefined =>
    node.type === 'Identifier' && !node.computed ? (node.name as string) : undefined;

  visitAll(parsed.program, (n) => {
    if (n.type === 'AssignmentExpression' && n.operator === '=' && isMember(n.left) && isStyleObject(n.left.object)) {
      const key = n.left.computed ? staticString(n.left.property) : propName(n.left.property);
      if (key === undefined) return;
      const src = new SourceText();
      if (key === 'cssText') src.appendValue(unwrap(n.right) ?? n.right);
      else {
        src.add(`${key.startsWith('--') ? key : key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}:`, n.loc?.start.line ?? 1);
        src.appendValue(unwrap(n.right) ?? n.right);
        src.text += ';';
      }
      report(src, scanCssText(src.text, 0));
      return;
    }
    if (
      n.type === 'CallExpression' &&
      isMember(n.callee) &&
      !n.callee.computed &&
      propName(n.callee.property) === 'setProperty' &&
      isStyleObject(n.callee.object)
    ) {
      const [nameArg, valueArg] = n.arguments as AnyNode[];
      const key = staticString(nameArg);
      if (key !== undefined && valueArg) {
        const src = new SourceText();
        src.add(`${key}:`, n.loc?.start.line ?? 1);
        src.appendValue(unwrap(valueArg) ?? valueArg);
        src.text += ';';
        report(src, scanCssText(src.text, 0));
      }
      return;
    }
    if (n.type === 'TaggedTemplateExpression') {
      const kind = kindOf(n.tag);
      if (kind !== 'css' && kind !== 'html' && kind !== 'svg') return;
      // Join quasis with a placeholder; remember where each quasi starts (offset, source line).
      const src = new SourceText();
      (n.quasi.quasis as AnyNode[]).forEach((q, i) => {
        if (i > 0) src.text += EXPR;
        src.add(q.value.raw as string, q.loc?.start.line ?? 1);
      });
      report(src, kind === 'css' ? scanCssText(src.text, 0) : scanMarkupText(src.text));
    } else if (n.type === 'CallExpression') {
      const kind = kindOf(n.callee);
      const arg = (n.arguments as AnyNode[])[0];
      if (!arg) return;
      if (kind === 'unsafeCSS') {
        const src = new SourceText();
        src.appendValue(arg.type === 'Identifier' ? (constLiterals.get(arg.name as string) ?? arg) : arg);
        report(src, scanCssText(src.text, 0));
      } else if (kind === 'styleMap' && arg.type === 'ObjectExpression') {
        const src = new SourceText();
        for (const prop of arg.properties as AnyNode[]) {
          if (prop.type !== 'ObjectProperty') continue;
          const key = prop.key as AnyNode;
          const name =
            key.type === 'Identifier' && !prop.computed
              ? (key.name as string)
              : key.type === 'StringLiteral'
                ? (key.value as string)
                : undefined;
          if (name === undefined) continue;
          const css = name.startsWith('--') ? name : name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
          const line = prop.loc?.start.line ?? 1;
          src.add(`${css}:`, line);
          const value = prop.value as AnyNode;
          if (value.type === 'NumericLiteral') {
            const unit = LENGTH_PROPS.test(css) && value.value !== 0 ? 'px' : '';
            src.text += `${value.value}${unit}`;
          } else {
            src.appendValue(value);
          }
          src.text += ';';
        }
        report(src, scanCssText(src.text, 0));
      }
    }
  });
}

type LitKind = 'css' | 'html' | 'svg' | 'unsafeCSS' | 'styleMap';
const LIT_KINDS = new Map<string, LitKind>(
  (['css', 'html', 'svg', 'unsafeCSS', 'styleMap'] as const).map((k) => [k, k]),
);

/** Local names (incl. renamed imports) and namespaces of the lit helpers in a file. */
function litBindings(program: AnyNode): { kinds: Map<string, LitKind>; namespaces: Set<string> } {
  const kinds = new Map<string, LitKind>(LIT_KINDS);
  const namespaces = new Set<string>();
  for (const stmt of program.body as AnyNode[]) {
    if (stmt.type !== 'ImportDeclaration' || !/^@?lit(?:-html|-element)?(?:[/].*)?$/.test(stmt.source.value)) continue;
    for (const spec of stmt.specifiers as AnyNode[]) {
      if (spec.type === 'ImportNamespaceSpecifier') namespaces.add(spec.local.name as string);
      else if (spec.type === 'ImportSpecifier') {
        const imported = (spec.imported.name ?? spec.imported.value) as string;
        const kind = LIT_KINDS.get(imported);
        if (kind) kinds.set(spec.local.name as string, kind);
      }
    }
  }
  return { kinds, namespaces };
}

/** Text with a source line per segment, so findings map back to lines. */
class SourceText {
  text = '';
  private segments: Array<{ offset: number; line: number }> = [];

  add(s: string, line: number): void {
    this.segments.push({ offset: this.text.length, line });
    this.text += s;
  }

  /** Flattens strings, template literals and `+` chains; anything else is an interpolation. */
  appendValue(node: AnyNode): void {
    if (node.type === 'StringLiteral') this.add(node.value as string, node.loc?.start.line ?? 1);
    else if (node.type === 'TemplateLiteral') {
      (node.quasis as AnyNode[]).forEach((q, i) => {
        if (i > 0) this.appendValue((node.expressions as AnyNode[])[i - 1] as AnyNode);
        this.add(q.value.raw as string, q.loc?.start.line ?? 1);
      });
    } else if (node.type === 'BinaryExpression' && node.operator === '+') {
      this.appendValue(node.left);
      this.appendValue(node.right);
    } else this.text += EXPR;
  }

  lineAt(offset: number): number {
    let seg = this.segments[0] ?? { offset: 0, line: 1 };
    for (const s of this.segments) if (s.offset <= offset) seg = s;
    let lines = 0;
    for (let i = seg.offset; i < offset; i++) if (this.text[i] === '\n') lines++;
    return seg.line + lines;
  }
}

const ATTR_RE = /([\w:.@?-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

/** `html`/`svg` template text: inline `style=` and presentation attributes. */
function scanMarkupText(raw: string): ValueFinding[] {
  const out: ValueFinding[] = [];
  // `<style>` blocks hold CSS: scan their contents as CSS, then blank them for the attribute scan.
  let text = raw;
  for (const b of raw.matchAll(STYLE_BLOCK_RE)) {
    const open = b[1] ?? '';
    const css = b[2] ?? '';
    const start = b.index + open.length;
    out.push(...scanCssText(css, start));
    text = text.slice(0, start) + css.replace(/[^\n]/g, ' ') + text.slice(start + css.length);
  }
  for (const m of text.matchAll(ATTR_RE)) {
    const name = (m[1] ?? '').toLowerCase();
    const value = m[2] ?? m[3] ?? '';
    const base = m.index + m[0].indexOf(value, m[0].indexOf('=') + 1);
    if (GEOMETRY_ATTRS.has(name)) continue;
    if (name === 'style') {
      out.push(...scanCssText(value, base));
      continue;
    }
    out.push(...scanCssText(value, base).filter((f) => f.rule !== 'no-hard-coded-values/declaration' && f.rule !== 'css/physical-property'));
    if (!COLOUR_ATTRS.has(name)) continue;
    for (const c of [...value.matchAll(HEX_COLOUR_RE), ...value.matchAll(EXPR_HEX_RE)]) {
      out.push({
        offset: base + c.index,
        rule: 'no-hard-coded-values/colour',
        message: `Hard-coded colour "${c[0]}". Use a --glass-color-* token.`,
      });
    }
  }
  return out;
}

export function checkConventions(packageRoot: string): Violation[] {
  const violations: Violation[] = [];
  checkPackageJson(packageRoot, violations);
  checkLayout(packageRoot, violations);

  const srcDir = join(packageRoot, 'src');
  const files = new Map<string, ParsedFile>();
  if (existsSync(srcDir)) {
    for (const path of walkTs(srcDir)) {
      const rel = relative(packageRoot, path);
      try {
        files.set(path, { path, rel, ...parseSource(readFileSync(path, 'utf8')) });
      } catch (error) {
        violations.push({
          rule: 'parse-error',
          file: rel,
          message: `Could not parse file: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
    }
  }

  checkMainFile(packageRoot, files, violations);
  const listed = checkEventList(packageRoot, files, violations);
  const eventClasses = collectEventClasses([...files.values()]);
  const settingNames = loadSettingNames(packageRoot);
  for (const parsed of files.values()) {
    checkSourceFile(parsed, eventClasses, listed, settingNames, violations);
    checkHardCodedValues(parsed, violations);
  }

  return violations.sort(
    (a, b) =>
      a.file.localeCompare(b.file) || (a.line ?? 0) - (b.line ?? 0) || a.rule.localeCompare(b.rule),
  );
}
