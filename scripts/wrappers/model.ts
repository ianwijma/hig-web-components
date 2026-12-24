// Wrapper model (G25). `buildModel` turns the Custom Elements Manifest into a framework-neutral
// description of every component: properties, attribute-only settings, events, slots, methods and
// form behaviour. It reads the manifest (plus the type names declared in the analysed source, which the
// manifest lacks), has no React or Vue knowledge and does no I/O. No hand-written per-component data (G25).
// Per-framework generators (scripts/wrappers/<name>.ts) consume the model; scripts/wrappers/build.ts
// runs them. Rules are tested in tests/wrappers/model.test.ts.

export interface ModelProblem {
  where: string;
  message: string;
}
export interface TypeRef {
  text: string;
  imports: Array<{ name: string; from: string }>;
}
export interface PropertyModel {
  name: string;
  attribute: string | null;
  type: TypeRef;
  default: string | null;
  description: string;
  readonly: boolean;
  reflects: boolean;
  inheritedFrom: string | null;
}
export interface AttributeModel {
  name: string;
  type: TypeRef;
  default: string | null;
  description: string;
  inheritedFrom: string | null;
}
export interface EventModel {
  name: string;
  kind: 'native' | 'custom';
  type: TypeRef;
  detail: TypeRef | null;
  /** null: the CEM does not say. */
  bubbles: boolean | null;
  description: string;
  inheritedFrom: string | null;
}
export interface SlotModel {
  /** '' is the default slot. */
  name: string;
  description: string;
}
export interface MethodModel {
  name: string;
  parameters: Array<{ name: string; type: TypeRef; optional: boolean }>;
  returns: TypeRef;
  description: string;
  inheritedFrom: string | null;
}
export interface FormModel {
  /** False for a component that only exposes a value and fires `input` or `change` (a radio group). */
  associated: boolean;
  value: { property: string; defaultProperty: string; attribute: string; type: TypeRef; kind: 'checked' | 'value' } | null;
  firesInput: boolean;
  firesChange: boolean;
  firesInvalid: boolean;
}
export interface ComponentModel {
  tag: string;
  className: string;
  /** The package name: wrappers import the element class from the package entry. */
  importPath: string;
  /** The CEM module path. */
  module: string;
  description: string;
  summary: string;
  properties: PropertyModel[];
  attributeOnly: AttributeModel[];
  events: EventModel[];
  slots: SlotModel[];
  methods: MethodModel[];
  form: FormModel | null;
}
export interface WrapperModel {
  packageName: string;
  components: ComponentModel[];
  problems: ModelProblem[];
}

/**
 * The attributes a wrapper prints in server markup when the app gave none: `popover` with the default the element
 * documents (`@attr [popover=auto]`). A popover without the attribute is plain visible content until the element is
 * upgraded (a flash of its text); with it the browser hides it from the first paint. A literal default only.
 */
export function serverAttributes(c: ComponentModel): Record<string, string> {
  const out: Record<string, string> = {};
  for (const a of c.attributeOnly) {
    const literal = /^'([^'\\\n]*)'$|^"([^"\\\n]*)"$|^([\w-]+)$/.exec((a.default ?? '').trim());
    const value = literal?.[1] ?? literal?.[2] ?? literal?.[3];
    if (a.name === 'popover' && value) out[a.name] = value;
  }
  return out;
}

/** What a framework generator returns. `path` is repo-relative, POSIX. */
export interface GeneratedFile {
  path: string;
  contents: string;
}
export interface WrapperGenerator {
  /** E.g. 'react'. A generator may write only under packages/<name>/. */
  name: string;
  generate(model: WrapperModel): GeneratedFile[] | Promise<GeneratedFile[]>;
}

