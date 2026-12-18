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
    :host(:state(on):state(disabled)) [part='base'] {
      color: GrayText;
    }
    :host(:state(on):state(disabled)) .fill {
      background: ButtonFace;
      border-color: GrayText;
    }
  }
`;
