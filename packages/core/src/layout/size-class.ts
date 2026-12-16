import { css, unsafeCSS } from 'lit';

/** Size class of one axis. `compact` is a narrow or low container, `regular` a wide or high one. */
export type GlassSizeClass = 'compact' | 'regular';

/** Horizontal breakpoint in px: a container narrower than this is `compact`, this wide or wider is `regular` (D: G17-1). */
export const SIZE_CLASS_BREAKPOINT_HORIZONTAL = 640;

/** Vertical breakpoint in px: a container lower than this is `compact`, this high or higher is `regular` (D: G17-2). */
export const SIZE_CLASS_BREAKPOINT_VERTICAL = 480;

/** Container name an app gives to the element that sets the size class of everything inside it. */
export const SIZE_CLASS_CONTAINER = 'glass-layout';

/** Custom property that holds the horizontal size class (`compact` or `regular`) on every glass element. */
export const SIZE_CLASS_PROPERTY_HORIZONTAL = '--glass-size-class-horizontal';

/** Custom property that holds the vertical size class (`compact` or `regular`) on every glass element. */
export const SIZE_CLASS_PROPERTY_VERTICAL = '--glass-size-class-vertical';

/** Attribute of the sentinel element inside the shadow root of every glass element (see {@link sizeClassStyles}). */
export const SIZE_CLASS_SENTINEL_ATTRIBUTE = 'data-glass-size-class';

/**
 * `transition` list that makes the browser tell a glass element when a size class changed.
 * Both properties switch at once (`step-start`), and the native `transitionrun` event fires.
 * No ResizeObserver and no measuring in JS.
 */
const SIZE_CLASS_TRANSITION = `${SIZE_CLASS_PROPERTY_HORIZONTAL} 1ms step-start allow-discrete, ${SIZE_CLASS_PROPERTY_VERTICAL} 1ms step-start allow-discrete`;

/**
 * Name of the animation on the sentinel. A transition does not start on an element that was not rendered
 * (`display: none`, a closed `<dialog>`: no before-change style), but an animation starts whenever the
 * element starts being rendered. Its `animationstart` event is the signal to read the size class again.
 * It animates an unused custom property, so nothing changes visually.
 */
export const SIZE_CLASS_ANIMATION = 'glass-size-class-render';

const H = unsafeCSS(SIZE_CLASS_PROPERTY_HORIZONTAL);
const V = unsafeCSS(SIZE_CLASS_PROPERTY_VERTICAL);
const W = unsafeCSS(SIZE_CLASS_BREAKPOINT_HORIZONTAL);
const HT = unsafeCSS(SIZE_CLASS_BREAKPOINT_VERTICAL);
const NAME = unsafeCSS(SIZE_CLASS_CONTAINER);

/**
 * Size class styles of every glass element (D: G17-1, G17-2).
 *
 * Two separate values, `--glass-size-class-horizontal` and `--glass-size-class-vertical`,
 * each `compact` or `regular`. Without a container they follow the viewport (width 640px,
 * height 480px). A container wins over the viewport.
 *
 * Opt in on any ancestor with the container name `glass-layout`:
 * - `container: glass-layout / inline-size` sets the horizontal class from its width. The vertical class keeps following the viewport height.
 * - `container: glass-layout / size` sets both. It needs a height that does not depend on its content.
 *
 * The change signal (`transitionrun`) comes from a sentinel element inside the shadow root, not
 * from `:host`, so page CSS (a `transition` on the tag) cannot switch it off. The sentinel
 * inherits the two custom properties, has no box and is not visible. A second signal,
 * `animationstart` of a 1ms animation on the sentinel's `::before`, fires when the element starts being rendered
 * again (shown after `display: none`, a dialog opened), where no transition can start.
 *
 * Known limit: an element inside a `content-visibility: hidden` subtree keeps its last size class
 * states when the subtree is shown again, until the size class changes; read
 * `horizontalSizeClass`/`verticalSizeClass` for the live value. (No native signal exists for
 * `hidden`: `contentvisibilityautostatechange` covers only `auto`, and no animation restarts.)
 */
export const sizeClassStyles = css`
  :host {
    ${H}: compact;
    ${V}: compact;
  }
  [${unsafeCSS(SIZE_CLASS_SENTINEL_ATTRIBUTE)}] {
    display: contents;
    transition: ${unsafeCSS(SIZE_CLASS_TRANSITION)};
  }
  /* The animation sits on a pseudo-element with a box: Firefox does not restart an animation on a
     display: contents element when an ancestor is shown again. Absolute and 0 by 0, so it takes no
     space, not even in a flex or grid host. Its animationstart is dispatched on the sentinel. */
  [${unsafeCSS(SIZE_CLASS_SENTINEL_ATTRIBUTE)}]::before {
    content: '';
    position: absolute;
    inline-size: 0;
    block-size: 0;
    overflow: hidden;
    pointer-events: none;
    animation: ${unsafeCSS(SIZE_CLASS_ANIMATION)} 1ms step-start 1;
  }
  @keyframes ${unsafeCSS(SIZE_CLASS_ANIMATION)} {
    from {
      --glass-size-class-render: 0;
    }
    to {
      --glass-size-class-render: 1;
    }
  }
  @media (width >= ${W}px) {
    :host {
      ${H}: regular;
    }
  }
  @media (height >= ${HT}px) {
    :host {
      ${V}: regular;
    }
  }
  @container ${NAME} (inline-size < ${W}px) {
    :host {
      ${H}: compact;
    }
  }
  @container ${NAME} (inline-size >= ${W}px) {
    :host {
      ${H}: regular;
    }
  }
  @container ${NAME} (block-size < ${HT}px) {
    :host {
      ${V}: compact;
    }
  }
  @container ${NAME} (block-size >= ${HT}px) {
    :host {
      ${V}: regular;
    }
  }
`;

/** Reads the size classes of an element as the browser resolved them. Anything that is not `regular` is `compact`. */
export function readSizeClass(el: Element): { horizontal: GlassSizeClass; vertical: GlassSizeClass } {
  const style = getComputedStyle(el);
  const read = (name: string): GlassSizeClass => (style.getPropertyValue(name).trim() === 'regular' ? 'regular' : 'compact');
  return { horizontal: read(SIZE_CLASS_PROPERTY_HORIZONTAL), vertical: read(SIZE_CLASS_PROPERTY_VERTICAL) };
}