// Loose view of the manifest, enough for the rules.
interface Item {
  kind?: string;
  name?: string;
  type?: { text?: string };
  default?: string;
  attribute?: string;
  fieldName?: string;
  reflects?: boolean;
  readonly?: boolean;
  privacy?: string;
  static?: boolean;
  inheritedFrom?: unknown;
  description?: string;
  glassKind?: string;
  optional?: boolean;
  parameters?: Item[];
  return?: { type?: { text?: string } };
}
interface Decl extends Item {
  tagName?: string;
  customElement?: boolean;
  summary?: string;
  members?: Item[];
  attributes?: Item[];
  events?: Item[];
  slots?: Item[];
}
interface Mod {
  path: string;
  declarations?: Decl[];
  exports?: Array<{ kind?: string; name?: string }>;
}

const LIFECYCLE = new Set([
  'connectedCallback',
  'disconnectedCallback',
  'adoptedCallback',
  'attributeChangedCallback',
  'connectedMoveCallback',
  'formAssociatedCallback',
  'formDisabledCallback',
  'formResetCallback',
  'formStateRestoreCallback',
]);
const KEYWORDS = new Set(
  'string number boolean null undefined void unknown any never object symbol bigint true false readonly keyof typeof unique infer extends'.split(' '),
);

/**
 * Names of the types, interfaces, enums and classes a source file declares, exported or not. The CEM lists
 * no type aliases, so build.ts runs this over the analysed source and passes the names to `buildModel` as
 * `sourceTypes`: a name found there is a core type, any other name is a platform global (DOM, TS lib).
 */
