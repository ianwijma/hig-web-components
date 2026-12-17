/** A custom element class that knows its own tag. */
export type GlassElementClass = CustomElementConstructor & {
  readonly tagName: string;
  /** The elements this one draws in its template. `define()` registers them first (G26-e). */
  readonly dependencies?: readonly GlassElementClass[];
};

/**
 * Registers each element once, and the elements it is made of first (G26-e). Safe to call twice, with repeats
 * and with cycles. No side effects on import.
 */
export function define(...elements: GlassElementClass[]): void {
  const seen = new Set<GlassElementClass>();
  const visit = (element: GlassElementClass): void => {
    if (seen.has(element)) return;
    seen.add(element);
    // A subclass inherits the parts of its parent, like any static.
    for (const part of element.dependencies ?? []) visit(part);
    if (!customElements.get(element.tagName)) {
      customElements.define(element.tagName, element);
    }
  };
  for (const element of elements) visit(element);
}
