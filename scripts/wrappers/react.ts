// React wrapper generator (G25). Turns the wrapper model (model.ts) into packages/react/src/components.ts:
// one `createWrapper` call per element (runtime in packages/react/src/runtime.ts) plus its props interface.
// Pure: no I/O, and no hand-written per-component data. The rules (what is a property, an attribute or an
// event, how a clash with a property name is solved) are documented in runtime.ts and tested in
// tests/wrappers/react-generator.test.ts.
import { serverAttributes, type ComponentModel, type GeneratedFile, type TypeRef, type WrapperGenerator, type WrapperModel } from './model';

const OUT = 'packages/react/src/components.ts';
const RESERVED = new Set(['ref', 'key', 'children']);

const quote = (s: string): string => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const capitalise = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
/** `color-scheme` -> `colorScheme`. */
const camelCase = (name: string): string => name.split('-').map((part, i) => (i === 0 ? part : capitalise(part))).join('');
/** `glass-detent-change` -> `onGlassDetentChange`. */
const eventProp = (name: string): string => `on${name.split('-').map(capitalise).join('')}`;

/** A JSDoc block (indented by `indent`). `*\/` inside the text would end the comment early, so it is broken up. */
function doc(text: string, indent = ''): string {
  const lines = text.replace(/\*\//g, '*\\/').split('\n');
  return `${indent}/**\n${lines.map((l) => `${indent} *${l.trim() ? ` ${l.trimEnd()}` : ''}`).join('\n')}\n${indent} */\n`;
}

/** The source text of a default value when it is a plain literal (a string, a number, true, false or null); else null (skip it). */
function literal(text: string | null): string | null {
  const t = (text ?? '').trim();
  const string = /^'([^'\\\n]*)'$|^"([^"\\\n]*)"$/.exec(t); // an escape is not a plain literal: skipped
  if (string) return quote(string[1] ?? string[2] ?? '');
  return /^-?\d+(?:\.\d+)?$/.test(t) || t === 'true' || t === 'false' || t === 'null' ? t : null;
}

interface Prop {
  name: string;
  /** The type text. */
  type: string;
  description: string;
}

interface Imports {
  /** package -> type names */
  types: Map<string, Set<string>>;
  /** package -> `Class as ClassAlias` */
  values: Map<string, Set<string>>;
}

function addTypeImports(imports: Imports, ref: TypeRef): void {
  for (const i of ref.imports) {
    if (!imports.types.has(i.from)) imports.types.set(i.from, new Set());
    imports.types.get(i.from)!.add(i.name);
  }
}

