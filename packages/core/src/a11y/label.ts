import { setAriaElements } from './aria';

const OBSERVED_HOST_ATTRIBUTES = ['aria-label', 'aria-labelledby', 'aria-describedby', 'id'];

/** Resolves an id list in the tree of the host. */
function byIds(root: Document | ShadowRoot, list: string | null): Element[] {
  if (!list) return [];
  const found: Element[] = [];
  for (const id of list.split(/\s+/)) {
    const element = id ? root.getElementById(id) : null;
    if (element) found.push(element);
  }
  return found;
}

/**
 * Makes a control, usually a native element inside the shadow root of the host, take its accessible name
 * and description from the light DOM of the host:
 *
 * - `aria-label` on the host becomes `aria-label` of the control.
 * - `aria-labelledby` and `aria-describedby` on the host are resolved in the tree of the host and set
 *   by element reflection, so they reach across the shadow root.
 * - A `<label for="host-id">` and a wrapping `<label>` are added to the labels. A form-associated host
 *   (`static formAssociated`) skips them, because form association (G13) handles its labels.
 *
 * It stays current: host attributes and the tree of the host are observed, and the work runs once per
 * microtask. Returns a function that stops observing and clears what was set on the control.
 *
 * Call it from `connectedCallback` or `firstUpdated`, and call the returned function on disconnect:
 *
 * ```ts
 * #unwire?: () => void;
 * protected override firstUpdated() {
 *   this.#unwire = wireLabel(this, this.renderRoot.querySelector('button')!);
 * }
 * override disconnectedCallback() {
 *   this.#unwire?.();
 *   super.disconnectedCallback();
 * }
 * ```
 */
export function wireLabel(host: HTMLElement, control: Element): () => void {
  let scheduled = false;
  let stopped = false;
  let observedRoot: Node | undefined;
  let labelled = false;
  let described = false;

  const update = () => {
    scheduled = false;
    if (stopped) return;
    const root = host.getRootNode() as Document | ShadowRoot;
    if (root !== observedRoot) {
      observedRoot = root;
      observer.disconnect();
      observeHost();
      observer.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['id', 'for'] });
    }

    const label = host.getAttribute('aria-label');
    if (label === null) control.removeAttribute('aria-label');
    else control.ariaLabel = label;

    const labelledBy = byIds(root, host.getAttribute('aria-labelledby'));
    if (!(host.constructor as { formAssociated?: boolean }).formAssociated) {
      if (host.id) {
        for (const element of root.querySelectorAll('label')) {
          if (element.htmlFor === host.id && !labelledBy.includes(element)) labelledBy.push(element);
        }
      }
      const wrapping = host.closest('label');
      if (wrapping && !labelledBy.includes(wrapping)) labelledBy.push(wrapping);
    }
    setAriaElements(control, 'ariaLabelledByElements', labelledBy);
    labelled = labelledBy.length > 0;

    const describedBy = byIds(root, host.getAttribute('aria-describedby'));
    setAriaElements(control, 'ariaDescribedByElements', describedBy);
    described = describedBy.length > 0;
  };

  const schedule = () => {
    if (scheduled || stopped) return;
    scheduled = true;
    queueMicrotask(update);
  };

  const observer = new MutationObserver(schedule);
  const observeHost = () => observer.observe(host, { attributes: true, attributeFilter: OBSERVED_HOST_ATTRIBUTES });

  update();

  return () => {
    stopped = true;
    observer.disconnect();
    control.removeAttribute('aria-label');
    if (labelled) setAriaElements(control, 'ariaLabelledByElements', null);
    if (described) setAriaElements(control, 'ariaDescribedByElements', null);
    labelled = false;
    described = false;
  };
}
