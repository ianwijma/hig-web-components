/**
 * Drag and drop between elements, with a keyboard alternative (D: P11).
 *
 * `DragAndDrop` is a coordinator for one group of sources and targets. It uses the native drag and drop
 * events (`dragstart`, `dragend`, `dragenter`, `dragover`, `dragleave`, `drop`) and adds callbacks, not
 * events of its own (D: P6). A keyboard user picks a source up with Space or Enter, moves to a target with
 * Tab and drops with Space or Enter; Escape cancels. Both ways end in the same `onDrop(DropData)` call.
 * Every step is announced through `announce()` (G14), with strings the app provides: the library ships no
 * UI text of its own.
 *
 * Native drag and drop is not one of the pointer gestures, so the `gestures` setting does not turn it off.
 * The helper has no motion of its own, so Reduce Motion has nothing to change here; a component that
 * animates a drop does that with its own motion map.
 *
 * The helper does not add `tabindex`. A source gets `draggable="true"`; sources and targets must be
 * focusable already (a button, a link, or an element with `tabindex="0"`) for the keyboard path to work.
 *
 * Importing this file does nothing (D: Q24).
 */
import { announce } from '../a11y/announce';

/** What a drop hands to a target. The same shape for a pointer drop and a keyboard drop. */
export interface DropData {
  /** The data types that were dragged. */
  readonly types: readonly string[];
  /** The data of a type, an empty string when there is none. */
  getData(type: string): string;
  /** The files that were dragged (from outside the page). Empty for a keyboard drop. */
  readonly files: readonly File[];
  /** `true` when the drop came from the keyboard. */
  readonly keyboard: boolean;
}

/** The announcements of a `DragAndDrop`. Required: the library ships no UI strings. Pass localised text. */
export interface DragAndDropMessages {
  /** After a source was picked up by keyboard. */
  pickedUp(source: string): string;
  /** After a keyboard drop. */
  dropped(source: string, target: string): string;
  /** After a pick up was cancelled. */
  cancelled(source: string): string;
  /** When a target does not accept the picked up source. Nothing is announced when omitted. */
  rejected?(source: string, target: string): string;
}

/** Options of `DragAndDrop.source`. */
export interface DragSourceOptions {
  /** The name announced for this source. */
  label: () => string;
  /** The data the drop receives, by type (`text/plain` and so on). Read at the start of the drag. */
  data: () => Record<string, string>;
  /** Native `effectAllowed` of the drag. The browser default when omitted. */
  effectAllowed?: DataTransfer['effectAllowed'];
  /** A drag or keyboard pick up started. */
  onStart?(keyboard: boolean): void;
  /** The drag ended. `dropped` is `true` when a target took it. */
  onEnd?(dropped: boolean, keyboard: boolean): void;
}

/** Options of `DragAndDrop.target`. */
export interface DropTargetOptions {
  /** The name announced for this target. */
  label: () => string;
  /**
   * Only the keyboard path: the helper adds no native drag listeners, so it neither accepts nor cancels a native drop. For an
   * element that handles the native events itself and lets the `drop` reach the app as it is. Default: false.
   */
  keyboardOnly?: boolean;
  /** Whether the target takes these data types. Default: all. */
  accept?(types: readonly string[]): boolean;
  /** Native `dropEffect` shown while over the target. */
  dropEffect?: DataTransfer['dropEffect'];
  /** A drag that the target accepts entered it (once, also with nested children). */
  onEnter?(): void;
  /** That drag left the target or was dropped. */
  onLeave?(): void;
  /** Something was dropped. */
  onDrop(data: DropData): void;
}

/** Options of the `DragAndDrop` constructor. */
export interface DragAndDropOptions {
  /** The announcements. */
  messages: DragAndDropMessages;
  /** Keys that pick up and drop. Default Space and Enter. */
  keys?: { pickUp?: string[] };
}

const DEFAULT_PICK_UP_KEYS = [' ', 'Enter'];

/** Drag events that a target took: the same event bubbles to the outer targets, which must leave it alone. */
let claimedEvents: WeakSet<Event> | undefined;
const claimed = (): WeakSet<Event> => (claimedEvents ??= new WeakSet());

/**
 * Coordinates native drag and drop and its keyboard alternative for a group of elements. Holds no
 * module-level state: every group makes its own instance and calls `disconnect()` when it is done.
 */
