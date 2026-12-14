// Manifest check (G22). `bun run manifest:check` runs the CEM analyzer on packages/core,
// then checks the generated custom-elements.json:
//   1. It validates against the custom-elements-manifest JSON schema.
//   2. Every public API is documented (no empty description).
//   3. Every class names its base class, every event is marked native or custom, and every
//      custom event has its reason and its entry in custom-events.json (D: G1-c).
// Rules are in docs/conventions.md, section 11. Tests: tests/manifest/.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Ajv } from 'ajv';
import schema from 'custom-elements-manifest/schema.json' with { type: 'json' };
import { eventKind } from './cem/glass-events-plugin.mjs';

export interface ManifestViolation {
  rule: string;
  where: string;
  message: string;
}

export interface CustomEventEntry {
  name: string;
  /** A component's tag. Exactly one of `tag` or `class` (+ `file`) is set. */
  tag?: string;
  /** A helper class without a tagName that dispatches the event. */
  class?: string;
  file?: string;
}

/** The parts of a manifest the rules read. The schema check covers the rest. */
interface Doc {
  name: string;
  description?: string;
  summary?: string;
}
interface ManifestClass extends Doc {
  kind: string;
  customElement?: boolean;
  tagName?: string;
  superclass?: { name: string };
  attributes?: Doc[];
  members?: Array<Doc & { kind: string; privacy?: string; static?: boolean; default?: string; inheritedFrom?: unknown }>;
  events?: Array<Omit<Doc, 'name'> & { name?: string; glassKind?: string; inheritedFrom?: unknown }>;
  slots?: Doc[];
  cssParts?: Doc[];
  cssProperties?: Doc[];
  cssStates?: Doc[];
}
interface Manifest {
  modules?: Array<{ path: string; declarations?: ManifestClass[]; exports?: Array<{ kind: string } | null> }>;
}

const hasText = (item: Pick<Doc, 'description' | 'summary'>) => Boolean(item.description?.trim() || item.summary?.trim());

