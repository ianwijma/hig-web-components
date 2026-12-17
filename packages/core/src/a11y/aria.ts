/** ARIA properties that hold a list of elements (element reflection). */
export type GlassAriaElementProperty =
  | 'ariaLabelledByElements'
  | 'ariaDescribedByElements'
  | 'ariaControlsElements'
  | 'ariaDetailsElements'
  | 'ariaErrorMessageElements'
  | 'ariaFlowToElements'
  | 'ariaOwnsElements';

/** ARIA properties that hold a string, plus `role`. */
export type GlassAriaStringProperty =
  | 'role'
  | 'ariaAtomic'
  | 'ariaAutoComplete'
  | 'ariaBusy'
  | 'ariaBrailleLabel'
  | 'ariaBrailleRoleDescription'
  | 'ariaChecked'
  | 'ariaColCount'
  | 'ariaColIndex'
  | 'ariaColIndexText'
  | 'ariaColSpan'
  | 'ariaCurrent'
  | 'ariaDescription'
  | 'ariaDisabled'
  | 'ariaExpanded'
  | 'ariaHasPopup'
  | 'ariaHidden'
  | 'ariaInvalid'
  | 'ariaKeyShortcuts'
  | 'ariaLabel'
  | 'ariaLevel'
  | 'ariaLive'
  | 'ariaModal'
  | 'ariaMultiLine'
  | 'ariaMultiSelectable'
  | 'ariaOrientation'
  | 'ariaPlaceholder'
  | 'ariaPosInSet'
  | 'ariaPressed'
  | 'ariaReadOnly'
  | 'ariaRelevant'
  | 'ariaRequired'
  | 'ariaRoleDescription'
  | 'ariaRowCount'
  | 'ariaRowIndex'
  | 'ariaRowIndexText'
  | 'ariaRowSpan'
  | 'ariaSelected'
  | 'ariaSetSize'
  | 'ariaSort'
  | 'ariaValueMax'
  | 'ariaValueMin'
  | 'ariaValueNow'
  | 'ariaValueText';

/** Where ARIA is set: an element, or the `ElementInternals` of a custom element. */
export type GlassAriaTarget = Element | ElementInternals;

/** Values for `setAria`. `null` clears a property. */
export type GlassAriaValues = Partial<Record<GlassAriaStringProperty, string | null>>;

/** The element reflection properties, which older TypeScript libs may lack. */
type ElementReflection = { [K in GlassAriaElementProperty]: readonly Element[] | null } & {
  ariaActiveDescendantElement: Element | null;
};

/**
 * Sets ARIA string properties (and `role`) on an element or on `ElementInternals`. `null` clears one.
 *
 * On `ElementInternals` the values are defaults of the component: the host gets no attributes, and the
 * author can still override them with attributes on the host.
 *
 * ```ts
 * setAria(this.#internals, { role: 'switch', ariaChecked: 'false' });
 * ```
 */
export function setAria(target: GlassAriaTarget, values: GlassAriaValues): void {
  const aria = target as unknown as Record<string, string | null>;
  for (const [name, value] of Object.entries(values)) {
    if (value === undefined) continue;
    aria[name] = value;
  }
}

/**
 * Sets an ARIA relationship property from elements (element reflection). `null` or an empty list clears it.
 *
 * Unlike an id list, the references work across shadow roots, within the rule of the spec: a reference may
 * point to an element in the same tree or in a shadow-including ancestor tree. A control inside a shadow
 * root can point to a label in the light DOM. A light DOM element can not point into a shadow root, and
 * a reference that breaks the rule is ignored by the browser.
 */
export function setAriaElements(
  target: GlassAriaTarget,
  property: GlassAriaElementProperty,
  elements: readonly Element[] | null,
): void {
  (target as unknown as ElementReflection)[property] = elements && elements.length > 0 ? elements : null;
}

/**
 * Sets `aria-activedescendant` from an element (element reflection). `null` clears it.
 * The same tree rule as `setAriaElements` applies: the element must be in the same tree as the target
 * or in a shadow-including ancestor tree.
 */
export function setAriaActiveDescendant(target: GlassAriaTarget, element: Element | null): void {
  (target as unknown as ElementReflection).ariaActiveDescendantElement = element;
}

/**
 * True when assistive technology does not reach the element: it is not rendered (`hidden`, `display: none`,
 * `visibility: hidden`, also on an ancestor), or it or an ancestor has `aria-hidden="true"` or is `inert`. The
 * ancestors are the flat tree: through slots and across shadow roots up to the document.
 */
export function isHiddenFromAssistiveTech(element: Element): boolean {
  if (typeof element.checkVisibility === 'function') {
    if (!element.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true })) return true;
  } else if (getComputedStyle(element).visibility !== 'visible') {
    return true;
  }
  let node: Node | null = element;
  while (node) {
    if (node instanceof Element && (node.getAttribute('aria-hidden') === 'true' || (node instanceof HTMLElement && node.inert))) return true;
    node = (node as Element).assignedSlot ?? node.parentNode ?? (node instanceof ShadowRoot ? node.host : null);
  }
  return false;
}
