// Storybook only. Never import this from `packages/*/src`.
// A keyboard accessory in a frame with a drawn keyboard: no browser opens an on-screen keyboard for a picture.
import { css, type CSSResultGroup, type PropertyValues } from 'lit';
import { GlassKeyboardAccessory } from '../../packages/core/src/components/keyboard-accessory/keyboard-accessory';
import type { KeyboardOpenView } from '../../packages/core/src/layout/keyboard-inset';
import { BAND_BACKGROUND } from '../glass-page';

/** The size of the frame and of the keyboard drawn at its bottom. */
export const FRAME_HEIGHT = 240;
export const KEYBOARD_HEIGHT = 120;

/** The fake window of a frame: the keyboard covers its bottom. */
const FRAME_VIEW: KeyboardOpenView = {
  innerHeight: FRAME_HEIGHT,
  get visualViewport() {
    return Object.assign(new EventTarget(), { height: FRAME_HEIGHT - KEYBOARD_HEIGHT, offsetTop: 0 });
  },
};

/**
 * `glass-keyboard-accessory-preview`: the bar inside a frame instead of the top layer, always shown. The rest (the shadow DOM,
 * the glass, the place above the keyboard) is the component's own.
 *
 * @tagname glass-keyboard-accessory-preview
 */
export class GlassKeyboardAccessoryPreview extends GlassKeyboardAccessory {
  static override tagName = 'glass-keyboard-accessory-preview';

  static override styles: CSSResultGroup = [
    GlassKeyboardAccessory.styles,
    css`
      /* A closed popover is not drawn; here it is a plain box in the frame. */
      .bar {
        display: block;
        position: absolute;
      }
    `,
  ];

  /** The field of the frame stands in for the one with the focus: a page can focus only one. */
  protected override activeField(): Element | null {
    return this;
  }

  protected override get keyboardView(): KeyboardOpenView {
    return FRAME_VIEW;
  }

  protected override firstUpdated(changed: PropertyValues): void {
    super.firstUpdated(changed);
    // The top layer would take the bar out of its frame.
    this.renderRoot.querySelector<HTMLElement>('.bar')!.showPopover = () => {};
  }
}

/** A frame with a page (flat bands, so the glass shows), a keyboard and room for one bar. */
export function keyboardFrame(bar: HTMLElement, options: { name?: string; background?: string } = {}): HTMLElement {
  const cell = document.createElement('div');
  cell.setAttribute('style', 'display: grid; gap: 4px');
  if (options.name) {
    const name = document.createElement('span');
    name.textContent = options.name;
    cell.append(name);
  }
  const frame = document.createElement('div');
  frame.setAttribute('style', `position: relative; inline-size: 340px; block-size: ${FRAME_HEIGHT}px; overflow: hidden; ${options.background ?? BAND_BACKGROUND}`);
  const keyboard = document.createElement('div');
  keyboard.setAttribute('aria-hidden', 'true');
  keyboard.setAttribute('style', `position: absolute; inset: auto 0 0; block-size: ${KEYBOARD_HEIGHT}px; background: light-dark(#d1d3d9, #2b2b2d)`);
  frame.append(keyboard, bar);
  cell.append(frame);
  return cell;
}