function generateComponent(c: ComponentModel, imports: Imports, declared: Set<string>): string {
  const element = `${c.className}Element`;
  const klass = `${c.className}Class`;
  const propsName = `${c.className}Props`;
  const where = c.tag;

  if (!imports.types.has(c.importPath)) imports.types.set(c.importPath, new Set());
  imports.types.get(c.importPath)!.add(`${c.className} as ${element}`);
  if (!imports.values.has(c.importPath)) imports.values.set(c.importPath, new Set());
  imports.values.get(c.importPath)!.add(`${c.className} as ${klass}`);

  // Every property name, readonly ones included: an attribute with such a name is a clash (see `hostKey`).
  const propertyNames = new Set(c.properties.map((p) => p.name));
  const hostKey = (attribute: string, owner: string | null): string =>
    propertyNames.has(attribute) && attribute !== owner ? attribute.toUpperCase() : attribute;

  const props: Prop[] = [];
  const seen = new Map<string, string>();
  const claim = (name: string, what: string): void => {
    if (RESERVED.has(name)) throw new Error(`wrappers/react: ${where}: ${what} would be the prop \`${name}\`, which is reserved`);
    const other = seen.get(name);
    if (other) throw new Error(`wrappers/react: ${where}: ${what} and ${other} are both the prop \`${name}\``);
    seen.set(name, what);
  };

  const propertyMap: string[] = [];
  const own: string[] = [];
  for (const p of c.properties) {
    if (p.readonly) continue;
    claim(p.name, `property ${p.name}`);
    own.push(p.name);
    propertyMap.push(`    ${p.name}: ${p.attribute ? quote(hostKey(p.attribute, p.name)) : 'null'},`);
    props.push({ name: p.name, type: `${element}[${quote(p.name)}]`, description: p.description || `The \`${p.name}\` property.` });
  }

  const attributeMap: string[] = [];
  const offList: string[] = [];
  for (const a of c.attributeOnly) {
    const name = camelCase(a.name);
    claim(name, `attribute ${a.name}`);
    own.push(name);
    // A boolean setting that is on by default: no attribute means "inherit" (on), so `false` must write `off`.
    if (a.type.text === 'boolean' && literal(a.default) === 'true') offList.push(quote(name));
    attributeMap.push(`    ${name}: ${quote(hostKey(a.name, null))},`);
    addTypeImports(imports, a.type);
    props.push({ name, type: a.type.text || 'string', description: a.description || `The \`${a.name}\` attribute.` });
  }

  const eventMap: string[] = [];
  for (const e of c.events) {
    if (e.kind !== 'custom') continue; // native events (click, input, change...) are React's own props
    const name = eventProp(e.name);
    claim(name, `event ${e.name}`);
    own.push(name);
    eventMap.push(`    ${name}: ${quote(e.name)},`);
    if (e.detail) addTypeImports(imports, e.detail);
    // An event class of its own (`@fires {GlassRefreshEvent} name`) types the handler with that class: its extra members need no cast.
    const ownClass = !e.detail && e.type.text !== 'CustomEvent' && e.type.text !== 'Event' && !e.type.text.startsWith('CustomEvent<');
    if (ownClass) addTypeImports(imports, e.type);
    props.push({
      name,
      type: `(event: ${ownClass ? e.type.text : `CustomEvent${e.detail ? `<${e.detail.text}>` : ''}`}) => void`,
      description: e.description || `Fires on the \`${e.name}\` event.`,
    });
  }

  for (const i of [...imports.types.values()].flatMap((s) => [...s])) {
    if (declared.has(i)) throw new Error(`wrappers/react: ${where}: the imported type ${i} has the name of a generated declaration`);
  }

  // The event after which a controlled value is enforced. `input` is fired by the browser itself, so its enforcement
  // is deferred (see runtime.ts); `change` is not.
  // Only a form control has a controlled value. A group that merely exposes a `value` (a radio group) gains the typed events only:
  // its `value` stays a plain prop, as before.
  const control = c.form?.associated ? c.form.value : null;
  const valueEvent = control ? (control.kind === 'checked' ? 'change' : c.form!.firesInput ? 'input' : 'change') : null;
  const value = control ? `{ property: ${quote(control.property)}, event: ${quote(valueEvent!)}, deferred: ${valueEvent === 'input'} }` : 'null';
  const block = (entries: string[]): string => (entries.length ? `{\n${entries.join('\n')}\n  }` : '{}');

  const ownUnion = own.length ? `, ${own.map(quote).join(' | ')}` : '';
  const slots = c.slots.filter((s) => s.name);
  const description = c.description || c.summary || `The \`${c.tag}\` element.`;
  const slotDoc = slots.length ? `\n\nNamed slots: give a child \`slot="<name>"\`: ${slots.map((s) => `\`${s.name}\``).join(', ')}.` : '';

  let out = '';
  out += `export interface ${propsName} extends WrapperProps<${element}${ownUnion}> {\n`;
  for (const p of props) out += `${doc(p.description, '  ')}  ${p.name}?: ${p.type};\n`;
  out += '}\n\n';
  out += doc(description + slotDoc);
  out += `export const ${c.className} = /* @__PURE__ */ createWrapper<${element}, ${propsName}>({\n`;
  out += `  tag: ${quote(c.tag)},\n  element: ${klass},\n  displayName: ${quote(c.className)},\n`;
  out += `  properties: ${block(propertyMap)},\n  attributes: ${block(attributeMap)},\n  offWhenFalse: [${offList.join(', ')}],\n  serverAttributes: ${block(Object.entries(serverAttributes(c)).map(([name, value]) => `    ${quote(name)}: ${quote(value)},`))},\n  events: ${block(eventMap)},\n`;
  out += `  value: ${value},\n});\n`;
  return out;
}

/** The file text for a model. Throws when the model has problems or two props get the same name. */
function generate(model: WrapperModel): GeneratedFile[] {
  if (model.problems.length > 0) {
    throw new Error(`wrappers/react: the model has problems: ${model.problems.map((p) => `${p.where}: ${p.message}`).join('; ')}`);
  }
  const declared = new Set(['createWrapper', 'WrapperProps']);
  for (const c of model.components) for (const suffix of ['', 'Element', 'Class', 'Props']) declared.add(`${c.className}${suffix}`);

  const imports: Imports = { types: new Map(), values: new Map() };
  const bodies = model.components.map((c) => generateComponent(c, imports, declared));

  // `'use client'` first: the wrappers use hooks, so a Next.js App Router server component must import them as client code.
  let out = "'use client';\n// Generated by scripts/wrappers/react.ts from the Custom Elements Manifest. Do not edit; run `bun run wrappers`.\n";
  const sorted = (s: Set<string>) => [...s].sort();
  for (const [from, names] of [...imports.types].sort((a, b) => (a[0] < b[0] ? -1 : 1))) out += `import type { ${sorted(names).join(', ')} } from ${quote(from)};\n`;
  for (const [from, names] of [...imports.values].sort((a, b) => (a[0] < b[0] ? -1 : 1))) out += `import { ${sorted(names).join(', ')} } from ${quote(from)};\n`;
  if (model.components.length === 0) return [{ path: OUT, contents: `${out}export {};\n` }];
  out += "import { createWrapper, type WrapperProps } from './runtime.js';\n\n"; // `.js`: the built package must load in Node ESM and under nodenext
  out += `export type { ${model.components.map((c) => `${c.className}Element`).join(', ')} };\n\n`;
  out += bodies.join('\n');
  return [{ path: OUT, contents: out }];
}

export const generator: WrapperGenerator = { name: 'react', generate };
