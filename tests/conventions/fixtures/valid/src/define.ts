export type GlassElementClass = CustomElementConstructor & { readonly tagName: string };

export function define(...elements: GlassElementClass[]): void {
  for (const element of elements) {
    if (!customElements.get(element.tagName)) {
      customElements.define(element.tagName, element);
    }
  }
}
