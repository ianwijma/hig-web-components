import { css } from 'lit';

/**
 * Styles of `glass-token-field`, on top of the shared text input styles (the box, fill, ring, focus ring and the text of the
 * input). The box wraps: the tokens and the input are one row that breaks into lines when it is full, like NSTokenField. The
 * radius is the field radius (a multi-line box is not a capsule). Tokens only, logical properties only.
 */
export const tokenFieldStyles = css`
  :host {
    --_field-radius: var(--glass-radius-field);
  }
  .field {
    flex-wrap: wrap;
    align-content: center;
    align-items: center;
    row-gap: var(--glass-space-text-field-gap);
    padding-block: var(--glass-space-text-field-gap);
  }
  /* The tokens and the input share the row. The input takes what is left, at least the minimum width of a field, and moves
     to a new line when that does not fit. */
  .tokens {
    display: contents;
  }
  glass-chip,
  .token-focus {
    flex: none;
  }
  /* A read-only token: the wrapper takes the focus, since the chip has no button. */
  .token-focus {
    display: inline-flex;
    border-radius: var(--glass-radius-capsule);
  }
  .token-focus:focus-visible {
    outline: auto;
  }
  input.control {
    flex: 1 1 var(--glass-size-text-field-min-width);
    inline-size: auto;
    min-inline-size: 0;
  }

  /* Forced colours: the focused token (reached by the arrow keys) gets an outline in the highlight colour. */
  @media (forced-colors: active) {
    glass-chip:focus-visible,
    .token-focus:focus-visible {
      outline: var(--glass-width-focus-ring) solid Highlight;
      outline-offset: var(--glass-width-focus-ring);
    }
  }
`;
