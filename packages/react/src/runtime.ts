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
//    hydration, not while React hydrates, and while a host hydrates its attributes are not compared
//    (`suppressHydrationWarning`: a Suspense boundary can hydrate after the tag was defined for a sibling).
//  - Removing a prop makes React assign `undefined` (or remove the attribute): a prop that was set and has a
//    default gets the default instead. `gestures={false}` is the attribute `off`: removing it would inherit "on".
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
  /** Writable property -> its default, for the ones whose default is a plain literal. A prop that was set and is
   *  removed gets this value, so React never removes it: React would assign `undefined` to the property (or
   *  remove the attribute), which the element does not take as "the default". */
  defaults: Record<string, string | number | boolean | null>;
  /** Attribute-only setting (camelCase prop) -> attribute key (same upper-case rule). */
  attributes: Record<string, string>;
  /** Attribute-only boolean settings that are on by default (`gestures`). No attribute means "inherit", which is
   *  on, so `false` is written as `off`. `true` is the empty attribute, `null` removes it. */
  offWhenFalse: readonly string[];
  /** Custom event prop (`onGlassFoo`) -> event name (`glass-foo`). */
  events: Record<string, string>;
  /** The form value control (`checked` of a switch), with the event after which a controlled value is enforced. */
  value: { property: string; event: string } | null;
}

/** The base of every generated props interface: the React HTML attributes without the keys the wrapper declares
 *  itself, plus the React 19 `ref` prop. `children` comes with the HTML attributes. */
export type WrapperProps<El extends HTMLElement, Own extends PropertyKey = never> = Omit<HTMLAttributes<El>, Own> & {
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
function hostProps(config: WrapperConfig, props: Bag, wasSet: ReadonlySet<string>): Bag {
  const out: Bag = {};
  const keys = new Set(Object.keys(props));
  for (const key of wasSet) if (has(config.defaults, key)) keys.add(key);
  for (const key of keys) {
    let value = props[key];
    if (key === 'ref') continue;
    if (value === undefined) {
      if (!wasSet.has(key) || !has(config.defaults, key)) continue;
      value = config.defaults[key]; // removed: the default, not `undefined`
    }
    if (has(config.properties, key)) {
      const attribute = config.properties[key];
      out[attribute != null && isPrimitive(value) ? attribute : key] = value;
    } else if (has(config.attributes, key)) {
      out[config.attributes[key]!] = value === false && config.offWhenFalse.includes(key) ? 'off' : value;
    } else if (!has(config.events, key)) out[key] = value; // custom event props are not for React (see Wrapper)
  }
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

    // The props that were ever given a value, for `defaults`: removing one passes its default instead of nothing.
    const wasSet = useRef<Set<string>>(new Set());
    useLayoutEffect(() => {
      for (const key of Object.keys(config.defaults)) if (bag[key] !== undefined) wasSet.current.add(key);
    });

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

    useEffect(() => {
      const el = own.current as unknown as (Bag & EventTarget) | null;
      if (!controlled || !control || !el) return;
      // A task, not a microtask: when the browser fires the event itself (the `input` of a text field inside the
      // element) a microtask runs right after this listener, before React's own listener on the root has seen
      // the event, so the app's handler would read the old value and its update would set the new one again.
      // After a task React has handled the event and committed what the handler set (the layout effect above
      // already keeps the property equal to the prop on every commit).
      const enforce = () =>
        setTimeout(() => {
          const want = latest.current[control.property];
          if (want !== undefined && el[control.property] !== want) el[control.property] = want;
        });
      el.addEventListener(control.event, enforce);
      return () => el.removeEventListener(control.event, enforce);
    }, [controlled, control]);

    // While React hydrates the host (`live` is false), its attributes may differ from the server HTML without
    // being wrong: an element defined for a sibling already upgraded this one and wrote `variant`, `name`, ARIA...
    // (a Suspense boundary hydrates after the shell has defined the tag), and a property-only value can share
    // the attribute of another prop (`checked` and `defaultChecked`). Children are still checked.
    return createElement(config.tag, { ...hostProps(config, bag, wasSet.current), ...(live ? null : { suppressHydrationWarning: true }), ref: setRef });
  }
  Wrapper.displayName = config.displayName;
  return Wrapper;
}
