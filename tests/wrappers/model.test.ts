import { beforeAll, describe, expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { checkPaths, sourceTypeNames, staleFiles } from '../../scripts/wrappers/build';
import { buildModel, type ComponentModel, declaredTypeNames, type WrapperGenerator } from '../../scripts/wrappers/model';

const root = resolve(import.meta.dir, '../..');
const PKG = '@x/core';

type Any = Record<string, unknown>;
/** A manifest with the entry module exporting `exported` and one component module holding `decls`. */
function manifest(decls: Any[], exported: string[] = [], other: string[] = []) {
  return {
    modules: [
      { path: 'src/index.ts', exports: exported.map((name) => ({ kind: 'js', name })) },
      { path: 'src/other.ts', exports: other.map((name) => ({ kind: 'js', name })) },
      { path: 'src/c.ts', declarations: decls },
    ],
  };
}
const el = (extra: Any = {}): Any => ({ kind: 'class', name: 'XEl', tagName: 'x-el', customElement: true, ...extra });
const field = (name: string, extra: Any = {}): Any => ({ kind: 'field', name, type: { text: 'string' }, ...extra });
const one = (decl: Any, exported: string[] = ['XEl'], other: string[] = []): ComponentModel =>
  buildModel(manifest([decl], exported, other), { packageName: PKG }).components[0]!;
const formEl = (members: Any[], events: Any[] = []) =>
  el({ members: [{ kind: 'field', name: 'formAssociated', static: true, default: 'true' }, ...members], events });

describe('components', () => {
  test('are found, sorted by tag, and import from the package', () => {
    const m = buildModel(manifest([el({ name: 'B', tagName: 'x-b' }), el({ name: 'A', tagName: 'x-a' }), { kind: 'class', name: 'Plain' }], ['A', 'B']), { packageName: PKG });
    expect(m.components.map((c) => c.tag)).toEqual(['x-a', 'x-b']);
    expect(m.components[0]).toMatchObject({ className: 'A', importPath: PKG, module: 'src/c.ts' });
  });
  test('a class missing from the entry is a problem', () => {
    const m = buildModel(manifest([el()], []), { packageName: PKG });
    expect(m.problems.map((p) => p.message)).toContain(`class XEl is not exported from ${PKG}`);
  });
  test('description and summary are trimmed, empty when absent', () => {
    const c = one(el({ description: '  Hi \n', summary: ' S ' }));
    expect([c.description, c.summary]).toEqual(['Hi', 'S']);
    expect(one(el()).description).toBe('');
  });
});

describe('properties and attributes', () => {
  test('carry attribute, default, readonly and reflects', () => {
    const c = one(el({ members: [field('a', { attribute: 'a-x', default: "'v'", readonly: true, reflects: true }), field('b')] }));
    expect(c.properties[0]).toMatchObject({ name: 'a', attribute: 'a-x', default: "'v'", readonly: true, reflects: true });
    expect(c.properties[1]).toMatchObject({ name: 'b', attribute: null, default: null, readonly: false, reflects: false });
  });
  test('private, protected, static, # and _ fields are not properties', () => {
    const c = one(el({ members: [field('ok'), field('p', { privacy: 'private' }), field('q', { privacy: 'protected' }), field('s', { static: true }), field('_u'), field('#h')] }));
    expect(c.properties.map((p) => p.name)).toEqual(['ok']);
  });
  test('an attribute without a property is attribute-only; one with a property is not', () => {
    const c = one(
      el({
        members: [field('level', { attribute: 'level' })],
        attributes: [{ name: 'level', fieldName: 'level' }, { name: 'motion' }, { name: 'alias', type: { text: 'string' } }, { name: 'viaMember' }],
      }),
    );
    expect(c.attributeOnly.map((a) => a.name)).toEqual(['motion', 'alias', 'viaMember']);
  });
  test('a duplicate attribute keeps the one with a fieldName', () => {
    const c = one(el({ members: [field('renderer', { attribute: 'renderer' })], attributes: [{ name: 'renderer', inheritedFrom: { name: 'G' } }, { name: 'renderer', fieldName: 'renderer' }] }));
    expect(c.attributeOnly).toEqual([]);
    const d = one(el({ attributes: [{ name: 'motion' }, { name: 'motion', description: 'again' }] }));
    expect(d.attributeOnly).toHaveLength(1);
  });
});

describe('methods', () => {
  test('lifecycle callbacks and non-public methods are excluded, public ones keep their parameters', () => {
    const c = one(
      el({
        members: [
          { kind: 'method', name: 'connectedCallback' },
          { kind: 'method', name: 'formResetCallback' },
          { kind: 'method', name: '_x' },
          { kind: 'method', name: 'hidden', privacy: 'private' },
          { kind: 'method', name: 'make', static: true },
          { kind: 'method', name: 'focusIt', parameters: [{ name: 'opts', type: { text: 'FocusOptions' }, optional: true }, { name: 'n?', type: { text: 'number' } }], return: { type: { text: 'boolean' } } },
          { kind: 'method', name: 'plain' },
        ],
      }),
    );
    expect(c.methods.map((m) => m.name)).toEqual(['focusIt', 'plain']);
    expect(c.methods[0]!.parameters.map((p) => [p.name, p.optional])).toEqual([['opts', true], ['n', true]]);
    expect(c.methods[0]!.returns.text).toBe('boolean');
    expect(c.methods[1]!.returns.text).toBe('void');
  });
});

describe('events and slots', () => {
  test('native and custom events, with the detail of a CustomEvent<X>', () => {
    const c = one(
      el({
        events: [
          { name: 'change', glassKind: 'native', type: { text: 'Event' } },
          { name: 'glass-go', glassKind: 'custom', type: { text: 'CustomEvent<{ a: Map<string, number> }>' } },
          { name: 'glass-bare', glassKind: 'custom' },
          { name: 'glass-go', glassKind: 'custom' },
          { name: 'glass-guess' },
        ],
      }),
    );
    expect(c.events.map((e) => [e.name, e.kind])).toEqual([['change', 'native'], ['glass-go', 'custom'], ['glass-bare', 'custom'], ['glass-guess', 'custom']]);
    expect(c.events[0]).toMatchObject({ detail: null, bubbles: null });
    expect(c.events[0]!.type.text).toBe('Event');
    expect(c.events[1]!.detail!.text).toBe('{ a: Map<string, number> }');
    expect(c.events[2]).toMatchObject({ detail: null });
    expect(c.events[2]!.type.text).toBe('CustomEvent');
  });
  test('an event without a name is a problem that names the component, not a crash', () => {
    const m = buildModel(manifest([el({ events: [{ description: 'dynamic' }, { name: 'change' }] })], ['XEl']), { packageName: PKG });
    expect(m.components[0]!.events.map((e) => e.name)).toEqual(['change']);
    expect(m.problems).toEqual([{ where: 'x-el', message: 'an event has no name in the manifest (dynamic event names are not allowed, D: P6)' }]);
  });
  test('an attribute without a name is a problem that names the component, not a crash', () => {
    const m = buildModel(manifest([el({ attributes: [{ description: 'dynamic' }, { name: 'mode', type: { text: 'string' } }] })], ['XEl']), { packageName: PKG });
    expect(m.components[0]!.attributeOnly.map((a) => a.name)).toEqual(['mode']);
    expect(m.problems).toEqual([{ where: 'x-el', message: 'an attribute has no name in the manifest' }]);
  });
  test('a method parameter without a name is a problem that names the component, not a crash', () => {
    const method = { kind: 'method', name: 'go', parameters: [{ type: { text: 'string' } }, { name: 'to', type: { text: 'string' } }] };
    const m = buildModel(manifest([el({ members: [method] })], ['XEl']), { packageName: PKG });
    expect(m.components[0]!.methods[0]!.parameters.map((p) => p.name)).toEqual(['to']);
    expect(m.problems).toEqual([{ where: 'x-el', message: 'a parameter of go() has no name in the manifest' }]);
  });
  test('slots keep the default slot as an empty name', () => {
    const c = one(el({ slots: [{ name: '' }, { description: 'x' }, { name: 'icon', description: ' I ' }] }));
    expect(c.slots).toEqual([{ name: '', description: '' }, { name: '', description: 'x' }, { name: 'icon', description: 'I' }]);
  });
});

describe('type references', () => {
  test('imports come from entry exports; keywords, object keys and string literals are skipped', () => {
    const c = one(el({ members: [field('v', { type: { text: "Foo | 'Bar' | { size?: Baz; kind: string } | null | Array<Qux>" } })] }), ['XEl', 'Foo', 'Baz', 'Bar', 'size', 'kind']);
    expect(c.properties[0]!.type.imports).toEqual([{ name: 'Foo', from: PKG }, { name: 'Baz', from: PKG }]);
  });
  test('globals get no import and no problem', () => {
    const m = buildModel(manifest([el({ members: [field('v', { type: { text: 'HTMLElement | null' } })] })], ['XEl']), { packageName: PKG });
    expect(m.components[0]!.properties[0]!.type.imports).toEqual([]);
    expect(m.problems).toEqual([]);
  });
  test('a type declared elsewhere but not exported from the entry is a problem, without an import', () => {
    const m = buildModel(manifest([el({ members: [field('v', { type: { text: 'Hidden' } })] })], ['XEl'], ['Hidden']), { packageName: PKG });
    expect(m.components[0]!.properties[0]!.type.imports).toEqual([]);
    expect(m.problems).toEqual([{ where: 'x-el.v', message: `type Hidden is not exported from ${PKG}` }]);
  });
  test('a type alias known only from the source (sourceTypes) is a problem too', () => {
    const decl = el({ members: [field('v', { type: { text: 'Alias | Element' } })] });
    const without = buildModel(manifest([decl], ['XEl']), { packageName: PKG });
    expect(without.problems).toEqual([]);
    const m = buildModel(manifest([decl], ['XEl']), { packageName: PKG, sourceTypes: declaredTypeNames('export type Alias = 1;') });
    expect(m.problems).toEqual([{ where: 'x-el.v', message: `type Alias is not exported from ${PKG}` }]);
  });
  test('declaredTypeNames finds types, interfaces, enums and classes, exported or not', () => {
    const src = 'export type A = 1;\ninterface B {}\nexport declare enum C {}\nexport abstract class D {}\nconst e = 1;\n// type F';
    expect(declaredTypeNames(src)).toEqual(['A', 'B', 'C', 'D']);
  });
});

describe('form', () => {
  const checked = [field('checked', { type: { text: 'boolean' } }), field('defaultChecked', { type: { text: 'boolean' }, attribute: 'checked' })];
  const value = [field('value'), field('defaultValue', { attribute: 'value' })];
  test('is null when not form-associated', () => {
    expect(one(el({ members: [...checked] })).form).toBeNull();
    expect(one(el({ members: [{ kind: 'field', name: 'formAssociated', static: true, default: 'false' }] })).form).toBeNull();
  });
  test('a component that is not form-associated but has a plain value and fires input or change is modelled on it (radio group)', () => {
    const f = one(el({ members: [field('value')], events: [{ name: 'input' }, { name: 'change' }] })).form!;
    expect(f).toMatchObject({ associated: false, firesInput: true, firesChange: true, value: { property: 'value', kind: 'value' } });
    expect(one(el({ members: [field('value')] })).form).toBeNull();
    expect(one(el({ members: [field('value', { attribute: 'value' })], events: [{ name: 'input' }] })).form).toBeNull();
  });
  test('a boolean pair is preferred and is kind checked', () => {
    const f = one(formEl([...value, ...checked])).form!;
    expect(f.value).toMatchObject({ property: 'checked', defaultProperty: 'defaultChecked', attribute: 'checked', kind: 'checked' });
  });
  test('a lone non-boolean pair is kind value', () => {
    expect(one(formEl(value)).form!.value).toMatchObject({ property: 'value', defaultProperty: 'defaultValue', attribute: 'value', kind: 'value' });
  });
  test('a value attribute without a default pair is not a value control', () => {
    expect(one(formEl([field('value', { attribute: 'value' })])).form).toMatchObject({ associated: true, value: null });
  });
  test('several non-boolean pairs are a problem and choose none', () => {
    const m = buildModel(manifest([formEl([...value, field('other'), field('defaultOther', { attribute: 'other' })])], ['XEl']), { packageName: PKG });
    expect(m.components[0]!.form!.value).toBeNull();
    expect(m.problems.length).toBe(1);
  });
  test('firesX come from the events', () => {
    const f = one(formEl([], [{ name: 'input' }, { name: 'change' }])).form!;
    expect([f.firesInput, f.firesChange, f.firesInvalid]).toEqual([true, true, false]);
  });
});

describe('build paths', () => {
  const g: WrapperGenerator = { name: 'react', generate: () => [] };
  const file = (path: string) => [{ path, contents: '' }];
  test('a generator may write only under its own package', () => {
    expect(() => checkPaths(g, file('packages/react/src/components.ts'))).not.toThrow();
    expect(() => checkPaths(g, file('packages/vue/x.ts'))).toThrow();
    expect(() => checkPaths(g, file('packages/react/../vue/x.ts'))).toThrow();
    expect(() => checkPaths(g, file('../x'))).toThrow();
    expect(() => checkPaths(g, file('/etc/x'))).toThrow();
  });
  test('--check finds missing and changed files', () => {
    const dir = mkdtempSync(join(tmpdir(), 'wrappers-'));
    writeFileSync(join(dir, 'same.ts'), 'a');
    writeFileSync(join(dir, 'old.ts'), 'a');
    const files = [{ path: 'same.ts', contents: 'a' }, { path: 'old.ts', contents: 'b' }, { path: 'gone.ts', contents: 'a' }];
    expect(staleFiles(files, dir)).toEqual(['old.ts', 'gone.ts']);
  });
});

describe('the real components', () => {
  let components: Map<string, ComponentModel>;
  let problems: Array<{ where: string; message: string }>;
  beforeAll(() => {
    const core = join(root, 'packages/core');
    const run = Bun.spawnSync([join(root, 'node_modules/.bin/cem'), 'analyze'], { cwd: core });
    expect(run.exitCode).toBe(0);
    const name = (JSON.parse(readFileSync(join(core, 'package.json'), 'utf8')) as { name: string }).name;
    const model = buildModel(JSON.parse(readFileSync(join(core, 'custom-elements.json'), 'utf8')), {
      packageName: name,
      sourceTypes: sourceTypeNames(join(core, 'src')),
    });
    components = new Map(model.components.map((c) => [c.tag, c]));
    problems = model.problems;
  }, 60_000);

  test('glass-switch: checked is the value control and fires input and change', () => {
    const f = components.get('glass-switch')!.form!;
    expect(f.value!.property).toBe('checked');
    expect(f.firesInput && f.firesChange).toBe(true);
  });
  test('motion is an attribute only', () => {
    const s = components.get('glass-switch')!;
    expect(s.attributeOnly.map((a) => a.name)).toContain('motion');
    expect(s.properties.map((p) => p.name)).not.toContain('motion');
  });
  test('glass-button has an icon slot and no value control', () => {
    const b = components.get('glass-button')!;
    expect(b.slots.map((s) => s.name)).toEqual(['', 'icon']);
    expect(b.form!.value).toBeNull();
    expect(b.properties.find((p) => p.name === 'variant')!.type.imports).toContainEqual({ name: 'GlassButtonVariant', from: '@hig-design/core' });
  });
  test('glass-surface glassLevel imports GlassLevel from the package', () => {
    const level = components.get('glass-surface')!.properties.find((p) => p.name === 'glassLevel')!;
    expect(level.type.imports).toEqual([{ name: 'GlassLevel', from: '@hig-design/core' }]);
  });
  test('the real source has no model problems (every type used in the API is exported)', () => {
    expect(problems).toEqual([]);
  });
});
