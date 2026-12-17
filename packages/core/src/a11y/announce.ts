import { topModal } from '../overlay/modal-manager';

/** How urgent an announcement is. `polite` waits for the screen reader to finish, `assertive` interrupts. */
export type GlassPoliteness = 'polite' | 'assertive';

/** Options of `announce`. */
export interface GlassAnnounceOptions {
  /** Default `polite`. */
  politeness?: GlassPoliteness;
}

const HIDDEN_STYLE =
  'position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap';

/** How long a new live region waits before it gets its first message, so it is in the accessibility tree first. */
const CREATE_DELAY_MS = 150;

const regions: Partial<Record<GlassPoliteness, HTMLElement>> = {};
const timers: Partial<Record<GlassPoliteness, ReturnType<typeof setTimeout>>> = {};
/** When a region is old enough to take a message (`Date.now()`), by politeness. */
const readyAt: Partial<Record<GlassPoliteness, number>> = {};

/** The messages that wait for their timer, with the task that announced them (see `currentTask`). */
const pending: Partial<Record<GlassPoliteness, { task: object; messages: string[] }>> = {};

let taskToken: object | undefined;

/** A token that stays the same until the current task ends (the next timer task), so calls of one task can be told apart from later ones. */
function currentTask(): object {
  if (!taskToken) {
    taskToken = {};
    setTimeout(() => (taskToken = undefined), 0);
  }
  return taskToken;
}

/** Joins messages for one announcement: a full stop between them unless one already ends a sentence. */
function join(messages: readonly string[]): string {
  return messages.reduce((text, next) => (text === '' ? next : /[.!?…。]$/.test(text) ? `${text} ${next}` : `${text}. ${next}`), '');
}

/**
 * Gets the live region for a politeness. Creates it on first use, and again when it left the document or when the
 * place it belongs to changed. That place is the dialog of the top modal while one is open (everything outside a
 * modal dialog is inert, so a region in `document.body` would be dropped by assistive technology), else `document.body`.
 */
function region(politeness: GlassPoliteness): HTMLElement {
  let element = regions[politeness];
  const parent = topModal()?.dialog ?? document.body;
  if (!element || !element.isConnected || element.parentNode !== parent) {
    element?.remove();
    element = document.createElement('div');
    element.setAttribute('aria-live', politeness);
    element.setAttribute('aria-atomic', 'true');
    element.setAttribute('data-glass-announcer', politeness);
    element.style.cssText = HIDDEN_STYLE;
    parent.append(element);
    regions[politeness] = element;
    readyAt[politeness] = Date.now() + CREATE_DELAY_MS;
  }
  return element;
}

/**
 * Announces a message to screen readers through a visually hidden live region in `document.body`.
 *
 * The regions are created on the first call, one per politeness. Screen readers ignore text that is in
 * a region the moment it is created, so the first message of a new region (also one that is re-created)
 * is set after 150 ms. For an existing region the text is cleared first and set in the next task, so
 * repeating the same message is announced again. Messages of the same politeness that are announced in the
 * same task (the same run of script, microtasks included) are joined in order into one announcement, with
 * identical text only once, so several things that change together are all read. A message from a later task
 * replaces one that is still waiting: only the latest is kept.
 *
 * The regions sit in `document.body`. While a modal dialog of the modal layer (G15b) is open, everything outside it is
 * inert, so the regions sit inside the dialog of the top modal instead, and go back to `document.body` for the first
 * message after the modal has closed. A message that is waiting in a region that moves is dropped with it.
 */
export function announce(message: string, options: GlassAnnounceOptions = {}): void {
  const politeness = options.politeness ?? 'polite';
  const element = region(politeness);
  const task = currentTask();
  const waiting = pending[politeness];
  const messages = waiting && waiting.task === task ? [...waiting.messages] : [];
  if (!messages.includes(message)) messages.push(message);
  pending[politeness] = { task, messages };
  element.textContent = '';
  clearTimeout(timers[politeness]);
  timers[politeness] = setTimeout(() => {
    timers[politeness] = undefined;
    pending[politeness] = undefined;
    element.textContent = join(messages);
  }, Math.max(0, (readyAt[politeness] ?? 0) - Date.now()));
}

/** Empties both live regions and drops a message that is still waiting. For tests and route changes. */
export function clearAnnouncements(): void {
  for (const politeness of ['polite', 'assertive'] as const) {
    clearTimeout(timers[politeness]);
    timers[politeness] = undefined;
    pending[politeness] = undefined;
    const element = regions[politeness];
    if (element) element.textContent = '';
  }
}
