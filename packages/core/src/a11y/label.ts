import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { devWarn } from '../config/dev';
import { type GlassAriaElementProperty, setAriaElements } from './aria';

const OBSERVED_HOST_ATTRIBUTES = ['aria-label', 'aria-labelledby', 'aria-describedby', 'aria-invalid', 'id'];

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

/** Clears a property of the control: the element list and the content attribute (reflection may leave `""`). */
function clearElements(control: Element, property: GlassAriaElementProperty, attr: string): void {
  setAriaElements(control, property, null);
  control.removeAttribute(attr);
}

/**
 * For a component that syncs `aria-invalid` on its inner control from its own validity: writes `"true"` while invalid.
 * Otherwise the control gets the `aria-invalid` of the host (a form row may hold the field invalid), or none.
 */
export function syncAriaInvalid(host: Element, control: Element, invalid: boolean): void {
  const value = invalid ? 'true' : host.getAttribute('aria-invalid');
  if (value === null) control.removeAttribute('aria-invalid');
  else control.setAttribute('aria-invalid', value);
}

/** Warns in dev builds when a control handed to the helper has own naming or description ARIA. */
function warnOwnAria(control: Element): void {
  const own: [string, boolean][] = [
    ['aria-label', control.hasAttribute('aria-label')],
    ['aria-labelledby', control.hasAttribute('aria-labelledby') || (control as Element & { ariaLabelledByElements?: unknown }).ariaLabelledByElements != null],
    ['aria-describedby', control.hasAttribute('aria-describedby') || (control as Element & { ariaDescribedByElements?: unknown }).ariaDescribedByElements != null],
  ];
  for (const [property, present] of own) {
    if (present) {
      devWarn(
        `wireLabel: <${control.localName}> has its own ${property}. The helper owns it and replaces it with the value of the host. Put own defaults on the host.`,
      );
    }
  }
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
 *    that has `labels` (see `FormOwnerMixin`) takes its label elements from `host.labels`, which the
 *    browser keeps current; the order and the precedence are the same.
 * 4. The optional `fallback` (a function that returns the component's own name, or null): it becomes the
 *    `aria-label` of the control when nothing above names it. Read on every update; the controller
 *    re-wires when its value changes.
 *
 * `aria-describedby` on the host is resolved and set the same way as the first source.
 *
 * `aria-invalid` on the host (for example from a form row) is forwarded to the control, so the inner control reports the state.
 * Without it on the host nothing is written, and an `aria-invalid` the component sets itself stays. The helper takes back only
 * the value it forwarded. A component with its own validity passes `ownInvalid`: the control then follows {@link syncAriaInvalid}.
 *
 * The helper owns three properties of the control: `aria-label`, `aria-labelledby` (with
 * `ariaLabelledByElements`) and `aria-describedby` (with `ariaDescribedByElements`). On every update it
 * writes each one from the host only, or clears it when the host gives nothing. It never reads, saves or
 * restores a value of the control, and it never touches any other attribute. Unwiring clears the three
 * properties. Do not put your own `aria-label`, `aria-labelledby` or `aria-describedby` (attribute or
 * element reflection) on a wired control: put own defaults on the host, or on a control that is not wired.
 * In dev builds wiring such a control warns, and the value of the helper wins.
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
 *
 * `innerLabel` is optional: it returns a `<label>` inside the shadow root of the host (a checkbox's trailing text). It is
 * the last label of source 3, and is left out when a wrapping label already holds the host.
 */
export function wireLabel(host: HTMLElement, control: Element, options: GlassLabelOptions = {}): () => void {
  return wire(host, control, options).stop;
}

/**
 * Own name and description sources of a component, used only when the host gives none (G14 precedence first). A dialog
 * that renders its own title (an alert) names itself this way; host `aria-labelledby` and `aria-label` still win.
 */
export interface GlassLabelOptions {
  /** Elements that name the control when the host has no `aria-labelledby`, `aria-label` or label element. Read on every update. */
  fallbackLabel?: () => readonly Element[];
  /** Elements that describe the control when the host has no `aria-describedby`. Read on every update. */
  fallbackDescription?: () => readonly Element[];
  /** Plain-text name (for example the `label` of an icon button), used last when nothing else names the control. Read on every update. */
  fallbackName?: () => string | null;
  /**
   * Elements whose text is added after the name, whatever the name comes from (a pop-up button adds the selected value to the name of
   * the field, so the visible text is part of the name: WCAG 2.5.3). Empty or missing: the name is unchanged. A name that is only
   * text (`aria-label`, `fallbackName`) keeps being that text: the control names itself first (`aria-labelledby` to itself), then
   * the elements. Without any name nothing is added: the content of the control already is its name. Read on every update.
   */
  nameSuffix?: () => readonly Element[];
  /**
   * A `<label>` inside the shadow root of the host (a checkbox's trailing text). It is the last label of the host's own
   * labels, and is left out when a wrapping label already holds the host.
   */
  innerLabel?: () => Element | null | undefined;
  /**
   * Whether the component's own validity says invalid. The control then keeps `aria-invalid="true"` when the host drops
   * its `aria-invalid`. Read on every update of the wiring.
   */
  ownInvalid?: () => boolean;
}

/** A wiring: `stop` unwires, `update` reads the host and the fallbacks again. */
interface Wire {
  stop(): void;
  update(): void;
}

function wire(host: HTMLElement, control: Element, options: GlassLabelOptions): Wire {
  let scheduled = false;
  let stopped = false;
  let root: Node | undefined;
  /** True while the control carries an `aria-invalid` that this wiring forwarded from the host. */
  let forwardedInvalid = false;

  warnOwnAria(control);

  const wiring: Wiring = { host, update: (shared) => update(shared) };

  const update = (shared?: SharedIndex) => {
    scheduled = false;
    if (stopped) return;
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
      // An empty or whitespace-only aria-label counts as missing, like natively.
      nameText = host.getAttribute('aria-label');
      if (nameText !== null && nameText.trim() === '') nameText = null;
      if (nameText === null) {
        const own = (host.constructor as { formAssociated?: boolean }).formAssociated
          ? (host as HTMLElement & { labels?: NodeList }).labels
          : undefined;
        if (own) {
          // A form-associated host: the browser already knows its labels (`for` and wrapping), in document order.
          nameElements = [...own].filter((node): node is HTMLLabelElement => node.nodeType === Node.ELEMENT_NODE);
        } else {
          if (host.id) {
            const labels = shared?.root === current ? shared.labels : indexLabels(current);
            nameElements = [...(labels.get(host.id) ?? [])];
          }
          const wrapping = host.closest('label');
          if (wrapping && !nameElements.includes(wrapping)) nameElements.push(wrapping);
        }
        // The host's own label (in its shadow root, next to the control) is named last. A wrapping label already
        // holds the slotted text of the host, so it is left out then (no doubled name).
        const inner = options.innerLabel?.();
        if (inner && !nameElements.some((element) => element.contains(host))) nameElements.push(inner);
        // Last: the component's own source (a title it renders).
        if (nameElements.length === 0) nameElements = [...(options.fallbackLabel?.() ?? [])];
      }
    }
    const suffix = options.nameSuffix?.() ?? [];
    if (nameElements.length > 0) {
      control.removeAttribute('aria-label');
      setAriaElements(control, 'ariaLabelledByElements', [...nameElements, ...suffix]);
    } else if (nameText !== null) {
      control.setAttribute('aria-label', nameText);
      if (suffix.length > 0) setAriaElements(control, 'ariaLabelledByElements', [control, ...suffix]);
      else clearElements(control, 'ariaLabelledByElements', 'aria-labelledby');
    } else {
      // Nothing names the control from the host: the component's own name (for example the `label` of an icon button), if it has one.
      const own = options.fallbackName?.()?.trim();
      if (own) control.setAttribute('aria-label', own);
      else control.removeAttribute('aria-label');
      if (own && suffix.length > 0) setAriaElements(control, 'ariaLabelledByElements', [control, ...suffix]);
      else clearElements(control, 'ariaLabelledByElements', 'aria-labelledby');
    }
    let describing = byIds(current, host.getAttribute('aria-describedby'));
    if (describing.length === 0) describing = [...(options.fallbackDescription?.() ?? [])];
    if (describing.length > 0) setAriaElements(control, 'ariaDescribedByElements', describing);
    else clearElements(control, 'ariaDescribedByElements', 'aria-describedby');
    const invalid = host.getAttribute('aria-invalid');
    if (options.ownInvalid) {
      const own = options.ownInvalid();
      syncAriaInvalid(host, control, own);
      forwardedInvalid = !own && invalid !== null;
    } else if (invalid !== null) {
      control.setAttribute('aria-invalid', invalid);
      forwardedInvalid = true;
    } else if (forwardedInvalid) {
      control.removeAttribute('aria-invalid');
      forwardedInvalid = false;
    }
  };

  const hostObserver = new MutationObserver(() => {
    if (scheduled || stopped) return;
    scheduled = true;
    queueMicrotask(() => update());
  });
  hostObserver.observe(host, { attributes: true, attributeFilter: OBSERVED_HOST_ATTRIBUTES });

  update();

  return {
    update: () => update(),
    stop: () => {
      stopped = true;
      hostObserver.disconnect();
      if (root) detach(root, wiring);
      root = undefined;
      control.removeAttribute('aria-label');
      clearElements(control, 'ariaLabelledByElements', 'aria-labelledby');
      clearElements(control, 'ariaDescribedByElements', 'aria-describedby');
      if (forwardedInvalid) control.removeAttribute('aria-invalid');
      forwardedInvalid = false;
    },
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
 * See {@link wireLabel} for what is wired. With fallback sources (`options`) the wiring is read again after every update
 * of the host, so a title the component renders names the control as soon as it is there.
 */
export class GlassLabelController implements ReactiveController {
  #host: ReactiveControllerHost & HTMLElement;
  #control: () => Element | null | undefined;
  #options: GlassLabelOptions;
  #wired: Element | undefined;
  #wiring: Wire | undefined;

  constructor(host: ReactiveControllerHost & HTMLElement, control: () => Element | null | undefined, options: GlassLabelOptions = {}) {
    this.#host = host;
    this.#control = control;
    this.#options = options;
    host.addController(this);
  }

  /** Lit controller hook: wires the control when the host connects. */
  hostConnected(): void {
    this.#sync();
  }

  /** Lit controller hook: rewires the control after the host updates. */
  hostUpdated(): void {
    this.#sync();
  }

  /** Lit controller hook: unwires the control when the host disconnects. */
  hostDisconnected(): void {
    this.#wiring?.stop();
    this.#wiring = undefined;
    this.#wired = undefined;
  }

  #sync(): void {
    const control = this.#control() ?? undefined;
    if (control === this.#wired && (this.#wiring || !control)) {
      // The own sources are rendered by the host: they may have changed with this update.
      const own = this.#options;
      if (own.fallbackLabel || own.fallbackDescription || own.fallbackName || own.innerLabel) this.#wiring?.update();
      return;
    }
    this.#wiring?.stop();
    this.#wiring = undefined;
    this.#wired = control;
    if (control) this.#wiring = wire(this.#host, control, this.#options);
  }
}
