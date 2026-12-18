import { css } from 'lit';

/**
 * Styles of the toggle button on top of the button's own.
 *
 * Forced colours: every look of the button is ButtonFace with a ButtonText border, so on and off would look the same. An on
 * toggle button uses the highlight pair, like a selected chip.
 */
export const toggleButtonStyles = css`
  @media (forced-colors: active) {
    :host(:state(on)) [part='base'] {
      color: HighlightText;
    }
    :host(:state(on)) .fill {
      background: Highlight;
      border-color: Highlight;
    }
    /* The focus ring is a Highlight outline with no offset: on a Highlight fill it would vanish. */
    :host(:state(on)) [part='base']:focus-visible {
      outline-color: ButtonText;
      outline-offset: var(--glass-width-focus-ring);
    }
    /* Disabled and on: a GrayText fill with a ButtonFace label (inverted), so it still differs from disabled and off. */
    :host(:state(on):state(disabled)) .fill {
      background: GrayText;
      border-color: GrayText;
    }
    :host(:state(on):state(disabled)) [part='base'] {
      color: ButtonFace;
    }
  }
`;
