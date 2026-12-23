/**
 * The form parts a selectable list and a selectable collection share (D: Q19): the validity of a `required` selection and
 * the state the browser restores. Pure helpers: each component keeps its own `FormAssociatedMixin` and calls them.
 *
 * Nothing here runs at load (D: Q24).
 */

/** The message of `valueMissing`, like the one a native `<select required>` shows. */
export const REQUIRED_SELECTION_MESSAGE = 'Please select an item in the list.';

/** What decides the validity of a selectable control. */
export interface SelectionValidity {
  /** The message set with `setCustomValidity()`. Empty for none. */
  customMessage: string;
  /** True when a selection is required and nothing is selected (and the control is not disabled). */
  valueMissing: boolean;
  /** The element the browser points at when the control is invalid. */
  anchor?: HTMLElement;
}

/** Writes the validity of a selectable control to its `ElementInternals`: a custom error and `valueMissing`, or valid. */
export function applySelectionValidity(internals: ElementInternals, validity: SelectionValidity): void {
  const flags: ValidityStateFlags = {};
  let message = '';
  if (validity.customMessage) {
    flags.customError = true;
    message = validity.customMessage;
  }
  if (validity.valueMissing) {
    flags.valueMissing = true;
    message ||= REQUIRED_SELECTION_MESSAGE;
  }
  if (flags.customError || flags.valueMissing) internals.setValidity(flags, message, validity.anchor);
  else internals.setValidity({});
}

/** The selected values a control wrote as its form state (a JSON array of strings), or null for a state it did not write. */
export function parseSelectionState(state: string | File | FormData | null): string[] | null {
  if (typeof state !== 'string') return null;
  try {
    const values: unknown = JSON.parse(state);
    return Array.isArray(values) ? values.filter((value): value is string => typeof value === 'string') : null;
  } catch {
    // A state this control did not write: nothing to restore.
    return null;
  }
}
