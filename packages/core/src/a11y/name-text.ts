// The text of elements whose accessible name lives in a property (`name`, `label`, `count`), for an element that computes a name
// from content itself (a focusable static row). The name such an element puts on its `ElementInternals` cannot be read from outside.
// Internal: not exported from the package.

/** An element whose name is not in its light DOM text. */
export interface GlassNameTextSource {
  /** @internal What the element adds to a name from content; `content` is the text of its light children. */
  _nameText(content: string): string;
}

/** An element that computed a name from its content and computes it again. */
export interface GlassNameTextTarget {
  /** @internal The name text of an element inside it changed. */
  _nameTextChanged(): void;
}

/** Tells the nearest ancestor that computes a name from content that the name text of `source` changed. */
export function notifyNameText(source: Element): void {
  for (let node = source.parentElement; node; node = node.parentElement) {
    const target = node as Element & Partial<GlassNameTextTarget>;
    if (target._nameTextChanged) {
      target._nameTextChanged();
      return;
    }
  }
}
