/** A custom element class that knows its own tag. */
export type GlassElementClass = CustomElementConstructor & { readonly tagName: string };

/** Registers each element once. Safe to call twice. No side effects on import. */
export function define(...elements: GlassElementClass[]): void {
  for (const element of elements) {
    if (!customElements.get(element.tagName)) {
      customElements.define(element.tagName, element);
    }
  }
}
