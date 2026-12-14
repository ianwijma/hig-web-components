import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { type GlassAriaElementProperty, setAriaElements } from './aria';

const OBSERVED_HOST_ATTRIBUTES = ['aria-label', 'aria-labelledby', 'aria-describedby', 'id'];

/** The `<label>` elements of a root, by the id they point at (`for`), in document order. */
type LabelIndex = Map<string, HTMLLabelElement[]>;

/** A label index of one root, handed to the wirings of that root by the shared flush. */
interface SharedIndex {
  root: Node;
  labels: LabelIndex;
}

/** One `wireLabel` call, as the shared observer of its root sees it. */
interface Wiring {
  host: HTMLElement;
  update(shared?: SharedIndex): void;
}

/** The one observer of a root, and the wirings that depend on it. */
interface Registry {
  observer: MutationObserver;
  wirings: Set<Wiring>;
  scheduled: boolean;
}

/** One shared observer per root (document or shadow root), created on the first wiring and dropped with the last. */
let registryMap: Map<Node, Registry> | undefined;

/** The registries, created on first use so nothing runs at import. */
function registries(): Map<Node, Registry> {
  return (registryMap ??= new Map());
}

/** Resolves an id list in the tree of the host. */
function byIds(root: Node, list: string | null): Element[] {
  if (!list || !('getElementById' in root)) return [];
  const found: Element[] = [];
  for (const id of list.split(/\s+/)) {
    const element = id ? (root as Document | ShadowRoot).getElementById(id) : null;
    if (element) found.push(element);
  }
  return found;
}

/** Reads every `<label>` of a root once. */
function indexLabels(root: Node): LabelIndex {
  const index: LabelIndex = new Map();
  for (const label of (root as ParentNode).querySelectorAll('label')) {
    if (!label.htmlFor) continue;
    const list = index.get(label.htmlFor);
    if (list) list.push(label);
    else index.set(label.htmlFor, [label]);
  }
  return index;
}

/**
 * Whether an added or removed node can change a label: it is or holds a `<label>`, an element with an
 * `id` (a target of `aria-labelledby` or `aria-describedby`), or a wired host (it may have moved into or
 * out of a wrapping label). Text nodes and plain elements are ignored.
 */
function touches(node: Node, registry: Registry): boolean {
  if (node.nodeType !== Node.ELEMENT_NODE) return false;
  const element = node as Element;
  if (element.matches('label,[id]') || element.querySelector('label,[id]')) return true;
  for (const wiring of registry.wirings) if (element.contains(wiring.host)) return true;
  return false;
}

function flush(root: Node, registry: Registry): void {
  registry.scheduled = false;
  if (registries().get(root) !== registry) return;
  const shared: SharedIndex = { root, labels: indexLabels(root) };
  for (const wiring of [...registry.wirings]) wiring.update(shared);
}

function attach(root: Node, wiring: Wiring): void {
  let registry = registries().get(root);
  if (!registry) {
    const created: Registry = {
      observer: new MutationObserver((records) => {
        if (created.scheduled) return;
        const relevant = records.some(
          (record) =>
            record.type === 'attributes' ||
            [...record.addedNodes, ...record.removedNodes].some((node) => touches(node, created)),
        );
        if (!relevant) return;
        created.scheduled = true;
        queueMicrotask(() => flush(root, created));
      }),
      wirings: new Set(),
      scheduled: false,
    };
    // Text changes of a label need no observing: element reflection points at the label element itself.
    created.observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['id', 'for'] });
    registries().set(root, created);
    registry = created;
  }
  registry.wirings.add(wiring);
}

function detach(root: Node, wiring: Wiring): void {
  const registry = registries().get(root);
  if (!registry) return;
  registry.wirings.delete(wiring);
  if (registry.wirings.size > 0) return;
  registry.observer.disconnect();
  registries().delete(root);
}

/** What the helper wants on a property: text, elements, or nothing (suppresses the own value of the control). */
type Desired = { text: string } | { elements: readonly Element[] } | 'absent';

/**
 * A property of the control that the helper may own, tracked by its content attribute. While owned, the
 * attribute string from before is kept to restore.
 */
