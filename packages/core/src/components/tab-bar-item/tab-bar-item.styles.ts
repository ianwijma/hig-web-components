import { css } from 'lit';
import { focusRingStyles } from '../../interaction/focus-ring';

/**
 * Styles of `glass-tab-bar-item`: an icon over a label in a capsule. The unselected item is in the secondary label
 * colour, the selected one has the accent text colour and a lighter capsule behind it (the iOS 26 look). In the
 * minimised bar (`compact`) only the selected item shows, as an icon. Only logical properties are used.
 *
 * The bar sets `--glass-tab-bar-minimise` (0 to 1) while it animates; the label of the compact item fades with it.
 */
export const tabBarItemStyles = css`
  :host {
    display: flex;
    flex: 1 1 0;
    box-sizing: border-box;
    min-inline-size: var(--glass-size-hit-target);
    border-radius: var(--glass-radius-capsule);
    color: var(--glass-color-label-secondary);
    font-family: var(--glass-font-sans);
    font-size: var(--glass-font-caption-2-size);
    line-height: var(--glass-font-caption-2-line-height);
    font-weight: var(--glass-font-caption-2-weight);
    letter-spacing: var(--glass-font-caption-2-tracking);
    cursor: default;
    -webkit-tap-highlight-color: transparent;
    -webkit-user-select: none;
    user-select: none;
  }
  :host([hidden]) {
    display: none;
  }
  /* The minimised bar shows the selected item only. */
  :host(:state(compact):not(:state(selected)):not(:state(recall))) {
    display: none;
  }
  :host(:state(disabled)) {
    opacity: var(--glass-opacity-disabled);
  }
  /* The tab is the host, so its ring is the host's: the Apple ring replaces the browser's. */
  :host(:state(focus-ring-apple):focus-visible) {
    outline: none;
  }

  .base {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--glass-space-tab-item-gap);
    box-sizing: border-box;
    inline-size: 100%;
    /* The row of the bar, but never below the hit target; the icon and the label are centred on both axes. */
    min-block-size: max(var(--glass-size-hit-target), calc(var(--glass-size-tab-bar-height) - 2 * var(--glass-space-tab-bar-padding)));
    margin: 0;
    padding: 0 var(--glass-space-tab-item-gap);
    border: 0;
    border-radius: var(--glass-radius-capsule);
    background: transparent;
    color: inherit;
    font: inherit;
    letter-spacing: inherit;
    text-align: center;
    text-decoration: none;
    cursor: inherit;
    -webkit-appearance: none;
    appearance: none;
    -webkit-tap-highlight-color: transparent;
    touch-action: manipulation;
    transition:
      background-color var(--glass-motion-fade-duration) var(--glass-motion-fade-easing),
      color var(--glass-motion-fade-duration) var(--glass-motion-fade-easing);
  }
  /* Selected (or under a drag): the accent colour and the lighter capsule. The drag only shows the colour; its lens is the capsule. */
  :host(:state(selected)) .base,
  :host(:state(recall)) .base,
  :host(:state(targeted)) .base {
    color: var(--glass-color-accent-text);
  }
  :host(:state(selected)) .base,
  :host(:state(recall)) .base {
    background: var(--glass-color-fill-secondary);
  }
  :host(:state(disabled)) .base {
    cursor: not-allowed;
  }

  .icon {
    position: relative;
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
  }
  /* The badge keeps its size when the text settings grow (S05-l): Apple's tab bar badge is fixed. */
  .badge {
    --glass-text-scale: 1;
  }
  .label {
    display: block;
    max-inline-size: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* Minimised: the label fades out with the bar, then it takes no room. */
  :host(:state(compact)) .label {
    position: absolute;
    opacity: calc(1 - max(var(--glass-tab-bar-minimise, 0), var(--glass-tab-bar-expand, 0)));
    pointer-events: none;
  }
  :host(:state(compact)) .base {
    position: relative;
  }

  /* The ring of a link or an action sits on the native element (the shared rule). */
  ${focusRingStyles}
  /* The ring of a tab sits on the host's box, the same shape as the shared rule: 3.5 outside plus 1 inside, the accent at 50%. */
  :host(:state(focus-ring-apple):focus-visible) .base {
    box-shadow:
      0 0 0 var(--glass-width-focus-ring) color-mix(in srgb, var(--glass-color-accent) 50%, transparent),
      inset 0 0 0 var(--glass-width-focus-ring-inner) color-mix(in srgb, var(--glass-color-accent) 50%, transparent);
  }
  @media (forced-colors: active) {
    :host(:state(focus-ring-apple):focus-visible) .base {
      outline: var(--glass-width-focus-ring) solid Highlight;
      box-shadow: none;
    }
    /* The selected tab is filled with Highlight: a Highlight ring would melt into it, so its ring is CanvasText. */
    :host(:state(focus-ring-apple):state(selected):focus-visible) .base {
      outline-color: CanvasText;
    }
  }

  /* Increase Contrast: bolder text and a strong outline around the selected capsule. */
  :host(:state(more-contrast)) {
    /* glass-allow-value: Increase Contrast wants plain bold; no token has weight 700 for caption text */
    font-weight: bold;
  }
  :host(:state(more-contrast):state(selected)) .base {
    border: var(--glass-width-stroke) solid var(--glass-color-accent-text);
  }

  /* Forced colours: system colours; the selected item uses the highlight pair. */
  @media (forced-colors: active) {
    :host {
      forced-color-adjust: none;
      color: ButtonText;
    }
    :host(:state(selected)) .base,
    :host(:state(recall)) .base {
      background: Highlight;
      color: HighlightText;
    }
    :host(:state(targeted)) .base {
      color: Highlight;
    }
    :host(:state(disabled)) {
      color: GrayText;
    }
  }
`;
