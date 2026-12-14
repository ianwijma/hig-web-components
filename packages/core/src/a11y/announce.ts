/** How urgent an announcement is. `polite` waits for the screen reader to finish, `assertive` interrupts. */
export type GlassPoliteness = 'polite' | 'assertive';

/** Options of `announce`. */
export interface GlassAnnounceOptions {
  /** Default `polite`. */
  politeness?: GlassPoliteness;
}

const HIDDEN_STYLE =
  'position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap';

const regions: Partial<Record<GlassPoliteness, HTMLElement>> = {};
const timers: Partial<Record<GlassPoliteness, ReturnType<typeof setTimeout>>> = {};

/** Gets the live region for a politeness. Creates it on first use, and again when it left the document. */
function region(politeness: GlassPoliteness): HTMLElement {
  let element = regions[politeness];
  if (!element || !element.isConnected) {
    element = document.createElement('div');
    element.setAttribute('aria-live', politeness);
    element.setAttribute('aria-atomic', 'true');
    element.setAttribute('data-glass-announcer', politeness);
    element.style.cssText = HIDDEN_STYLE;
    document.body.append(element);
    regions[politeness] = element;
  }
  return element;
}

/**
 * Announces a message to screen readers through a visually hidden live region in `document.body`.
 *
 * The regions are created on the first call, one per politeness. The text is cleared first and set in
 * the next task, so repeating the same message is announced again. When called twice quickly, only the
 * latest message is kept.
 *
 * The regions sit in `document.body`. Content outside a modal dialog may be inert while the dialog is
 * open, so a modal layer can need a region of its own.
 */
export function announce(message: string, options: GlassAnnounceOptions = {}): void {
  const politeness = options.politeness ?? 'polite';
  const element = region(politeness);
  element.textContent = '';
  clearTimeout(timers[politeness]);
  timers[politeness] = setTimeout(() => {
    timers[politeness] = undefined;
    element.textContent = message;
  }, 0);
}

/** Empties both live regions and drops a message that is still waiting. For tests and route changes. */
export function clearAnnouncements(): void {
  for (const politeness of ['polite', 'assertive'] as const) {
    clearTimeout(timers[politeness]);
    timers[politeness] = undefined;
    const element = regions[politeness];
    if (element) element.textContent = '';
  }
}
