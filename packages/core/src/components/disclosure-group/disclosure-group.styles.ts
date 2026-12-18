import { css } from 'lit';
import { GlassDisclosureBase } from '../../bases/disclosure-base';

/**
 * Styles of `glass-disclosure-group` (S18, by rule P19: SwiftUI `DisclosureGroup`). The summary is a row: the disclosure
 * triangle, then the label, in the body text style. The content is indented to start where the label starts: the width of
 * the triangle (the body font size, the box of an icon at scale medium) plus the gap token.
 */
export const disclosureGroupStyles = [
  GlassDisclosureBase.styles,
  css`
    :host {
      --_glass-disclosure-indent: calc(var(--glass-font-body-size) + var(--glass-space-disclosure-gap));
      color: var(--glass-color-label);
      font-size: var(--glass-font-body-size);
      line-height: var(--glass-font-body-line-height);
      font-weight: var(--glass-font-body-weight);
      letter-spacing: var(--glass-font-body-tracking);
    }
    [part='summary'] {
      gap: var(--glass-space-disclosure-gap);
      min-block-size: var(--glass-size-hit-target-min, 0);
      border-radius: var(--glass-radius-small);
    }
    glass-disclosure-triangle {
      flex: none;
      color: var(--glass-color-label-secondary);
    }
    .label {
      min-inline-size: 0;
    }
    [part='content'] {
      margin-inline-start: var(--_glass-disclosure-indent);
    }
    /* The gap sits on the inner wrapper, not on the animated box: the box is truly 0 high when closed. */
    .inner {
      padding-block-start: var(--glass-space-disclosure-content-gap);
    }
    /* Forced colours: text colours follow the system. */
    @media (forced-colors: active) {
      glass-disclosure-triangle {
        color: CanvasText;
      }
    }
  `,
];