export class DragAndDrop {
  readonly #messages: DragAndDropMessages;
  readonly #pickUpKeys: readonly string[];
  readonly #sources = new Map<HTMLElement, DragSourceOptions>();
  readonly #targets = new Map<HTMLElement, DropTargetOptions>();
  readonly #cleanups = new Set<() => void>();
  /** Ends the native drag state of every target (depth and highlight). */
  readonly #resets = new Set<() => void>();
  #active: HTMLElement | null = null;
  /** Removes the Escape listener of the document, while a source is picked up. */
  #stopEscape: (() => void) | undefined;

  /** @param options - The announcements and the keys. */
  constructor(options: DragAndDropOptions) {
    this.#messages = options.messages;
    this.#pickUpKeys = options.keys?.pickUp ?? DEFAULT_PICK_UP_KEYS;
  }

  /** The source that was picked up by keyboard, `null` when none. */
  get active(): HTMLElement | null {
    return this.#active;
  }

  /**
   * Makes an element a drag source: sets `draggable="true"` and listens for the drag and the pick up keys.
   *
   * @returns A cleanup that removes the listeners and restores `draggable`.
   */
  source(element: HTMLElement, options: DragSourceOptions): () => void {
    const previous = element.getAttribute('draggable');
    element.setAttribute('draggable', 'true');
    this.#sources.set(element, options);
    const controller = new AbortController();
    const { signal } = controller;
    element.addEventListener(
      'dragstart',
      (event) => {
        if (this.#active) this.#cancel(false);
        const transfer = event.dataTransfer;
        if (transfer) {
          for (const [type, value] of Object.entries(options.data())) transfer.setData(type, value);
          if (options.effectAllowed) transfer.effectAllowed = options.effectAllowed;
        }
        options.onStart?.(false);
      },
      { signal },
    );
    element.addEventListener(
      'dragend',
      (event) => {
        // No `dragleave` comes when the element under the pointer was removed: end every highlight here.
        for (const reset of [...this.#resets]) reset();
        options.onEnd?.(event.dataTransfer ? event.dataTransfer.dropEffect !== 'none' : false, false);
      },
      { signal },
    );
    element.addEventListener(
      'keydown',
      (event) => {
        // A target listener on the same element may have used this key press to drop: it must not pick up again.
        if (event.target !== element || event.defaultPrevented) return;
        if (!this.#pickUpKeys.includes(event.key) || event.ctrlKey || event.metaKey || event.altKey) return;
        if (this.#active === element) return;
        // The element is a target too and something else is picked up: its target listener drops it here.
        if (this.#active && this.#targets.has(element)) return;
        event.preventDefault();
        this.pickUp(element);
      },
      { signal },
    );
    const cleanup = (): void => {
      if (!this.#cleanups.delete(cleanup)) return;
      controller.abort();
      if (this.#active === element) this.#cancel(false);
      this.#sources.delete(element);
      if (previous === null) element.removeAttribute('draggable');
      else element.setAttribute('draggable', previous);
    };
    this.#cleanups.add(cleanup);
    return cleanup;
  }

  /**
   * Makes an element a drop target for native drags and for the keyboard pick up.
   * The element needs to be focusable for the keyboard path; the helper does not add `tabindex`.
   *
   * @returns A cleanup that removes the listeners.
   */
  target(element: HTMLElement, options: DropTargetOptions): () => void {
    this.#targets.set(element, options);
    const controller = new AbortController();
    const { signal } = controller;
    let depth = 0;
    let entered = false;
    const accepts = (event: DragEvent): boolean => options.accept?.([...(event.dataTransfer?.types ?? [])]) ?? true;
    const leave = (): void => {
      depth = 0;
      if (!entered) return;
      entered = false;
      options.onLeave?.();
    };
    this.#resets.add(leave);
    element.addEventListener(
      'dragenter',
      (event) => {
        if (options.keyboardOnly || !accepts(event)) return;
        event.preventDefault();
        depth++;
        // A nested target took this event already: only the innermost target under the pointer is active.
        // The outer one ends its highlight now and starts it again when the pointer comes back.
        if (claimed().has(event)) {
          if (entered) {
            entered = false;
            options.onLeave?.();
          }
          return;
        }
        claimed().add(event);
        if (!entered) {
          entered = true;
          options.onEnter?.();
        }
      },
      { signal },
    );
    element.addEventListener(
      'dragover',
      (event) => {
        if (options.keyboardOnly || !accepts(event) || claimed().has(event)) return;
        claimed().add(event);
        event.preventDefault();
        if (options.dropEffect && event.dataTransfer) event.dataTransfer.dropEffect = options.dropEffect;
      },
      { signal },
    );
    element.addEventListener(
      'dragleave',
      () => {
        if (options.keyboardOnly || depth === 0) return;
        depth--;
        if (depth === 0) leave();
      },
      { signal },
    );
    element.addEventListener(
      'drop',
      (event) => {
        if (options.keyboardOnly) return;
        leave();
        // A nested target that took the drop has prevented the event already: only the innermost one gets it.
        if (event.defaultPrevented || !accepts(event)) return;
        event.preventDefault();
        const transfer = event.dataTransfer;
        options.onDrop({
          types: [...(transfer?.types ?? [])],
          getData: (type) => transfer?.getData(type) ?? '',
          files: [...(transfer?.files ?? [])],
          keyboard: false,
        });
      },
      { signal },
    );
    element.addEventListener(
      'keydown',
      (event) => {
        // The picked up source is a target too: it cannot be dropped on itself.
        if (event.target !== element || !this.#active || this.#active === element || event.defaultPrevented) return;
        if (!this.#pickUpKeys.includes(event.key) || event.ctrlKey || event.metaKey || event.altKey) return;
        event.preventDefault();
        this.drop(element);
      },
      { signal },
    );
    const cleanup = (): void => {
      if (!this.#cleanups.delete(cleanup)) return;
      controller.abort();
      leave();
      this.#resets.delete(leave);
      this.#targets.delete(element);
    };
    this.#cleanups.add(cleanup);
    return cleanup;
  }

  /** Picks a registered source up by keyboard. Another picked up source is cancelled first. */
  pickUp(source: HTMLElement): void {
    const options = this.#sources.get(source);
    if (!options || this.#active === source) return;
    if (this.#active) this.#cancel(false);
    this.#active = source;
    // Escape cancels wherever the focus is: a user may Tab away from the sources and targets.
    const owner = source.ownerDocument;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || !this.#active) return;
      event.preventDefault();
      this.cancel();
    };
    owner.addEventListener('keydown', onKey);
    this.#stopEscape = () => owner.removeEventListener('keydown', onKey);
    options.onStart?.(true);
    announce(this.#messages.pickedUp(options.label()));
  }

  /**
   * Drops the picked up source on a registered target.
   *
   * @returns `true` when the target took it. `false` when nothing is picked up, the target is unknown or
   * it does not accept the data; the source then stays picked up.
   */
  drop(target: HTMLElement): boolean {
    const source = this.#active;
    const targetOptions = this.#targets.get(target);
    const sourceOptions = source ? this.#sources.get(source) : undefined;
    if (!source || !targetOptions || !sourceOptions) return false;
    const data = sourceOptions.data();
    const types = Object.keys(data);
    if (targetOptions.accept && !targetOptions.accept(types)) {
      const rejected = this.#messages.rejected?.(sourceOptions.label(), targetOptions.label());
      if (rejected) announce(rejected);
      return false;
    }
    this.#clearActive();
    targetOptions.onDrop({ types, getData: (type) => data[type] ?? '', files: [], keyboard: true });
    sourceOptions.onEnd?.(true, true);
    announce(this.#messages.dropped(sourceOptions.label(), targetOptions.label()));
    return true;
  }

  /** Cancels a keyboard pick up, announces it and returns the focus to the source. Does nothing when nothing is picked up. */
  cancel(): void {
    this.#cancel(true);
  }

  #clearActive(): void {
    this.#active = null;
    this.#stopEscape?.();
    this.#stopEscape = undefined;
  }

  #cancel(refocus: boolean): void {
    const source = this.#active;
    if (!source) return;
    this.#clearActive();
    const options = this.#sources.get(source);
    if (!options) return;
    options.onEnd?.(false, true);
    announce(this.#messages.cancelled(options.label()));
    if (refocus) source.focus();
  }

  /** Removes every listener, restores `draggable` and cancels a pick up. */
  disconnect(): void {
    this.#cancel(false);
    for (const cleanup of [...this.#cleanups]) cleanup();
  }
}