export function declaredTypeNames(source: string): string[] {
  return [...source.matchAll(/^\s*(?:export\s+)?(?:declare\s+)?(?:abstract\s+)?(?:type|interface|enum|class)\s+([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]!);
}

const text = (s: string | undefined): string => (s ?? '').trim();
const inherited = (i: Item): string | null => (i.inheritedFrom ? ((i.inheritedFrom as { name?: string }).name ?? '') : null);
const isPublic = (i: Item): boolean => (i.privacy === undefined || i.privacy === 'public') && !/^[_#]/.test(i.name ?? '');
const capitalise = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** The text between the angle brackets that follow `CustomEvent`, balanced; null when there are none. */
function customEventDetail(type: string): string | null {
  const start = type.indexOf('CustomEvent<');
  if (start < 0) return null;
  let depth = 0;
  for (let i = start + 'CustomEvent'.length; i < type.length; i++) {
    if (type[i] === '<') depth++;
    else if (type[i] === '>' && type[i - 1] !== '=' && --depth === 0) return type.slice(start + 'CustomEvent<'.length, i).trim();
  }
  return null;
}

/** Keeps the first item of each name, but lets a better one (`better`) replace it. */
function dedupe<T extends Item>(items: T[], key: (i: T) => string, better: (i: T) => boolean): T[] {
  const byKey = new Map<string, T>();
  for (const item of items) {
    const old = byKey.get(key(item));
    if (!old) byKey.set(key(item), item);
    else if (!better(old) && better(item)) byKey.set(key(item), item);
  }
  return [...byKey.values()];
}

export function buildModel(
  manifest: unknown,
  options: { packageName: string; entryModule?: string; sourceTypes?: Iterable<string> },
): WrapperModel {
  const { packageName } = options;
  const entryModule = options.entryModule ?? 'src/index.ts';
  const modules = ((manifest as { modules?: Mod[] }).modules ?? []) as Mod[];
  const problems: ModelProblem[] = [];

  const entryExports = new Set<string>();
  const otherNames = new Set<string>(options.sourceTypes ?? []);
  for (const m of modules) {
    const names = [...(m.exports ?? []).map((e) => e.name), ...(m.declarations ?? []).map((d) => d.name)];
    for (const n of names) if (n) (m.path === entryModule ? entryExports : otherNames).add(n);
  }

  /** Reads the identifiers of a type text. Exported ones become imports, other core ones a problem. */
  function typeRef(source: string | undefined, where: string): TypeRef {
    const t = text(source);
    const imports: TypeRef['imports'] = [];
    const bare = t.replace(/'[^']*'|"[^"]*"|`[^`]*`/g, ' ');
    for (const match of bare.matchAll(/[A-Za-z_$][\w$]*/g)) {
      const name = match[0];
      const before = bare[match.index - 1];
      const after = bare.slice(match.index + name.length).match(/^\s*\??\s*:/);
      if (KEYWORDS.has(name) || before === '.' || after) continue; // keyword, member access, or an object key
      if (entryExports.has(name)) {
        if (!imports.some((i) => i.name === name)) imports.push({ name, from: packageName });
      } else if (otherNames.has(name)) {
        // Declared in the core (CEM declarations and exports, or `sourceTypes`) but not exported from the entry.
        const message = `type ${name} is not exported from ${packageName}`;
        if (!problems.some((p) => p.where === where && p.message === message)) problems.push({ where, message });
      } // else a global (DOM or TypeScript lib): no import
    }
    return { text: t, imports };
  }

  const components: ComponentModel[] = [];
  for (const mod of modules) {
    for (const decl of mod.declarations ?? []) {
      if (decl.kind !== 'class' || !(decl.tagName || decl.customElement) || !decl.tagName || !decl.name) continue;
      const tag = decl.tagName;
      const at = (what: string) => `${tag}.${what}`;
      if (!entryExports.has(decl.name)) problems.push({ where: tag, message: `class ${decl.name} is not exported from ${packageName}` });

      const members = decl.members ?? [];
      const fields = members.filter((m) => m.kind === 'field' && !m.static && isPublic(m));
      const properties: PropertyModel[] = dedupe(fields, (m) => m.name!, (m) => !m.inheritedFrom).map((m) => ({
        name: m.name!,
        attribute: m.attribute ?? null,
        type: typeRef(m.type?.text, at(m.name!)),
        default: m.default ?? null,
        description: text(m.description),
        readonly: m.readonly === true,
        reflects: m.reflects === true,
        inheritedFrom: inherited(m),
      }));

      // An attribute without a name cannot become a prop: report it, like a nameless event.
      const namedAttributes = (decl.attributes ?? []).filter((a) => {
        if (typeof a.name === 'string' && a.name) return true;
        problems.push({ where: tag, message: 'an attribute has no name in the manifest' });
        return false;
      });
      const attributes = dedupe(
        namedAttributes,
        (a) => a.name!,
        (a) => !!a.fieldName || members.some((m) => m.attribute === a.name && m.kind === 'field'),
      );
      const attributeOnly: AttributeModel[] = attributes
        .filter((a) => !a.fieldName && !properties.some((p) => p.attribute === a.name))
        .map((a) => ({
          name: a.name!,
          type: typeRef(a.type?.text, at(a.name!)),
          default: a.default ?? null,
          description: text(a.description),
          inheritedFrom: inherited(a),
        }));

      // An event without a literal name (a dynamic `dispatchEvent(new Event(name))`) cannot become a prop: report it.
      const namedEvents = (decl.events ?? []).filter((e) => {
        if (typeof e.name === 'string' && e.name) return true;
        problems.push({ where: tag, message: 'an event has no name in the manifest (dynamic event names are not allowed, D: P6)' });
        return false;
      });
      const events: EventModel[] = dedupe(namedEvents, (e) => e.name!, (e) => !e.inheritedFrom).map((e) => {
        const kind = e.glassKind === 'custom' || e.glassKind === 'native' ? e.glassKind : e.name!.startsWith('glass-') ? 'custom' : 'native';
        const raw = text(e.type?.text) || (kind === 'custom' ? 'CustomEvent' : 'Event');
        const detail = kind === 'custom' ? customEventDetail(raw) : null;
        return {
          name: e.name!,
          kind,
          type: typeRef(raw, at(`event ${e.name}`)),
          detail: detail === null ? null : typeRef(detail, at(`event ${e.name}`)),
          bubbles: null,
          description: text(e.description),
          inheritedFrom: inherited(e),
        };
      });

      const slots: SlotModel[] = (decl.slots ?? []).map((s) => ({ name: s.name ?? '', description: text(s.description) }));

      const methodItems = members.filter((m) => m.kind === 'method' && !m.static && isPublic(m) && !LIFECYCLE.has(m.name!));
      const methods: MethodModel[] = dedupe(methodItems, (m) => m.name!, (m) => !m.inheritedFrom).map((m) => ({
        name: m.name!,
        parameters: (m.parameters ?? []).filter((p) => {
          if (typeof p.name === 'string' && p.name) return true;
          problems.push({ where: tag, message: `a parameter of ${m.name}() has no name in the manifest` });
          return false;
        }).map((p) => ({
          name: p.name!.replace(/\?$/, ''),
          type: typeRef(p.type?.text, at(`${m.name}()`)),
          optional: p.optional === true || p.name!.endsWith('?'),
        })),
        returns: typeRef(m.return?.type?.text ?? 'void', at(`${m.name}()`)),
        description: text(m.description),
        inheritedFrom: inherited(m),
      }));

      components.push({
        tag,
        className: decl.name,
        importPath: packageName,
        module: mod.path,
        description: text(decl.description),
        summary: text(decl.summary),
        properties,
        attributeOnly,
        events,
        slots,
        methods,
        form: formModel(decl, tag, properties, events, problems),
      });
    }
  }
  components.sort((a, b) => (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0));
  return { packageName, components, problems };
}

/** A component that is not form-associated but holds a `value` (a property with no attribute) and fires `input` or `change`
 *  (a radio group: the radios submit, the group exposes the value) is modelled on that `value`, like a form control. */
function groupModel(properties: PropertyModel[], events: EventModel[]): FormModel | null {
  const value = properties.find((p) => p.name === 'value' && !p.readonly && !p.attribute && p.type.text === 'string');
  const fires = (name: string) => events.some((e) => e.name === name);
  if (!value || !(fires('input') || fires('change'))) return null;
  return {
    associated: false,
    value: { property: 'value', defaultProperty: '', attribute: '', type: value.type, kind: 'value' },
    firesInput: fires('input'),
    firesChange: fires('change'),
    firesInvalid: false,
  };
}

/** A form-associated component has a static `formAssociated = true`. Its value control is a pair of
 *  fields: `X` (no attribute, writable) and `defaultX` (the attribute, e.g. checked/defaultChecked). */
function formModel(decl: Decl, tag: string, properties: PropertyModel[], events: EventModel[], problems: ModelProblem[]): FormModel | null {
  const flag = (decl.members ?? []).find((m) => m.static && m.name === 'formAssociated');
  if (!flag || (flag.default ?? '').replace(/["']/g, '') !== 'true') return groupModel(properties, events);
  const pairs: NonNullable<FormModel['value']>[] = [];
  for (const p of properties) {
    if (p.readonly) continue;
    const def = properties.find((d) => d.name === `default${capitalise(p.name)}`);
    // A value control built on a button inherits the button's own `value` (it has the attribute `value`, what a submit button sends).
    // When `defaultValue` has that same attribute, the pair is still the live value and its default (S19 pop-up button).
    if (p.attribute && p.attribute !== def?.attribute) continue;
    if (def?.attribute) pairs.push({ property: p.name, defaultProperty: def.name, attribute: def.attribute, type: p.type, kind: 'value' });
  }
  let value: FormModel['value'] = null;
  const booleans = pairs.filter((p) => p.type.text === 'boolean');
  if (booleans.length > 0) value = { ...booleans[0]!, kind: 'checked' };
  else if (pairs.length === 1) value = pairs[0]!;
  else if (pairs.length > 1) problems.push({ where: tag, message: `several value controls (${pairs.map((p) => p.property).join(', ')}): none chosen` });
  const fires = (name: string) => events.some((e) => e.name === name);
  return { associated: true, value, firesInput: fires('input'), firesChange: fires('change'), firesInvalid: fires('invalid') };
}
