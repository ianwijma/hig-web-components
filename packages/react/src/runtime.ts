'use client';
// The shared React logic of the generated wrappers (G25). It knows no component: `createWrapper` gets a
// small config per element (tag, element class, prop -> attribute maps, event names, form value) from
// scripts/wrappers/react.ts. Every rule here exists because of how React 19 treats custom elements, and is
// proved in tests/wrappers/react-*.test.ts:
//  - On the client React assigns a prop as a PROPERTY when `key in element`, otherwise it sets an ATTRIBUTE
//    (true becomes "", false or null removes it). So the element is defined before React sets its props.
//  - On the server (and in hydration) only primitives become attributes, named exactly as the key. So a
//    property with an attribute goes through that attribute key when its value is a primitive.
//  - Hydration does not set properties, so values only a property can carry (no attribute, or not a primitive)
//    are re-applied in a layout effect. It does not add `on*` listeners of custom elements either, so custom
//    events (`onGlassFoo`) are listened to by the wrapper itself. And an upgraded element writes to its own
//    host (`style`, ARIA), which React would report as a hydration mismatch: elements are defined after
//    hydration, not while React hydrates. One case remains: a Suspense boundary can hydrate after the tag was
//    defined for a sibling, so its still dehydrated hosts were upgraded and React may log a dev-only attribute
//    mismatch warning (the page ends correct; real mismatches, text included, stay checked and are recovered).
//  - Removing a prop makes React assign `undefined` (or remove the attribute): a property that was set gets
//    the default of a fresh element instead. `gestures={false}` is the attribute `off`: removing it would inherit "on".
//  - React does not revert a controlled custom element like it does for `<input>`, so the wrapper does.
// No module-level side effects: the generated `createWrapper` calls are annotated as pure.
import {
  createElement,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type FunctionComponent,
  type HTMLAttributes,
  type Ref,
} from 'react';
import { define, type GlassElementClass } from '@hig-design/core';

/** What a generated wrapper component needs to know about its element. */
export interface WrapperConfig {
  /** The tag, for example `glass-button`. */
  tag: string;
  /** The element class. It is defined (registered) before React sets any prop. */
  element: GlassElementClass;
  displayName: string;
  /** Writable property -> the key to use when its value is a primitive; `null`: the property has no attribute.
   *  The key is the attribute name, UPPERCASE when a different property has that name (`CHECKED`): React would
   *  assign such a key as a property, an upper-case key is not `in` the element and HTML lower-cases it. */
  properties: Record<string, string | null>;
  /** Attribute-only setting (camelCase prop) -> attribute key (same upper-case rule). */
  attributes: Record<string, string>;
  /** Attribute-only boolean settings that are on by default (`gestures`). No attribute means "inherit", which is
   *  on, so `false` is written as `off`. `true` is the empty attribute, `null` removes it. */
  offWhenFalse: readonly string[];
  /** Attributes printed when the app gave none (`popover`): the browser hides a popover from the first paint, so its
   *  content is not a flash of text before the element is upgraded. The app's own value wins. */
  serverAttributes?: Readonly<Record<string, string>>;
  /** Custom event prop (`onGlassFoo`) -> event name (`glass-foo`). */
  events: Record<string, string>;
  /** The form value control (`checked` of a switch), with the event after which a controlled value is enforced.
   *  `deferred`: the browser fires that event itself (`input` of a text field inside the element), so the
   *  enforcement waits a task; otherwise (`change`, which React handles synchronously) a microtask is enough. */
  value: { property: string; event: string; deferred: boolean } | null;
}

/** The React props whose events do not bubble (React's `nonDelegatedEvents` and `mediaEventTypes`, react-dom) -> the DOM
 *  event. React listens to them only on built-in tags, so on a custom element they never fire: the wrapper listens
 *  itself, for every wrapper, whether or not the element declares the event. `scroll` and `scrollend` are not here:
 *  React does attach those on a custom element. */