export function checkManifest(
  manifest: unknown,
  options: { customEvents: CustomEventEntry[] },
): ManifestViolation[] {
  const violations: ManifestViolation[] = [];
  const add = (rule: string, where: string, message: string) => violations.push({ rule, where, message });

  // First, on the raw manifest: a definition made on import often has no name (a dynamic
  // `customElements.define(X.tagName, X)`), so it would also fail the schema below.
  const modules = Array.isArray((manifest as Manifest | null)?.modules) ? (manifest as Manifest).modules! : [];
  for (const mod of modules) {
    for (const exp of Array.isArray(mod.exports) ? mod.exports : []) {
      if (exp?.kind === 'custom-element-definition') {
        add('manifest/registers-on-import', mod.path, 'module registers an element when imported (D: G1-b)');
      }
    }
    // An event built from a variable has no name in the manifest. Report it as a rule, not a crash.
    for (const decl of Array.isArray(mod.declarations) ? mod.declarations : []) {
      for (const event of Array.isArray(decl?.events) ? decl.events : []) {
        if (typeof event?.name !== 'string' || !event.name) {
          add('manifest/event-no-name', `${mod.path} ${decl.name}`, 'an event has no literal name (dynamic event names are not allowed, D: P6)');
        }
      }
    }
  }

  const validate = new Ajv({ allErrors: true, strict: false }).compile(schema);
  if (!validate(manifest)) {
    for (const error of validate.errors ?? []) {
      add('manifest/schema', error.instancePath || '/', error.message ?? 'invalid');
    }
    return violations; // The rules below assume a valid shape.
  }

  // An empty manifest would pass every rule below, so it is a failure of its own.
  const classes = modules.flatMap((mod) => mod.declarations ?? []).filter((decl) => decl.kind === 'class');
  if (!modules.length) add('manifest/empty', '/', 'manifest has no modules (did the analyzer find the sources?)');
  else if (!classes.some((decl) => decl.customElement || decl.tagName)) {
    add('manifest/empty', '/', 'manifest has no custom elements');
  }

  const seenEvents = new Set<string>();
  for (const mod of modules) {
    for (const decl of mod.declarations ?? []) {
      // Classes and mixins. Each API is documented once, where it is declared: inherited members
      // and events (`inheritedFrom`) are skipped here and checked on the class or mixin that declares them.
      if (decl.kind !== 'class' && decl.kind !== 'mixin') continue;
      const at = `${mod.path} ${decl.name}`;
      if (!hasText(decl)) add('manifest/no-description', at, `${decl.kind} has no description`);
      if (decl.kind === 'class') {
        // The base class is documented for custom elements; a plain helper class may have none.
        if ((decl.customElement || decl.tagName) && !decl.superclass) {
          add('manifest/no-base-class', at, 'custom element class has no superclass');
        }
        if (decl.tagName && !decl.tagName.startsWith('glass-')) {
          add('manifest/tag-prefix', at, `tag ${decl.tagName} does not start with glass-`);
        }
        // The tag in the JSDoc must be the real one: the file convention (src/components/<name>/<name>.ts
        // is glass-<name>, D: G1-a) and the class's `static tagName`.
        const staticTag = decl.members
          ?.find((m) => m.static && m.name === 'tagName' && !m.inheritedFrom)
          ?.default?.replace(/^(['"`])(.*)\1$/, '$2');
        const folder = /(^|\/)src\/components\/([^/]+)\/\2\.ts$/.exec(mod.path)?.[2];
        const expected = folder && (decl.customElement || decl.tagName || staticTag) ? `glass-${folder}` : staticTag;
        if (expected) {
          if (!decl.tagName) add('manifest/tag-missing', at, `class has no @tagname (expected ${expected})`);
          else if (decl.tagName !== expected) {
            add('manifest/tag-mismatch', at, `@tagname is ${decl.tagName}, expected ${expected}`);
          }
        }
        if (staticTag && expected && staticTag !== expected) {
          add('manifest/tag-mismatch', at, `static tagName is ${staticTag}, expected ${expected}`);
        }
      }

      const lists: Array<[string, Doc[] | undefined]> = [
        ['attribute', decl.attributes],
        ['slot', decl.slots],
        ['css part', decl.cssParts],
        ['css property', decl.cssProperties],
        ['css state', decl.cssStates],
      ];
      for (const [label, items] of lists) {
        for (const item of items ?? []) {
          if (!hasText(item)) add('manifest/no-description', at, `${label} "${item.name || '(default)'}" has no description`);
        }
      }
      // Own public instance members. Protected, private and static members are not public API.
      for (const member of decl.members ?? []) {
        if (member.name.startsWith('_')) {
          add('manifest/internal-member', at, `"${member.name}" is internal (leading _ or @state()) and must not be in the manifest`);
        }
        if (member.inheritedFrom || member.static) continue;
        if (member.privacy === 'private' || member.privacy === 'protected') continue;
        if (!hasText(member)) add('manifest/no-description', at, `${member.kind} "${member.name}" has no description`);
      }

      for (const event of decl.events ?? []) {
        if (event.inheritedFrom) continue; // Checked on the class or mixin that declares it.
        if (!event.name) continue; // Reported above as manifest/event-no-name.
        // A parse slip (`{Type}`, spaces) must never pass as a native event.
        if (!/^[A-Za-z][A-Za-z0-9_:.-]*$/.test(event.name)) {
          add('manifest/event-name', at, `"${event.name}" is not a valid event name`);
        }
        const kind = eventKind(event.name);
        if (event.glassKind !== kind) {
          add('manifest/event-kind', at, `event "${event.name}" must have glassKind "${kind}", has "${event.glassKind}"`);
        }
        if (!hasText(event)) {
          add(
            kind === 'custom' ? 'manifest/event-no-reason' : 'manifest/no-description',
            at,
            `event "${event.name}" has no ${kind === 'custom' ? 'reason (@fires name - reason)' : 'description'}`,
          );
        }
        if (kind !== 'custom') continue;
        // G1-c: keyed on (name, tag); a class without a tag matches by name, and by class name when the entry has one.
        const listed = options.customEvents.find(
          (entry) =>
            entry.name === event.name &&
            (decl.tagName ? entry.tag === decl.tagName : entry.class ? entry.class === decl.name : true),
        );
        if (listed) seenEvents.add(`${event.name}|${listed.tag ?? listed.class ?? ''}`);
        else add('manifest/event-not-listed', at, `custom event "${event.name}" is not in custom-events.json`);
      }
    }
  }

  for (const entry of options.customEvents) {
    if (!seenEvents.has(`${entry.name}|${entry.tag ?? entry.class ?? ''}`)) {
      add(
        'manifest/event-list-stale',
        'custom-events.json',
        `entry "${entry.name}" (${entry.tag ?? entry.class}) is not in the manifest`,
      );
    }
  }
  return violations;
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const core = join(root, 'packages/core');

if (import.meta.main) {
  const analyze = Bun.spawnSync([join(root, 'node_modules/.bin/cem'), 'analyze'], {
    cwd: core,
    stdout: 'inherit',
    stderr: 'inherit',
  });
  if (analyze.exitCode !== 0) process.exit(analyze.exitCode ?? 1);

  const manifestPath = join(core, 'custom-elements.json');
  if (!existsSync(manifestPath)) {
    console.error('manifest/missing: packages/core/custom-elements.json was not written');
    process.exit(1);
  }
  const list = JSON.parse(readFileSync(join(core, 'custom-events.json'), 'utf8')) as { events: CustomEventEntry[] };
  const violations = checkManifest(JSON.parse(readFileSync(manifestPath, 'utf8')), { customEvents: list.events });
  for (const v of violations) console.error(`${v.rule}: ${v.where}: ${v.message}`);
  console.log(violations.length ? `${violations.length} manifest violation(s)` : 'manifest ok');
  process.exit(violations.length ? 1 : 0);
}
