// Storybook only. Never import this from `packages/*/src`.
// Holds the hover, pressed or focus-visible look of the close button of a tip for a screenshot row.
import { holdFocus } from './press';

export type TipCloseHold = 'hover' | 'press' | 'focus';

/** The close button is a native button in the shadow root, so `:hover` and `:active` cannot be forced. These rules repeat its colours through `::part(close)`. */
const HOLD_STYLE = `
  .hold-close-hover::part(close) { background: color-mix(in srgb, var(--glass-color-fill) 80%, var(--glass-color-label)); }
  .hold-close-press::part(close) { background: color-mix(in srgb, var(--glass-color-fill) 60%, var(--glass-color-label)); }
`;

/** Holds the look of the close button of `tip`, which must have rendered its shadow root. Add the style once per page with `root.append(tipCloseHoldStyle())`. */
export async function holdTipClose(tip: HTMLElement & { updateComplete: Promise<unknown> }, hold: TipCloseHold): Promise<void> {
  await tip.updateComplete;
  if (hold === 'focus') return holdFocus(tip.shadowRoot!.querySelector('button.dismiss') as HTMLElement);
  tip.classList.add(hold === 'hover' ? 'hold-close-hover' : 'hold-close-press');
}

/** The style element the held looks need. */
export function tipCloseHoldStyle(): HTMLStyleElement {
  const style = document.createElement('style');
  style.textContent = HOLD_STYLE;
  return style;
}
