// Storybook only. Never import this from `packages/*/src`.
// Holds a pressed or hovered look for a screenshot row, without public API for forced states.

/** Ids of the synthetic pointers. Far from the small ids real mouse, pen and touch pointers have, and never reused. */
let nextPointerId = 90000;

/** The element that owns the controllers: the host a component renders, for an element inside its shadow root. */
function hostOf(element: Element): Element {
  const root = element.getRootNode();
  return root instanceof ShadowRoot ? root.host : element;
}

/** Waits until the component around `element` has rendered, so the inner control exists. */
async function rendered(element: Element): Promise<void> {
  const host = hostOf(element) as Element & { updateComplete?: Promise<unknown> };
  await host.updateComplete;
}

/**
 * Presses `element` and never releases it, so `PressController` keeps its pressed state for a screenshot.
 *
 * Call it after the component has rendered, with the inner control (for example the shadow `<button>`), because
 * the controller listens on the host and the event must start inside it. It dispatches a primary
 * `pointerdown` (button 0, at the centre of `element`) and no `pointerup`. The pointer id is unique, so a real
 * pointer moving over the page does not release it. It waits for the host's `updateComplete` first.
 *
 * @example
 * const button = document.createElement('glass-button');
 * root.append(button);
 * void holdPress(button.shadowRoot!.querySelector('button')!);
 */
export async function holdPress(element: Element): Promise<void> {
  await rendered(element);
  const box = element.getBoundingClientRect();
  element.dispatchEvent(
    new PointerEvent('pointerdown', {
      bubbles: true,
      composed: true,
      cancelable: true,
      pointerId: nextPointerId++,
      pointerType: 'mouse',
      isPrimary: true,
      button: 0,
      buttons: 1,
      clientX: box.left + box.width / 2,
      clientY: box.top + box.height / 2,
    }),
  );
}

/**
 * Hovers `host` and never leaves, so `HoverController` keeps its hovered state for a screenshot.
 *
 * Pass the host element (the component tag), because `HoverController` listens for `pointerenter` on the host
 * and that event does not bubble. It sends a mouse `pointerenter` with a unique pointer id and no `pointerleave`.
 * Hover is only held where the page can hover (`(hover: hover)`), like the real thing.
 */
export async function holdHover(host: Element): Promise<void> {
  await rendered(host);
  host.dispatchEvent(
    new PointerEvent('pointerenter', {
      bubbles: false,
      pointerId: nextPointerId++,
      pointerType: 'mouse',
      isPrimary: true,
    }),
  );
}

/**
 * Presses `element` and drags it `dx` px along x, and never releases, so `DragTracker` keeps the drag live for a
 * screenshot (a switch held half way). Pass the inner control, like `holdPress`. It sends a primary `pointerdown`
 * on `element`, then one `pointermove` that passes the slop (the tracker listens on the document). `dx` must be
 * more than the drag slop (10 px), and the sign is physical (right is positive, also in right-to-left text).
 */
export async function holdDrag(element: Element, dx: number): Promise<void> {
  await rendered(element);
  const box = element.getBoundingClientRect();
  const pointerId = nextPointerId++;
  const event = (type: string, offset: number) =>
    new PointerEvent(type, {
      bubbles: true,
      composed: true,
      cancelable: true,
      pointerId,
      pointerType: 'mouse',
      isPrimary: true,
      button: 0,
      buttons: 1,
      clientX: box.left + box.width / 2 + offset,
      clientY: box.top + box.height / 2,
    });
  element.dispatchEvent(event('pointerdown', 0));
  element.dispatchEvent(event('pointermove', dx));
}
