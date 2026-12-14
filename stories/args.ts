/** The parts of the custom elements manifest this file reads. */
export interface Manifest {
  modules?: {
    declarations?: {
      tagName?: string;
      attributes?: { name: string; fieldName?: string }[];
      members?: { kind?: string; name: string; attribute?: string }[];
    }[];
  }[];
}

/** Story args split by how they reach the element. */
export interface ResolvedArgs {
  /** Real attribute names. `true` is set empty, `false` is left out. */
  attributes: Record<string, string | boolean>;
  /** Arg names that have no attribute. They are set as properties. */
  properties: Record<string, unknown>;
}

function kebab(name: string): string {
  return name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

/**
 * Turns story args into attributes and properties. Storybook names a control after the
 * member (`controlSize`), but the element listens to the attribute (`control-size`), and
 * `setAttribute('controlSize')` would set a different one. So each arg is mapped through the
 * manifest: the member's `attribute`, then an `attributes` entry (by `fieldName`, the name
 * itself or its kebab-case), then a property when the member has no attribute. An unknown
 * name stays an attribute.
 *
 * @param manifest - Custom elements manifest, may be undefined.
 * @param tag - Tag name of the component.
 * @param args - Story args. `undefined` and `null` are left out.
 */
export function resolveArgs(
  manifest: Manifest | undefined,
  tag: string,
  args: Record<string, unknown>,
): ResolvedArgs {
  const declaration = manifest?.modules
    ?.flatMap((module) => module.declarations ?? [])
    .find((entry) => entry.tagName === tag);
  const result: ResolvedArgs = { attributes: {}, properties: {} };
  for (const [name, value] of Object.entries(args)) {
    if (value === undefined || value === null) continue;
    const member = declaration?.members?.find((entry) => entry.kind === 'field' && entry.name === name);
    const listed = declaration?.attributes?.find(
      (entry) => entry.fieldName === name || entry.name === name || entry.name === kebab(name),
    );
    const attribute = member?.attribute ?? listed?.name;
    if (attribute === undefined && member !== undefined) {
      result.properties[name] = value;
    } else {
      result.attributes[attribute ?? name] = typeof value === 'boolean' ? value : String(value);
    }
  }
  return result;
}