interface Slot {
  /** Takes the property (saving the attribute string first) and writes `desired`. */
  take(desired: Desired): void;
  /** Writes the saved attribute string back if the slot is owned. */
  release(): void;
  /** Called when the attribute changed: a change that is not the helper's own write is a new own value. */
  changed(): void;
}

function slot(control: Element, attr: string, property: GlassAriaElementProperty | null): Slot {
  let owned = false;
  let saved: string | null = null;
  let desired: Desired = 'absent';
  let expected: string | null = null;

  const apply = () => {
    if (desired === 'absent') control.removeAttribute(attr);
    else if ('text' in desired) control.setAttribute(attr, desired.text);
    else setAriaElements(control, property!, desired.elements);
    // Element reflection sets the attribute itself (maybe to an empty string): read it back.
    expected = control.getAttribute(attr);
  };
  const release = () => {
    if (!owned) return;
    owned = false;
    // Clear the reflected elements first, so the ids of the restored attribute are what counts.
    if (property) setAriaElements(control, property, null);
    if (saved === null) control.removeAttribute(attr);
    else control.setAttribute(attr, saved);
    saved = null;
  };
  return {
    take(next) {
      if (!owned) {
        saved = control.getAttribute(attr);
        owned = true;
      }
      desired = next;
      apply();
    },
    release,
    changed() {
      if (!owned) return;
      const now = control.getAttribute(attr);
      if (now === expected) return;
      saved = now;
      apply();
    },
  };
}

/**
 * Makes a control, usually a native element inside the shadow root of the host, take its accessible name
 * and description from the light DOM of the host.
 *
 * The name follows the native precedence, and only the winning source is applied to the control:
 *
 * 1. `aria-labelledby` on the host (when it resolves to at least one element), resolved in the tree of the
 *    host and set by element reflection, so it reaches across the shadow root.
 * 2. `aria-label` on the host, which becomes `aria-label` of the control.
 * 3. A `<label for="host-id">` and a wrapping `<label>`. A form-associated host (`static formAssociated`)
 *    skips them, because form association (G13) handles its labels.
 *
 * `aria-describedby` on the host is resolved and set the same way as the first source.
 *
 * The helper never clobbers the own ARIA of the control. Each property is tracked by its attribute
 * (`aria-label`, `aria-labelledby`, `aria-describedby`): when the helper first takes one, it saves the
 * attribute string, so ids that resolve later still work after the restore. Own changes of the attribute
 * while the helper's value is applied (for example a Lit binding) are tracked: the new own value is the
 * one restored, and the helper's value is applied again. While a host `aria-label` applies, the own
 * `aria-labelledby` of the control is suppressed, so it cannot outrank the host name. When the helper no
 * longer needs a property, and when it is unwired, the saved attribute is restored. A property it does
 * not own is never touched.
 *
 * It stays current: host attributes are observed per host, and the tree of the host is observed by one
 * shared observer per root (all wired hosts of a root share it). Only changes that can matter reach the
 * work: `id` or `for` attributes, added or removed labels or elements with an `id`. The work then runs
 * once per root and microtask, with one read of the labels. Returns a function that stops observing and
 * clears what was set on the control.
 *
 * The wiring is tied to the connection of the host: a moved host has a different tree, and the labels
 * and ids that were resolved are no longer right. Prefer {@link GlassLabelController}, which wires on
 * connect and unwires on disconnect, and re-wires when the control changes:
 *
 * ```ts
 * #label = new GlassLabelController(this, () => this.renderRoot.querySelector('button'));
 * ```
 *
 * When you call `wireLabel` yourself, wire in `connectedCallback` (after the first render: `await
 * this.updateComplete`) and call the returned function in `disconnectedCallback`. Never wire only in
 * `firstUpdated`: the host is unwired on disconnect and would stay unwired after a move.
 */