export const NON_DELEGATED_EVENTS = {
  onInvalid: 'invalid',
  onToggle: 'toggle',
  onBeforeToggle: 'beforetoggle',
  onClose: 'close',
  onCancel: 'cancel',
  onLoad: 'load',
  onError: 'error',
  onAbort: 'abort',
  onCanPlay: 'canplay',
  onCanPlayThrough: 'canplaythrough',
  onDurationChange: 'durationchange',
  onEmptied: 'emptied',
  onEncrypted: 'encrypted',
  onEnded: 'ended',
  onLoadedData: 'loadeddata',
  onLoadedMetadata: 'loadedmetadata',
  onLoadStart: 'loadstart',
  onPause: 'pause',
  onPlay: 'play',
  onPlaying: 'playing',
  onProgress: 'progress',
  onRateChange: 'ratechange',
  onResize: 'resize',
  onSeeked: 'seeked',
  onSeeking: 'seeking',
  onStalled: 'stalled',
  onSuspend: 'suspend',
  onTimeUpdate: 'timeupdate',
  onVolumeChange: 'volumechange',
  onWaiting: 'waiting',
} as const;

type NonDelegatedProp = keyof typeof NON_DELEGATED_EVENTS;

/** These props get the native DOM event (a `ToggleEvent` for the toggle events), not a React synthetic event. */
export type NonDelegatedHandlers = {
  [K in NonDelegatedProp]?: (event: (typeof NON_DELEGATED_EVENTS)[K] extends 'toggle' | 'beforetoggle' ? ToggleEvent : Event) => void;
};

/** The base of every generated props interface: the React HTML attributes without the keys the wrapper declares
 *  itself, plus the React 19 `ref` prop. `children` comes with the HTML attributes. The non-delegated event
 *  props are typed with the native event (see `NON_DELEGATED_EVENTS`). */
export type WrapperProps<El extends HTMLElement, Own extends PropertyKey = never> = Omit<HTMLAttributes<El>, Own | NonDelegatedProp> &
  NonDelegatedHandlers & {
    ref?: Ref<El>;
  };

type Bag = Record<string, unknown>;

const subscribeNever = (): (() => void) => () => {};
const isLive = (): boolean => true;
const isNotLive = (): boolean => false;
const isPrimitive = (v: unknown): boolean => v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';
const has = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);

/** The props React gets for the host element: properties and attribute-only settings under the key that
 *  works on client, server and hydration. Everything else (children, className, aria-*, onClick...) passes. */
function hostProps(config: WrapperConfig, props: Bag, wasSet: ReadonlySet<string>, defaultOf: (key: string) => unknown): Bag {
  const out: Bag = {};
  const keys = new Set(Object.keys(props));
  for (const key of wasSet) keys.add(key);
  for (const key of keys) {
    let value = props[key];
    if (key === 'ref') continue;
    if (value === undefined) {
      if (!wasSet.has(key)) continue;
      value = defaultOf(key); // removed: the element's own default, not `undefined`
      if (value === undefined) continue;
    }
    if (has(config.properties, key)) {
      const attribute = config.properties[key];
      out[attribute != null && isPrimitive(value) ? attribute : key] = value;
    } else if (has(config.attributes, key)) {
      out[config.attributes[key]!] = value === false && config.offWhenFalse.includes(key) ? 'off' : value;
    } else if (!has(config.events, key) && !has(NON_DELEGATED_EVENTS, key)) out[key] = value; // event props of the wrapper are not for React (see Wrapper)
  }
  for (const [name, value] of Object.entries(config.serverAttributes ?? {})) if (!has(out, name)) out[name] = value;
  return out;
}

/** Merges the ref of the app (object, callback, or a callback that returns a cleanup, React 19) with ours. */
function useMergedRef<El>(own: { current: El | null }, ref: Ref<El> | undefined): (node: El | null) => () => void {
  return useCallback(
    (node: El | null) => {
      own.current = node;
      let cleanup: unknown;
      if (typeof ref === 'function') cleanup = ref(node);
      else if (ref) ref.current = node;
      return () => {
        own.current = null;
        if (typeof cleanup === 'function') cleanup();
        else if (typeof ref === 'function') ref(null);
        else if (ref) ref.current = null;
      };
    },
    [own, ref],
  );
}

