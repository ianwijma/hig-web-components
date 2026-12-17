/**
 * Whether a slot has anything to show: an element, or text that is not only white space. Used by the two tips to
 * collapse an empty icon slot or an empty actions row (`:host(:has())` is not available in every browser).
 */
export function slotHasContent(slot: HTMLSlotElement | null | undefined): boolean {
  if (!slot) return false;
  return slot.assignedNodes({ flatten: true }).some((node) => node.nodeType === Node.ELEMENT_NODE || (node.textContent ?? '').trim() !== '');
}
