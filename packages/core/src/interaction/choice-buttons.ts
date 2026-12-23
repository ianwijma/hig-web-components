/**
 * What the dialogs that end with a choice share (the alert S12, the action sheet and the activity view S21): reading a slotted button
 * (its role, its value, whether it can be pressed), preparing it, and the look of the capsule buttons. The buttons are light DOM of the
 * dialog: a `glass-button` or a native `<button>`. Importing this file runs nothing (D: Q24).
 */
import { css } from 'lit';

/** The role of a button: the attribute, else the property of a `glass-button` that was set but not rendered yet. */
export function roleOf(button: HTMLElement): string {
  return button.getAttribute('button-role') ?? (button as HTMLElement & { buttonRole?: string }).buttonRole ?? 'normal';
}

/** What a button chooses: its `value` property when it is a non-empty string (a `glass-button` property that frameworks set does not reflect), else the `value` attribute, else its trimmed text. */
export function valueOf(button: HTMLElement): string {
  const property = (button as HTMLElement & { value?: unknown }).value;
  if (typeof property === 'string' && property !== '') return property;
  const value = button.getAttribute('value');
  return value !== null && value !== '' ? value : (button.textContent ?? '').trim();
}

/** A button that cannot be pressed: disabled (own, `aria-disabled`) or loading. */
export function isBlocked(button: HTMLElement): boolean {
  const state = button as HTMLElement & { disabled?: boolean; loading?: boolean };
  return (
    button.hasAttribute('disabled') ||
    state.disabled === true ||
    button.getAttribute('aria-disabled') === 'true' ||
    button.hasAttribute('loading') ||
    state.loading === true
  );
}

/** A `glass-button` without `variant` gets `bordered`. A `glass-button` or native `<button>` without `type` gets `button` (it must not submit a form around the dialog). */
export function prepareButton(button: HTMLElement): void {
  const glass = button.localName === 'glass-button';
  if (!glass && button.localName !== 'button') return;
  if (glass && !button.hasAttribute('variant')) button.setAttribute('variant', 'bordered');
  if (!button.hasAttribute('type')) button.setAttribute('type', 'button');
}

/** The elements assigned to a slot, also through a nested slot. */
export function slottedElements(slot: HTMLSlotElement | null | undefined): HTMLElement[] {
  return (slot?.assignedElements({ flatten: true }) ?? []).filter((element): element is HTMLElement => element instanceof HTMLElement);
}

/**
 * The look of the buttons: capsules of the alert's height (48 iOS, 28 macOS), on iOS with the headline label. The dialog puts them in a box
 * with the class `buttons` inside a `glass-surface` with the class `surface`. A `glass-button` that the dialog renders itself has the
 * class `own-button`.
 */
export const choiceButtonStyles = css`
  /* The tokens reach the button through the slot. */
  ::slotted(glass-button),
  .own-button {
    --glass-size-control-height: var(--glass-alert-button-height);
    --glass-radius-control: var(--glass-radius-capsule);
  }
  :host(:state(platform-ios)) ::slotted(glass-button),
  :host(:state(platform-ios)) .own-button {
    --glass-font-button-label-size: var(--glass-font-headline-size);
    --glass-font-button-label-line-height: var(--glass-font-headline-line-height);
    --glass-font-button-label-weight: var(--glass-font-headline-weight);
    --glass-font-button-label-tracking: var(--glass-font-headline-tracking);
  }
  /* A native button gets a plain capsule on the same grid. */
  ::slotted(button) {
    box-sizing: border-box;
    min-block-size: var(--glass-alert-button-height);
    margin: 0;
    padding-block: 0;
    padding-inline: var(--glass-space-button-inline);
    border: 0;
    border-radius: var(--glass-radius-capsule);
    background: var(--glass-color-fill-tertiary);
    color: var(--glass-color-accent-text);
    font: inherit;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  ::slotted(button[button-role='primary']) {
    background: var(--glass-color-accent-solid);
    color: var(--glass-color-background);
  }
  ::slotted(button[button-role='destructive']) {
    color: var(--glass-color-red-text);
  }
  ::slotted(button:is(:disabled, [aria-disabled='true'])) {
    opacity: var(--glass-opacity-disabled);
  }

  /* The clear level draws a dark dim (G8b-d), and the surface turns the label tokens light for it (G24b-t); the buttons inherit them through the slot.
     In light mode the other buttons (not primary) take the same light label as the heading and the message (D: S12-r), not the dark-blue and
     dark-red text shades. In dark mode they keep the accent and red text shades. Their fills are light-dark() tokens, so they resolve as in dark
     mode while the dim is drawn. A primary button keeps its filled look. Not under Reduce Transparency or Increase Contrast: \`glass-dimmed\` is off there.
     The scheme is read here, before the buttons switch theirs to dark: \`color\` of the row is the light label in light mode and an empty colour
     (\`none\` in every channel) in dark mode. A button mixes it over its own text shade, and an empty colour takes the channels of the shade. */
  .surface:state(glass-dimmed) .buttons {
    /* glass-allow-value: the empty colour (no channel) is the dark-mode side of a scheme switch, not a colour; it is never drawn */
    color: light-dark(var(--glass-color-label), rgb(none none none / none));
    --_accent-text: var(--glass-color-accent-text);
    --_red-text: var(--glass-color-red-text);
  }
  .surface:state(glass-dimmed) ::slotted(:is(glass-button, button):not([button-role='primary'])),
  .surface:state(glass-dimmed) .own-button {
    color-scheme: dark;
    --glass-color-accent-text: color-mix(in srgb, currentcolor 100%, var(--_accent-text));
    --glass-color-red-text: color-mix(in srgb, currentcolor 100%, var(--_red-text));
  }

  @media (forced-colors: active) {
    ::slotted(button) {
      background: ButtonFace;
      color: ButtonText;
      border: var(--glass-width-stroke) solid ButtonText;
    }
  }
`;
