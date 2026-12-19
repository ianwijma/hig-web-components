import { css } from 'lit';

/**
 * Styles of `glass-tab-view` (S35). They come after `segmentedBaseStyles`: the tab row is drawn with the segmented control's
 * look (track, thumb, segments, sizes and tokens), so only what differs is here. The row is `.base` (the track, `role="tablist"`),
 * each tab is a `button.segment`, and the content area `.box` uses the look of `glass-box` (S18-m). Logical properties only.
 *
 * macOS (NSTabView): the row is centred and straddles the top edge of the box (half over it, half above). iOS and iPadOS: the row
 * is centred above the box. The row is as wide as its tabs, never wider than the view.
 */
export const tabViewStyles = css`
  :host {
    --_box-background: var(--glass-tab-view-background, var(--glass-color-background-grouped-secondary));
    --_box-radius: var(--glass-tab-view-radius, var(--glass-radius-box));
    --_box-padding: var(--glass-tab-view-padding, var(--glass-space-box-padding));
    display: block;
    max-inline-size: 100%;
    color: var(--glass-color-label);
    /* The panes are content: their text can be selected. */
    -webkit-user-select: auto;
    user-select: auto;
  }
  :host([hidden]) {
    display: none;
  }
  :host(:state(platform-macos)) {
    --_box-background: var(--glass-tab-view-background, var(--glass-color-fill-quaternary));
  }
  /* Reduce Transparency: the macOS fill is opaque. */
  :host(:state(reduced-transparency):state(platform-macos)) {
    --_box-background: var(--glass-tab-view-background, var(--glass-color-background-grouped-secondary));
  }

  .view {
    display: flex;
    flex-direction: column;
    align-items: center;
    box-sizing: border-box;
    min-inline-size: 0;
  }
  :host(:state(platform-ios)) .view {
    gap: var(--glass-space-box-title-gap);
  }

  /* The row of tabs: the segmented track, as wide as its tabs. */
  .base {
    flex: none;
    max-inline-size: 100%;
    z-index: 1;
  }
  /* macOS: the row sits half over the top edge of the box. */
  :host(:state(platform-macos)) .base {
    margin-block-end: calc(var(--_height) / -2);
  }

  /* A tab is a native button that looks like a segment of the control. */
  .segment {
    appearance: none;
    margin-block: 0;
    /* A native button has its own block padding (it differs by engine: 1px in Chromium, 2px and 3px in WebKit); the row's height is the segmented one. */
    padding-block: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    letter-spacing: inherit;
    text-align: center;
    -webkit-tap-highlight-color: transparent;
  }
  .segment.disabled {
    opacity: var(--glass-opacity-disabled);
    cursor: default;
  }
  @media (hover: hover) {
    .base .segment.disabled:hover:not(.selected) {
      background: transparent;
    }
  }
  .segment:focus-visible {
    outline-offset: calc(var(--glass-width-focus-ring) * -1);
  }
  :host(:state(focus-ring-apple)) .segment:focus-visible {
    outline: none;
    box-shadow:
      0 0 0 var(--glass-width-focus-ring) color-mix(in srgb, var(--glass-color-accent) 50%, transparent),
      inset 0 0 0 var(--glass-width-focus-ring-inner) color-mix(in srgb, var(--glass-color-accent) 50%, transparent);
  }
  /* Touch: the hit area of a tab grows to the hit target, centred, without growing the row (S24-i). It is as wide as the tab. */
  @media (pointer: coarse) {
    .segment::after {
      content: '';
      position: absolute;
      inset-inline: 0;
      inset-block-start: calc(50% - max(100%, var(--glass-size-hit-target)) / 2);
      block-size: max(100%, var(--glass-size-hit-target));
    }
  }

  /* The content area: the look and the tokens of glass-box (S18-m). */
  .box {
    align-self: stretch;
    box-sizing: border-box;
    min-inline-size: 0;
    padding: var(--_box-padding);
    border-radius: var(--_box-radius);
    background: var(--_box-background);
  }
  :host(:state(platform-macos)) .box {
    padding-block-start: calc(var(--_box-padding) + var(--_height) / 2);
  }
  .panel {
    display: block;
    box-sizing: border-box;
    min-inline-size: 0;
    border-radius: var(--glass-radius-focus-ring);
  }
  .panel[hidden] {
    display: none;
  }
  .panel:focus-visible {
    outline-offset: calc(var(--glass-width-focus-ring) * 2);
  }
  :host(:state(focus-ring-apple)) .panel:focus-visible {
    outline: none;
    box-shadow: 0 0 0 var(--glass-width-focus-ring) color-mix(in srgb, var(--glass-color-accent) 50%, transparent);
  }

  /* Increase Contrast: a line around the box, as on glass-box. */
  :host(:state(more-contrast)) .box {
    outline: var(--glass-width-separator) solid var(--glass-color-label-tertiary);
    outline-offset: calc(-1 * var(--glass-width-separator));
  }

  /* Forced colours: the selected tab is Highlight, the others ButtonText; the box is Canvas with a CanvasText outline. */
  @media (forced-colors: active) {
    /* No forced-color-adjust here: it is inherited, so the pane of the app would keep its own colours. */
    .box {
      background: Canvas;
      color: CanvasText;
      outline: var(--glass-width-separator) solid CanvasText;
      outline-offset: calc(-1 * var(--glass-width-separator));
    }
    .segment {
      color: ButtonText;
    }
    .segment.selected {
      color: HighlightText;
    }
    .segment.disabled {
      color: GrayText;
      opacity: 1;
    }
    .base .segment.disabled:hover:not(.selected) {
      text-decoration: none;
    }
    .segment:focus-visible,
    :host(:state(focus-ring-apple)) .segment:focus-visible {
      outline: var(--glass-width-focus-ring) solid CanvasText;
      outline-offset: calc(var(--glass-width-focus-ring) * -1);
      box-shadow: none;
    }
    .panel:focus-visible,
    :host(:state(focus-ring-apple)) .panel:focus-visible {
      outline: var(--glass-width-focus-ring) solid CanvasText;
      box-shadow: none;
    }
  }
`;