/** Makes the component of one element. Define it as `export const X = /* @__PURE__ *\/ createWrapper(...)`. */
export function createWrapper<El extends HTMLElement, P extends { ref?: Ref<El> }>(config: WrapperConfig): FunctionComponent<P> {
  /** property -> its default, read from a fresh element once. */
  const defaults = new Map<string, unknown>();
  function Wrapper(props: P) {
    // Define before React creates the element and sets props: an undefined element has no properties, so
    // `key in element` is false and React would write attributes. Idempotent, so StrictMode is fine.
    // `live` is false on the server and during hydration (React uses the server snapshot then), true in every
    // client render. While React hydrates the elements stay undefined: an upgraded element writes to its own
    // host (a `style` variable, ARIA attributes), which React would report as a mismatch with the server HTML.
    // They are defined in the render right after hydration instead.
    // On the server `live` is what keeps elements unregistered: Lit installs a `customElements` shim there, so
    // checking `customElements` alone would register them.
    const live = useSyncExternalStore(subscribeNever, isLive, isNotLive);
    if (live && typeof customElements !== 'undefined') define(config.element);
    const bag = props as Bag;
    const own = useRef<El | null>(null);
    const setRef = useMergedRef(own, props.ref);

    // The properties that were ever given a value: removing one passes the element's own default instead of
    // nothing (React would assign `undefined`, or remove the attribute, which is not "the default" for the element).
    const wasSet = useRef<Set<string>>(new Set());
    useLayoutEffect(() => {
      for (const key of Object.keys(config.properties)) if (bag[key] !== undefined) wasSet.current.add(key);
    });
    // The default of a property is what a fresh instance has: the CEM text is not enough (a constructor or a
    // subclass may set it). Only when the element is defined, which it is once `live`.
    const defaultOf = (key: string): unknown => {
      if (!live || typeof document === 'undefined' || !customElements.get(config.tag)) return undefined;
      if (!defaults.has(key)) defaults.set(key, (document.createElement(config.tag) as unknown as Bag)[key]);
      return defaults.get(key);
    };

    // Hydration does not assign properties: re-apply what only a property can carry. That is every value of a
    // property without an attribute (`checked`: the server wrote it as an attribute that means something else,
    // or nothing) and the non-primitive values of the others (`icon`, `under`).
    useLayoutEffect(() => {
      const el = own.current as unknown as Bag | null;
      if (!el || !live) return;
      for (const key of Object.keys(config.properties)) {
        const value = bag[key];
        const propertyOnly = config.properties[key] === null;
        if (value !== undefined && (propertyOnly || !isPrimitive(value)) && el[key] !== value) el[key] = value;
      }
    });

    // A controlled value is enforced like React does for `<input checked>`: after the event, once React has
    // committed the update the app made (if any), the property is set back to the prop when they differ.
    const control = config.value;
    const controlled = control !== null && bag[control.property] !== undefined;
    const latest = useRef(bag);
    useLayoutEffect(() => {
      latest.current = bag;
    });

    // Custom events (`onGlassFoo`) are listened to here, not through React: React attaches `on*` props of a
    // custom element when it creates the element, but not when it hydrates one. The listeners are added once
    // and call the latest handler, so a new handler each render costs nothing.
    useLayoutEffect(() => {
      const el = own.current as unknown as EventTarget | null;
      if (!el) return;
      const stops = Object.keys(config.events).map((prop) => {
        const name = config.events[prop]!;
        const listener = (event: Event) => {
          const handler = latest.current[prop];
          if (typeof handler === 'function') handler(event);
        };
        el.addEventListener(name, listener);
        return () => el.removeEventListener(name, listener);
      });
      return () => stops.forEach((stop) => stop());
    }, []);

    // The non-delegated events (`onInvalid`, `onToggle`, `onLoad`, media...) are never attached by React on a custom
    // element, so they are listened to here too, only for the props that have a handler. The listener is in the capture
    // phase: these events do not bubble, and React calls such a handler of a native parent also for the events of its
    // children (an <img> in a <div onLoad>), which a capture listener on the host sees as well, the host's own included.
    // The Capture variants (`onInvalidCapture`) stay React's: its root listener handles them, once.
    const present = Object.keys(NON_DELEGATED_EVENTS).filter((prop) => typeof bag[prop] === 'function').join(' ');
    useLayoutEffect(() => {
      const el = own.current as unknown as EventTarget | null;
      if (!el || !present) return;
      const stops = present.split(' ').map((prop) => {
        const name = NON_DELEGATED_EVENTS[prop as NonDelegatedProp];
        const listener = (event: Event) => {
          const handler = latest.current[prop];
          if (typeof handler === 'function') handler(event);
        };
        el.addEventListener(name, listener, true);
        return () => el.removeEventListener(name, listener, true);
      });
      return () => stops.forEach((stop) => stop());
    }, [present]);

    useEffect(() => {
      const el = own.current as unknown as (Bag & EventTarget) | null;
      if (!controlled || !control || !el) return;
      // When: `change` is fired by the element's own script, inside its click handler, and React handles it
      // synchronously there (it flushes the update of a discrete event before returning), so a microtask after this
      // listener already sees the committed prop, and the refused state is never painted (a task would let a frame
      // show it). `input` can be fired by the browser itself (the text field inside the element): a microtask
      // then runs right after this listener, before React's own listener on the root has seen the event, so the
      // app's handler would read the old value and its update would set the new one again. That one waits a task,
      // by which React has handled the event and committed what the handler set (the layout effect above already
      // keeps the property equal to the prop on every commit).
      const apply = () => {
        const want = latest.current[control.property];
        if (want !== undefined && el[control.property] !== want) el[control.property] = want;
      };
      const enforce = () => (control.deferred ? void setTimeout(apply) : queueMicrotask(apply));
      el.addEventListener(control.event, enforce);

      // `form.reset()` (or a reset button) makes the element go back to its default (`formResetCallback`), which is not
      // the app's value: a controlled value stays what the app says, so it is put back. The element gets no event for
      // a reset, so the `reset` event of the form is the signal. It is heard on the document in the capture phase, so the
      // form it is fired at is read when it happens (`el.form`: the element may have moved to another form since the
      // effect ran). A document is enough: `reset` does not cross a shadow root, so inside one the root is listened to too.
      // The reset itself happens after the event, and only when no handler cancelled it, so the check is made later:
      //  - a microtask is late enough for `form.reset()` (the event and the reset are inside the call),
      //  - but the reset button resets after the click handlers, which a microtask is not late enough for: a frame
      //    callback runs before the next paint, a timer covers a hidden page that has no frames.
      // All run `apply`, which does nothing when the element already has the value.
      const onReset = (event: Event) => {
        if (event.target !== el.form) return; // the form the element belongs to now
        const restore = () => {
          if (!event.defaultPrevented) apply();
        };
        queueMicrotask(restore);
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(restore);
        setTimeout(restore);
      };
      const node = el as unknown as Node;
      const root = node.getRootNode();
      const listening: EventTarget[] = [node.ownerDocument!];
      if (root !== node.ownerDocument && 'host' in root) listening.push(root);
      for (const target of listening) target.addEventListener('reset', onReset, true);
      return () => {
        el.removeEventListener(control.event, enforce);
        for (const target of listening) target.removeEventListener('reset', onReset, true);
      };
    }, [controlled, control]);

    // No `suppressHydrationWarning` here: it would also make React accept a wrong text child and keep the
    // server output (a real mismatch must be recovered by React). The known cost is in the README (Known limit).
    return createElement(config.tag, { ...hostProps(config, bag, wasSet.current, defaultOf), ref: setRef });
  }
  Wrapper.displayName = config.displayName;
  return Wrapper;
}
