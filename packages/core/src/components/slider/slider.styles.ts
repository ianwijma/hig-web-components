import { css } from 'lit';

/**
 * Styles of `glass-slider`. Sizes come from the slider tokens (iOS and macOS, S23-b).
 *
 * The native range input is the hit area and is transparent. The track, the fill and the thumb are our own elements. The thumb
 * and the fill are placed by one number, `--_fraction` (0 at the minimum, 1 at the maximum), which the template sets from the
 * value, so they follow the input 1:1 with no animation. The thumb centre travels from half a thumb width to half a thumb width
 * short of the end, exactly like the native thumb, so a press on the thumb does not move it (Blink and WebKit; Firefox puts the
 * thumb under the pointer on every press). Positions are logical: right-to-left
 * (where the native input also runs backwards) needs no extra rule.
 *
 * Two motion channels grow the pressed thumb: `--glass-slider-grow` (the size, a movement) and `--glass-slider-fade` (white thumb
 * out, glass lens in). Both are read with a fallback, because the controller registers them on first use.
 */
export const sliderStyles = css`
  :host {
    --_thumb-width: var(--glass-size-slider-thumb-width);
    --_thumb-height: var(--glass-size-slider-thumb-height);
    --_grow-width: calc(var(--glass-size-slider-lens-width) - var(--_thumb-width));
    --_grow-height: calc(var(--glass-size-slider-lens-height) - var(--_thumb-height));
    /* Increase Contrast borders: four hairlines. */
    --_strong: calc(var(--glass-width-stroke) * 4);
    display: block;
    box-sizing: border-box;
    inline-size: 100%;
    min-inline-size: var(--glass-size-slider-min-width);
    -webkit-tap-highlight-color: transparent;
  }
  :host([hidden]) {
    display: none;
  }
  :host(:state(disabled)) {
    opacity: var(--glass-opacity-disabled);
  }
  /* The position is written by script after the first render (a style attribute would break a strict CSP). Until then a
     server-rendered thumb and fill would sit at the minimum and jump, so they wait (the state is set in updated()). */
  :host(:not(:state(ready))) :is(.thumb, .fill) {
    visibility: hidden;
  }

  /* The motion channels are written on .base, and read here, on the element that holds them. */
  .base {
    --_grow: clamp(0, var(--glass-slider-grow, 0), 1);
    --_fade: clamp(0, var(--glass-slider-fade, 0), 1);
    display: flex;
    align-items: center;
    gap: var(--glass-size-slider-symbol-gap);
    min-block-size: var(--glass-size-slider-lens-height);
  }
  /* The min and max symbols are slots. An empty slot takes no gap. */
  slot {
    display: contents;
  }

  .field {
    position: relative;
    flex: 1 1 0;
    min-inline-size: 0;
    align-self: stretch;
    min-block-size: var(--glass-size-slider-lens-height);
  }

  .track {
    position: absolute;
    inset-inline: 0;
    inset-block: 0;
    margin-block: auto;
    block-size: var(--glass-size-slider-track-height);
    border-radius: var(--glass-size-slider-track-radius);
    background: var(--glass-color-fill);
    overflow: hidden;
  }
  /* The fill runs from the minimum side to the middle of the thumb. */
  .fill {
    position: absolute;
    inset-block: 0;
    inset-inline-start: 0;
    inline-size: calc(var(--_thumb-width) / 2 + var(--_fraction, 0) * (100% - var(--_thumb-width)));
    background: var(--glass-color-accent);
  }

  /* The thumb is centred on its rest position and grows around its centre while pressed or dragged. */
  .thumb {
    position: absolute;
    inset-block: 0;
    margin-block: auto;
    inline-size: calc(var(--_thumb-width) + var(--_grow) * var(--_grow-width));
    block-size: calc(var(--_thumb-height) + var(--_grow) * var(--_grow-height));
    inset-inline-start: calc(
      var(--_fraction, 0) * (100% - var(--_thumb-width)) - var(--_grow) * var(--_grow-width) / 2
    );
    border-radius: var(--glass-radius-capsule);
    pointer-events: none;
  }
  /* Solid white at rest (S23-b). It fades out as the thumb becomes glass. */
  .knob {
    position: absolute;
    inset: 0;
    box-sizing: border-box;
    border-radius: inherit;
    background: white;
    box-shadow:
      0 calc(var(--glass-width-stroke) * 6) calc(var(--glass-width-stroke) * 13) color-mix(in srgb, black 12%, transparent),
      0 var(--glass-width-stroke) calc(var(--glass-width-stroke) * 4) color-mix(in srgb, black 12%, transparent);
    opacity: calc(1 - var(--_fade));
  }
  .lens {
    position: absolute;
    inset: 0;
    display: block;
    opacity: var(--_fade);
  }

  /* The native input: transparent, over the whole field. It takes pointer, touch, focus and label clicks. */
  .control {
    appearance: none;
    -webkit-appearance: none;
    position: absolute;
    inset-inline: 0;
    /* At least the hit target high (44 on touch, 28 with a mouse), centred on the field. The look keeps its height. */
    inset-block-start: calc((100% - max(100%, var(--glass-size-hit-target))) / 2);
    box-sizing: border-box;
    inline-size: 100%;
    block-size: max(100%, var(--glass-size-hit-target));
    margin: 0;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  :host(:state(disabled)) .control {
    cursor: default;
  }
  /* The native thumb has the size of ours and no look, so the hit area and the travel are the same. */
  /* The track is as high as the thumb, so the engine centres both in the input and the thumb needs no margin (a percentage
     margin would resolve against the width). */
  .control::-webkit-slider-runnable-track {
    appearance: none;
    -webkit-appearance: none;
    block-size: var(--_thumb-height);
    background: transparent;
    border: 0;
  }
  .control::-webkit-slider-thumb {
    appearance: none;
    -webkit-appearance: none;
    inline-size: var(--_thumb-width);
    block-size: var(--_thumb-height);
    margin: 0;
    background: transparent;
    border: 0;
    box-shadow: none;
  }
  .control::-moz-range-track {
    block-size: 100%;
    background: transparent;
    border: 0;
  }
  .control::-moz-range-progress {
    background: transparent;
  }
  .control::-moz-range-thumb {
    box-sizing: border-box;
    inline-size: var(--_thumb-width);
    block-size: var(--_thumb-height);
    background: transparent;
    border: 0;
  }
  /* The focus ring is the browser's (or the Apple ring of focusRingStyles) on the input box. */
  .control {
    border-radius: var(--glass-radius-capsule);
  }

  /* Increase Contrast: a border on the track and on the thumb. */
  :host(:state(more-contrast)) .track {
    box-shadow: inset 0 0 0 var(--_strong) var(--glass-color-label);
  }
  :host(:state(more-contrast)) .knob {
    border: var(--_strong) solid var(--glass-color-label);
  }

  /* Forced colours: system colours only. */
  @media (forced-colors: active) {
    .track,
    .fill,
    .knob {
      forced-color-adjust: none;
    }
    .track {
      background: ButtonFace;
      box-shadow: none;
      border: var(--_strong) solid CanvasText;
    }
    .fill {
      background: Highlight;
    }
    .knob {
      background: Canvas;
      border: var(--_strong) solid CanvasText;
      box-shadow: none;
    }
    /* Pressed: the thumb stays the solid Canvas knob with its CanvasText outline and grows with the thumb. The glass lens is not
       drawn, so no state loses the outline. */
    .knob {
      opacity: 1;
    }
    .lens {
      display: none;
    }
    :host(:state(disabled)) .track,
    :host(:state(disabled)) .knob {
      border-color: GrayText;
    }
    :host(:state(disabled)) .fill {
      background: GrayText;
    }
  }
`;
