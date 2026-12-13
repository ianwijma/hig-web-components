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

export interface Violation {
  rule: string;
  file: string;
  line?: number;
  message: string;
}

// P6: events the browser already has. Re-dispatch with `new Event`; a
// `CustomEvent` never reuses these names. Adding one needs a decision.
const NATIVE_EVENTS = new Set([
  'input',
  'change',
  'toggle',
  'beforetoggle',
  'close',
  'cancel',
  'command',
  'invalid',
  'scroll',
  'scrollend',
  'focus',
  'blur',
  'click',
]);

const KEBAB = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const GLASS_EVENT = /^glass-[a-z0-9]+(-[a-z0-9]+)*$/;
const ALLOWED_SUFFIXES = ['.ts', '.styles.ts', '.stories.ts', '.test.ts'];

// Loose AST node: only the fields we read.
type AnyNode = { type: string; loc?: { start: { line: number } }; [key: string]: any };

const SKIP_KEYS = new Set(['loc', 'leadingComments', 'trailingComments', 'innerComments', 'extra']);

function parseSource(raw: string): { program: AnyNode; comments: AnyNode[] } {
  const file = parse(raw, {
    sourceType: 'module',
    plugins: ['typescript', 'decorators', 'decoratorAutoAccessors'],
    errorRecovery: false,
  });
  return { program: file.program as AnyNode, comments: (file.comments ?? []) as AnyNode[] };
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

/** Removes TS-only wrappers: `x as const`, `x satisfies T`, `x!`, `(x)`. */
function unwrap(node: AnyNode | undefined | null): AnyNode | undefined {
  let n = node ?? undefined;
  while (
    n &&
    (n.type === 'TSAsExpression' ||
      n.type === 'TSSatisfiesExpression' ||
      n.type === 'TSNonNullExpression' ||
      n.type === 'TSTypeAssertion' ||
      n.type === 'ParenthesizedExpression')
  ) {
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

/** Visits every node. `visit` returns false to skip the node's children. */
function visitAll(node: AnyNode, visit: (n: AnyNode) => boolean | void): void {
  if (visit(node) === false) return;
  for (const key of Object.keys(node)) {
    if (SKIP_KEYS.has(key)) continue;
    const value = node[key];
    if (Array.isArray(value)) {
      for (const child of value) {
        if (child && typeof child.type === 'string') visitAll(child, visit);
      }
    } else if (value && typeof value.type === 'string') {
      visitAll(value, visit);
    }
  }
}

/** `customElements.define`, `window.customElements.define`, `globalThis.customElements.define`. */
function isCustomElementsDefine(node: AnyNode | undefined): boolean {
  if (node?.type !== 'CallExpression') return false;
  const callee = node.callee as AnyNode;
  if (callee.type !== 'MemberExpression' || callee.computed) return false;
  if (callee.property.type !== 'Identifier' || callee.property.name !== 'define') return false;
  const obj = callee.object as AnyNode;
  if (obj.type === 'Identifier') return obj.name === 'customElements';
  return (
    obj.type === 'MemberExpression' &&
    !obj.computed &&
    obj.property.type === 'Identifier' &&
    obj.property.name === 'customElements' &&
    obj.object.type === 'Identifier' &&
    (obj.object.name === 'window' || obj.object.name === 'globalThis')
  );
}

function isFunctionOrClass(node: AnyNode): boolean {
  return (
    node.type === 'FunctionDeclaration' ||
    node.type === 'FunctionExpression' ||
    node.type === 'ArrowFunctionExpression' ||
    node.type === 'ObjectMethod' ||
    node.type === 'ClassMethod' ||
    node.type === 'ClassPrivateMethod' ||
    node.type === 'ClassDeclaration' ||
    node.type === 'ClassExpression'
  );
}

/** A `static tagName = '...'` member (also `static readonly` / `override`). */
function isStaticTagName(node: AnyNode): boolean {
  return (
    (node.type === 'ClassProperty' || node.type === 'ClassAccessorProperty') &&
    node.static === true &&
    !node.computed &&
    node.key.type === 'Identifier' &&
    node.key.name === 'tagName'
  );
}

/** Documented event names: `@fires name - reason` or `@event name - reason`. */
function documentedEvents(comments: AnyNode[]): Set<string> {
  const names = new Set<string>();
  for (const comment of comments) {
    if (comment.type !== 'CommentBlock' || !String(comment.value).startsWith('*')) continue;
    for (const line of String(comment.value).split('\n')) {
      const text = line.replace(/^\s*\*?\s?/, '').trim();
      const m = /^@(?:fires|event)\s+(?:\{[^}]*\}\s+)?(\S+)\s+-\s+(\S.*)$/.exec(text);
      if (m?.[1]) names.add(m[1]);
    }
  }
  return names;
}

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

function checkMainFile(root: string, violations: Violation[]): void {
  const componentsDir = join(root, 'src', 'components');
  if (!existsSync(componentsDir)) return;
  for (const entry of readdirSync(componentsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const name = entry.name;
    const file = join(componentsDir, name, `${name}.ts`);
    if (!existsSync(file)) continue; // layout/missing-main covers it
    const relFile = relative(root, file);
    const className = `Glass${toPascal(name)}`;

    let program: AnyNode;
    try {
      program = parseSource(readFileSync(file, 'utf8')).program;
    } catch {
      continue; // reported by the per-file scan
    }

    const exported = new Set<string>();
    const classes = new Map<string, AnyNode>();
    for (const stmt of program.body as AnyNode[]) {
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
        file: relFile,
        message: `Must export class ${className} with a string literal \`static tagName\`.`,
      });
      continue;
    }
    if (tag !== `glass-${name}`) {
      violations.push({
        rule: 'tag/mismatch',
        file: relFile,
        line: tagField.loc?.start.line,
        message: `tagName "${tag}" must be "glass-${name}".`,
      });
    }
  }
}

function checkSourceFile(root: string, file: string, violations: Violation[]): void {
  const relFile = relative(root, file);
  const skipEventsAndEffects = isStoryOrTest(file);

  let program: AnyNode;
  let comments: AnyNode[];
  try {
    ({ program, comments } = parseSource(readFileSync(file, 'utf8')));
  } catch (error) {
    violations.push({
      rule: 'parse-error',
      file: relFile,
      message: `Could not parse file: ${error instanceof Error ? error.message : String(error)}`,
    });
    return;
  }

  const add = (rule: string, message: string, node?: AnyNode) =>
    violations.push({
      rule,
      file: relFile,
      ...(node?.loc ? { line: node.loc.start.line } : {}),
      message,
    });

  const documented = documentedEvents(comments);

  visitAll(program, (node) => {
    // side-effects/decorator: `@customElement(...)` on any class.
    if (!skipEventsAndEffects && node.type === 'Decorator') {
      let expr = node.expression as AnyNode;
      if (expr.type === 'CallExpression') expr = expr.callee;
      if (expr.type === 'Identifier' && expr.name === 'customElement') {
        add(
          'side-effects/decorator',
          '@customElement registers on import. Use define() instead.',
          node,
        );
      }
    }

    // tag/prefix: applies to every file in src/.
    if (isCustomElementsDefine(node)) {
      const tag = staticString(node.arguments[0]);
      if (tag !== undefined && !tag.startsWith('glass-')) {
        add('tag/prefix', `Tag "${tag}" must start with "glass-".`, node);
      }
    }
    if (isStaticTagName(node)) {
      const tag = staticString(node.value);
      if (tag !== undefined && !tag.startsWith('glass-')) {
        add('tag/prefix', `Tag "${tag}" must start with "glass-".`, node);
      }
    }

    // Events: not in stories or tests.
    if (
      !skipEventsAndEffects &&
      node.type === 'NewExpression' &&
      node.callee.type === 'Identifier' &&
      (node.callee.name === 'CustomEvent' || node.callee.name === 'Event')
    ) {
      const kind = node.callee.name as 'CustomEvent' | 'Event';
      const name = staticString(node.arguments[0]);
      if (name === undefined) {
        add(
          'event/dynamic-name',
          `new ${kind}() name must be a string literal or a template literal without expressions.`,
          node,
        );
      } else {
        const native = NATIVE_EVENTS.has(name);
        if (native && kind === 'Event') {
          // Re-dispatching a native event is fine.
        } else if (!GLASS_EVENT.test(name)) {
          add(
            'event/prefix',
            native
              ? `CustomEvent may not reuse the native event name "${name}".`
              : `Event "${name}" must be a native event or match glass-<kebab-name>.`,
            node,
          );
        } else if (!documented.has(name)) {
          add(
            'event/undocumented',
            `Event "${name}" needs a JSDoc "@fires ${name} - <reason>" in the same file.`,
            node,
          );
        }
      }
    }
    return true;
  });

  if (skipEventsAndEffects) return;

  // side-effects/top-level: run-at-load code. Functions and classes are skipped
  // (so are their decorators, which are fine except @customElement above).
  for (const stmt of program.body as AnyNode[]) {
    if (stmt.type === 'ExpressionStatement') {
      let expr = stmt.expression as AnyNode;
      while (expr.type === 'AwaitExpression') expr = expr.argument;
      // customElements.define is reported below, with its own message.
      if (expr.type === 'CallExpression' && !isCustomElementsDefine(expr)) {
        add('side-effects/top-level', 'Top-level call runs on import. Move it into a function.', stmt);
      }
    }

    let reported = false;
    visitAll(stmt, (node) => {
      if (isFunctionOrClass(node)) return false;
      if (!reported && isCustomElementsDefine(node)) {
        reported = true;
        add(
          'side-effects/top-level',
          'customElements.define at top level runs on import. Use define() from src/define.ts.',
          node,
        );
      }
      return true;
    });
  }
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

export function checkConventions(packageRoot: string): Violation[] {
  const violations: Violation[] = [];
  checkPackageJson(packageRoot, violations);
  checkLayout(packageRoot, violations);
  checkMainFile(packageRoot, violations);
  const srcDir = join(packageRoot, 'src');
  if (existsSync(srcDir)) {
    for (const file of walkTs(srcDir)) checkSourceFile(packageRoot, file, violations);
  }
  return violations.sort(
    (a, b) =>
      a.file.localeCompare(b.file) || (a.line ?? 0) - (b.line ?? 0) || a.rule.localeCompare(b.rule),
  );
}
