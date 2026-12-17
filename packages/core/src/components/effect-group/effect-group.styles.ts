import { css } from 'lit';

/**
 * Styles of `glass-effect-group`. The group is a plain block: the app (or a component such as a toolbar) lays the members out.
 * It makes its own stacking context (`isolation`), so the merged glass can sit behind the members with `z-index: -1` and
 * still above whatever the group sits on. The shape surfaces never take a pointer event: a tap on the neck between two
 * members reaches the group (or what is behind it). `isolation` is no Backdrop Root, so the glass still blurs the page behind.
 */
export const effectGroupStyles = css`
  :host {
    display: block;
    position: relative;
    isolation: isolate;
  }
  :host([hidden]) {
    display: none;
  }
  /* The group measures the shapes in physical px from its top-left corner, so this box is left to right and top to bottom (its logical inset is then the physical one), also in RTL text. */
  .shapes {
    position: absolute;
    inset: 0;
    z-index: -1;
    pointer-events: none;
    direction: ltr;
    writing-mode: horizontal-tb;
  }
  .shapes > glass-surface {
    position: absolute;
    pointer-events: none;
  }
  .ghosts {
    display: none;
  }
`;