export function wireLabel(host: HTMLElement, control: Element): () => void {
  let scheduled = false;
  let stopped = false;
  let root: Node | undefined;

  const ariaLabel = slot(control, 'aria-label', null);
  const labelledBy = slot(control, 'aria-labelledby', 'ariaLabelledByElements');
  const describedBy = slot(control, 'aria-describedby', 'ariaDescribedByElements');
  const slots = [ariaLabel, labelledBy, describedBy];

  // Own changes while a value of the helper is applied (for example a Lit binding) become the value to restore.
  const controlObserver = new MutationObserver(() => {
    if (stopped) return;
    for (const owned of slots) owned.changed();
  });
  controlObserver.observe(control, { attributes: true, attributeFilter: ['aria-label', 'aria-labelledby', 'aria-describedby'] });
  // Handles own changes that are not delivered yet, so a release in the same task restores the newest value.
  const syncOwn = () => {
    if (controlObserver.takeRecords().length > 0) for (const owned of slots) owned.changed();
  };

  const wiring: Wiring = { host, update: (shared) => update(shared) };

  const update = (shared?: SharedIndex) => {
    scheduled = false;
    if (stopped) return;
    syncOwn();
    const current = host.getRootNode();
    if (current !== root) {
      if (root) detach(root, wiring);
      root = current;
      attach(current, wiring);
    }

    // Native precedence: aria-labelledby, then aria-label, then the label elements. Only the winner is applied.
    let nameElements: Element[] = byIds(current, host.getAttribute('aria-labelledby'));
    let nameText: string | null = null;
    if (nameElements.length === 0) {
      nameText = host.getAttribute('aria-label');
      if (nameText === null && !(host.constructor as { formAssociated?: boolean }).formAssociated) {
        if (host.id) {
          const labels = shared?.root === current ? shared.labels : indexLabels(current);
          nameElements = [...(labels.get(host.id) ?? [])];
        }
        const wrapping = host.closest('label');
        if (wrapping && !nameElements.includes(wrapping)) nameElements.push(wrapping);
      }
    }
    if (nameElements.length > 0) {
      labelledBy.take({ elements: nameElements });
      ariaLabel.release();
    } else if (nameText !== null) {
      // The own aria-labelledby of the control would outrank the host name, so it is suppressed.
      ariaLabel.take({ text: nameText });
      labelledBy.take('absent');
    } else {
      ariaLabel.release();
      labelledBy.release();
    }
    const describing = byIds(current, host.getAttribute('aria-describedby'));
    if (describing.length > 0) describedBy.take({ elements: describing });
    else describedBy.release();
  };

  const hostObserver = new MutationObserver(() => {
    if (scheduled || stopped) return;
    scheduled = true;
    queueMicrotask(() => update());
  });
  hostObserver.observe(host, { attributes: true, attributeFilter: OBSERVED_HOST_ATTRIBUTES });

  update();

  return () => {
    syncOwn();
    stopped = true;
    hostObserver.disconnect();
    controlObserver.disconnect();
    if (root) detach(root, wiring);
    root = undefined;
    for (const owned of slots) owned.release();
  };
}

/**
 * Lit controller that wires the label of its host to a control and keeps it wired. It wires on connect,
 * re-wires after a render when the control is a different element (or was missing), and unwires on
 * disconnect, so a host that is moved in the DOM keeps its accessible name.
 *
 * ```ts
 * #label = new GlassLabelController(this, () => this.renderRoot.querySelector('button'));
 * ```
 *
 * See {@link wireLabel} for what is wired.
 */
export class GlassLabelController implements ReactiveController {
  #host: ReactiveControllerHost & HTMLElement;
  #control: () => Element | null | undefined;
  #wired: Element | undefined;
  #unwire: (() => void) | undefined;

  constructor(host: ReactiveControllerHost & HTMLElement, control: () => Element | null | undefined) {
    this.#host = host;
    this.#control = control;
    host.addController(this);
  }

  hostConnected(): void {
    this.#sync();
  }

  hostUpdated(): void {
    this.#sync();
  }

  hostDisconnected(): void {
    this.#unwire?.();
    this.#unwire = undefined;
    this.#wired = undefined;
  }

  #sync(): void {
    const control = this.#control() ?? undefined;
    if (control === this.#wired && (this.#unwire || !control)) return;
    this.#unwire?.();
    this.#unwire = undefined;
    this.#wired = control;
    if (control) this.#unwire = wireLabel(this.#host, control);
  }
}
