import { css } from 'lit';

/**
 * Styles of `glass-command-palette` (S31): a wide glass panel in the upper part of the window with a large, bare search row, a line
 * under it and the commands. The rows and sections read the private custom properties of a list (`--_glass-row-*`, `--_glass-list-*`),
 * which this host sets in place of a `glass-list`: no lines, a quiet header, taller rows and a rounded highlight.
 */
export const commandPaletteStyles = css`
  :host {
    /* With a finger a command is at least as high as the hit target (44), also in the macOS look. */
    --_glass-row-height: max(var(--glass-size-command-palette-row-height), var(--glass-size-hit-target));
    --_glass-row-active-radius: var(--glass-radius-command-palette-inner);
    --_glass-row-sep-main: 0;
    --_glass-row-sep-row: 0;
    --_glass-list-header-position: static;
    --_glass-list-header-bg: transparent;
    --_glass-list-header-size: var(--glass-font-footnote-size);
    --_glass-list-header-line-height: var(--glass-font-footnote-line-height);
    --_glass-list-header-weight: var(--glass-font-footnote-weight-emphasized);
    --_glass-list-header-tracking: var(--glass-font-footnote-tracking);
    --_glass-list-header-color: var(--glass-color-label-secondary);
  }

  dialog[part='dialog'] {
    --_margin: var(--glass-space-command-palette-margin);
    /* A narrow or low window has no room to spare: the top edge. */
    --_start: max(18%, var(--_margin), var(--glass-space-safe-area-top));
    /* glass-allow-value: 0px is the fallback of the keyboard inset hook while nothing writes it (a hook, not a token) */
    --_end: max(var(--_margin), var(--glass-space-safe-area-bottom), calc(var(--glass-env-keyboard-inset, 0px) + var(--_margin)));
    position: fixed;
    inset: var(--_start) 0 auto;
    margin-inline: auto;
    inline-size: min(var(--glass-size-command-palette-width), calc(100% - 2 * var(--_margin)));
    max-block-size: calc(100% - var(--_start) - var(--_end));
    overflow: visible;
    border-radius: var(--glass-radius-popover);
    outline: none;
    scale: 1;
    transition:
      opacity var(--glass-motion-fade-duration) var(--glass-motion-fade-easing),
      scale var(--glass-motion-snappy-duration) var(--glass-motion-snappy-easing);
  }
  /* glass-allow-value: the breakpoints of the compact size classes (G17-1, G17-2); a media query takes no custom property */
  @media (width < 640px) or (height < 480px) {
    dialog[part='dialog'] {
      --_start: max(var(--_margin), var(--glass-space-safe-area-top));
    }
  }
  dialog[part='dialog'][open] {
    display: flex;
    flex-direction: column;
  }
  @starting-style {
    :host(:state(motion-full)) dialog[part='dialog']:is(:modal, [data-glass-modal]) {
      scale: 0.96;
    }
  }
  /* The motion rules of the modal styles come first; these are the same rules with the transitions above, so they go last. */
  dialog[part='dialog'][data-glass-motion='none'],
  dialog[part='dialog'][data-glass-instant] {
    transition: none;
  }
  /* Spotlight on a Mac leaves the page as it is. */
  :host(:state(platform-macos)) dialog[part='dialog'] {
    --glass-modal-scrim: transparent;
  }

  .surface,
  .surface::part(content),
  .body {
    display: flex;
    flex-direction: column;
    flex: 0 1 auto;
    min-block-size: 0;
  }
  .body {
    color: var(--glass-color-label);
    font-family: var(--glass-font-sans);
  }

  /* The search row: the field without its box, larger, on the glass itself. */
  .field {
    --_field-height: var(--glass-size-command-palette-field-height);
    --_fill: transparent;
    --_ring: transparent;
    --_text: var(--glass-color-label);
    flex: none;
    min-inline-size: 0;
    /* The focus shows as a line under the row, in the accent colour; the ring of a field box would sit on the edge of the glass. */
    outline: none;
    border-radius: 0;
  }
  .field:focus-within {
    box-shadow: inset 0 calc(-1 * var(--glass-width-focus-ring-inner)) 0 0 var(--glass-color-accent);
  }
  .field::part(field) {
    padding-inline: var(--glass-space-content);
    box-shadow: none;
  }
  .field::part(input) {
    font-size: var(--glass-font-title-3-size);
    line-height: var(--glass-font-title-3-line-height);
    letter-spacing: var(--glass-font-title-3-tracking);
  }
  /* On the glass the tertiary grey of a field's hint is too faint. */
  .field::part(input)::placeholder {
    color: var(--glass-color-label-secondary);
  }

  .list {
    box-sizing: border-box;
    flex: 0 1 auto;
    min-block-size: 0;
    max-block-size: var(--glass-size-command-palette-list-height);
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    padding: var(--glass-space-command-palette-padding);
    outline: none;
    border-end-start-radius: var(--glass-radius-popover);
    border-end-end-radius: var(--glass-radius-popover);
  }
  .list[hidden] {
    display: none;
  }

  /* The clear level draws a dark dim (G8b-d), so text on it is light. Every glass element sets the label tokens for itself again, so the
     field gets them here, and the rows and headers through the properties they inherit. */
  .surface:state(glass-dimmed) .field {
    --glass-color-label: var(--glass-material-clear-label);
    --glass-color-label-secondary: var(--glass-material-clear-label-secondary);
    --glass-color-label-tertiary: var(--glass-material-clear-label-tertiary);
  }
  .surface:state(glass-dimmed) .field::part(search-icon) {
    color: var(--glass-material-clear-label-secondary);
  }
  .surface:state(glass-dimmed) .list {
    --_glass-row-text: var(--glass-material-clear-label);
    --_glass-row-text-secondary: var(--glass-material-clear-label-secondary);
    --_glass-list-header-color: var(--glass-material-clear-label-secondary);
  }

  .empty {
    padding: var(--glass-space-content);
    text-align: center;
    font-size: var(--glass-font-body-size);
    line-height: var(--glass-font-body-line-height);
    letter-spacing: var(--glass-font-body-tracking);
  }

  /* Forced colours: system colours and a line round the palette. The box only: the property is inherited, so the content gets it back. */
  @media (forced-colors: active) {
    dialog[part='dialog'] {
      forced-color-adjust: none;
      background: Canvas;
      color: CanvasText;
      border: var(--glass-width-stroke) solid CanvasText;
    }
    .body {
      forced-color-adjust: auto;
      color: CanvasText;
    }
  }
`;
