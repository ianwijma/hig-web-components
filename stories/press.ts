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
 * Gives `element` keyboard focus with the focus-visible look, for a screenshot row of the focus ring.
 *
 * Pass the inner control (the shadow `<button>` or `<input>`), like `holdPress`. Only one element can hold focus per
 * page, so a story has one such row. It waits for the host's `updateComplete`, then calls
 * `focus({ focusVisible: true })` (engines without the option show `:focus-visible` for script focus after keyboard
 * use only, so there the row may show no ring).
 *
 * A page that holds focus would change where the first Tab goes (the visual keyboard run presses Tab from the start
 * of the page). So the first Tab key press releases the held focus: the control is blurred and the focus start point
 * moves to the start of the document, then the browser handles the key as it does on a fresh page.
 */
export async function holdFocus(element: HTMLElement): Promise<void> {
  await rendered(element);
  element.focus({ focusVisible: true } as FocusOptions);
  const release = (event: KeyboardEvent): void => {
    if (event.key !== 'Tab') return;
    document.removeEventListener('keydown', release, true);
    element.blur();
    // Chromium keeps the sequential focus start point at the blurred element. Focusing a throwaway node at the edge
    // of the document and removing it moves the start point there, so the key starts from the page edge, as on a
    // fresh page.
    const marker = document.createElement('span');
    marker.tabIndex = -1;
    // At the end for Shift+Tab: there it goes back to the last stop, which is where it goes on a fresh page.
    if (event.shiftKey) document.body.append(marker);
    else document.body.prepend(marker);
    marker.focus({ preventScroll: true });
    // Firefox starts from the selection of a text control it just left, so it is moved to the marker too.
    document.getSelection()?.setPosition(marker, 0);
    marker.remove();
  };
  document.addEventListener('keydown', release, true);
}

/**
 * Presses `element` and drags it `dx` px along x, and never releases, so `DragTracker` keeps the drag live for a
 * screenshot (a switch held half way). Pass the inner control, like `holdPress`. It sends a primary `pointerdown`
 * on `element`, then one `pointermove` that passes the slop (the tracker listens on the document). By default `dx` is
 * half the travel of the thumb, read from the `.ruler` element of the host (so it is half way for every size and
 * platform), but never less than the drag slop plus 1 px. The sign is physical (right is positive, also in
 * right-to-left text). A given `dx` must be more than the drag slop (10 px).
 */
export async function holdDrag(element: Element, dx?: number): Promise<void> {
  await rendered(element);
  const travel = (hostOf(element) as Element).shadowRoot?.querySelector('.ruler')?.getBoundingClientRect().width ?? 0;
  // The slop is 10 px: a smaller offset would not start the drag.
  const offset = dx ?? Math.max(travel / 2, 11);
  const box = element.getBoundingClientRect();
  const pointerId = nextPointerId++;
  const event = (type: string, at: number) =>
    new PointerEvent(type, {
      bubbles: true,
      composed: true,
      cancelable: true,
      pointerId,
      pointerType: 'mouse',
      isPrimary: true,
      button: 0,
      buttons: 1,
      clientX: box.left + box.width / 2 + at,
      clientY: box.top + box.height / 2,
    });
  element.dispatchEvent(event('pointerdown', 0));
  element.dispatchEvent(event('pointermove', offset));
}
