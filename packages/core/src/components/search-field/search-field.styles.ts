import { css } from 'lit';

/**
 * Styles of `glass-search-field`, on top of the shared text input styles. The box is a capsule (kit: macOS 24 high with a
 * radius of 100, iOS 44 high), the padding is the field padding of the kit (iOS 10, macOS 8), and a magnifying glass sits
 * before the tokens and the text. Tokens only, logical properties only.
 */
export const searchFieldStyles = css`
  :host {
    --_field-height: var(--glass-size-field-height);
    --_field-radius: var(--glass-radius-capsule);
  }
  .field {
    padding-inline: var(--glass-space-field-inline);
  }

  /* The magnifying glass: a quiet glyph, not an accessory (it is not a button). */
  .search-icon {
    --glass-icon-size: var(--glass-size-text-field-glyph);
    flex: none;
    color: var(--glass-color-label-secondary);
  }

  /* The search tokens are the chips of the app, in the 'token' slot. They sit in the row before the text and keep their size. */
  .tokens {
    display: contents;
  }
  ::slotted([slot='token']) {
    flex: none;
  }

  @media (forced-colors: active) {
    .search-icon {
      color: ButtonText;
    }
    /* The focused token (reached by the arrow keys) gets an outline in the highlight colour. */
    ::slotted([slot='token']:focus-visible) {
      outline: var(--glass-width-focus-ring) solid Highlight;
      outline-offset: var(--glass-width-focus-ring);
    }
  }
`;
