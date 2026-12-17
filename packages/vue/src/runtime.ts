// Runtime of the generated Vue wrappers (G26). Hand-written and generic: scripts/wrappers/vue.ts emits one
// `defineWrapper` call per component and nothing else needs per-component code.
// Rules (docs/plan/specs/G26-vue-wrappers.md sections 4-8):
//  - Attribute props are rendered with the `^attr` key (always an attribute, even before the element is upgraded),
//    property props with the `.prop` key (always a property). A plain key would depend on `key in el`.
//  - Native and custom events are not in `emits`, so listeners fall through to the element as real DOM listeners.
//    Only the model update is a Vue emit.
//  - Nothing here touches the DOM, `window` or `customElements` at module load (SSR-safe import). A component
//    registers its element when it is first set up in a browser, never on import.
import {
  type AllowedComponentProps,
  cloneVNode,
  Comment,
  type ComponentCustomProps,
  defineComponent,
  Fragment,
  h,
  nextTick,
  onBeforeUnmount,
  onMounted,
  type SlotsType,
  shallowRef,
  Text,
  type VNode,
  type VNodeProps,
} from 'vue';
import { define } from '@hig-design/core';
import { MODEL_PROP } from './model.js';

export { MODEL_PROP };

/** When the app does not accept a model change (value unchanged after the update event), flip the element back. */
export const REVERT_REFUSED_MODEL = true;

const MODEL_EVENT = `update:${MODEL_PROP}`;

export interface WrapperSpec {
  /** Component name, for devtools. */
  name: string;
  tag: string;
  /** The element class. The first component to be set up in a browser registers it with core's `define()`. */
  element: Parameters<typeof define>[0];
  /** Every non-model prop. `boolean: true` props use Vue's Boolean casting without the `false` default.
   *  `falseIsOff: true` marks a boolean that only exists as an attribute (a setting such as `gestures`, which
   *  defaults to on): `false` is written as `off`, since no attribute would mean the default. */
  props: Record<string, { boolean?: true; falseIsOff?: true }>;
  /** Prop name -> attribute name. These props are rendered as attributes. */
  attributes: Record<string, string>;
  /** Prop names rendered as properties (objects, arrays, functions, fields without an attribute). */
  properties: string[];
  /** Element property bound to v-model. */
  model?: { field: string };
  /** Slot names the element has. '' is the default slot. */
  slots: string[];
}

type Camelize<S extends string> = S extends `${infer A}-${infer B}` ? `${A}${Capitalize<Camelize<B>>}` : S;
/** `input` -> `onInput`, `glass-detent-change` -> `onGlassDetentChange`, `update:modelValue` -> `onUpdate:modelValue`. */
export type EventProps<E> = { [K in keyof E & string as `on${Capitalize<Camelize<K>>}`]?: E[K] };

/** The type of a generated component: typed props, event handler props, v-model and slots. */
export type WrapperComponent<P, E = {}, S extends SlotsType = SlotsType<{}>> = {
  new (...args: any[]): {
    $props: P & EventProps<E> & VNodeProps & AllowedComponentProps & ComponentCustomProps;
    $slots: S extends SlotsType<infer T> ? Readonly<T> : {};
    $el: HTMLElement;
    /** The custom element. `null` before mount. */
    el: HTMLElement | null;
  };
};

/** `true` -> '' (present), `false`/`null`/`undefined` -> no attribute (`false` -> `off` with `falseIsOff`),
 *  anything else -> its string. */
export function serialiseAttribute(value: unknown, falseIsOff = false): string | undefined {
  if (value === true) return '';
  if (value === false && falseIsOff) return 'off';
  if (value === undefined || value === null || value === false) return undefined;
  return String(value);
}

/** Flattens fragments (v-for, template groups) so slot children can be looked at one by one. */
function flatten(nodes: VNode[] | undefined): VNode[] {
  const out: VNode[] = [];
  for (const node of nodes ?? []) {
    if (node.type === Fragment && Array.isArray(node.children)) out.push(...flatten(node.children as VNode[]));
    else out.push(node);
  }
  return out;
}

/** Puts a vnode into the named slot of the element. Elements and components get a `slot` attribute (components
 *  pass it on to their root); text is wrapped in a span that does not take part in layout; comments are dropped. */
function intoNamedSlot(node: VNode, slot: string): VNode | null {
  if (node.type === Comment) return null;
  if (node.type === Text) return h('span', { slot, style: 'display: contents' }, [node]);
  return cloneVNode(node, { slot });
}

/*#__NO_SIDE_EFFECTS__*/
export function defineWrapper<P = unknown, E = {}, S extends SlotsType = SlotsType<{}>>(spec: WrapperSpec): WrapperComponent<P, E, S> {
  const model = spec.model;
  const props: Record<string, unknown> = {};
  for (const [name, p] of Object.entries(spec.props)) props[name] = p.boolean ? { type: Boolean, default: undefined } : { default: undefined };
  if (model) props[MODEL_PROP] = model.field === 'checked' ? { type: Boolean, default: undefined } : { default: undefined };

  return defineComponent({
    name: spec.name,
    props: props as Record<string, never>,
    emits: model ? [MODEL_EVENT] : [],
    setup(props, { slots, emit, expose }) {
      // Register before the element is created, so it is upgraded when it is made. Browser only: on the server
      // there is none (Lit's Node build leaves a `customElements` shim on the global, so `document` is the test),
      // and the markup is plain. `define()` does nothing if the app registered the element already.
      if (typeof document !== 'undefined' && typeof customElements !== 'undefined') define(spec.element);
      const el = shallowRef<HTMLElement | null>(null);
      expose({ el });
      const read = (): unknown => (el.value as unknown as Record<string, unknown> | null)?.[model!.field];
      const value = (): unknown => (props as Record<string, unknown>)[MODEL_PROP];

      // The value this task already reported: `input` and `change` of one toggle emit once, also when they
      // are dispatched back to back before the app has updated the model.
      const NONE = {};
      let reported: unknown = NONE;
      function commit(): void {
        const current = read();
        if (current === value() || current === reported) return;
        reported = current;
        emit(MODEL_EVENT, current as never);
        // The app may refuse or change the value in its handler. The element already shows the new one,
        // so put the app's value back once the app has had its update (no event, like a native control).
        void nextTick(() => {
          // The handler may have unmounted the component: the ref is null then and there is nothing to put back.
          const host = el.value as unknown as Record<string, unknown> | null;
          const wanted = value();
          // With no app value (null or undefined) nothing is put back, so the second event of the same toggle
          // (`change` after `input`, with this microtask in between) must still find what was reported.
          if (wanted == null) setTimeout(() => (reported = NONE), 0);
          else reported = NONE;
          if (REVERT_REFUSED_MODEL && host && wanted != null && host[model!.field] !== wanted) host[model!.field] = wanted;
        });
      }
      function onModelEvent(event: Event): void {
        if (event.target === el.value) commit();
      }

      // A form reset restores the element after the `reset` event, so look again a task later.
      let timer: ReturnType<typeof setTimeout> | undefined;
      function onReset(event: Event): void {
        const host = el.value as (HTMLElement & { form?: HTMLFormElement | null }) | null;
        if (!host || event.target !== (host.form ?? host.closest('form'))) return;
        clearTimeout(timer);
        timer = setTimeout(commit, 0);
      }
      onMounted(() => {
        if (model) document.addEventListener('reset', onReset, true);
      });
      onBeforeUnmount(() => {
        if (model) document.removeEventListener('reset', onReset, true);
        clearTimeout(timer);
      });

      return () => {
        // Vue's server renderer writes `^attr` as `attr` and leaves `.prop` out, so the same keys work on the
        // server (tests/vue/ssr.test.ts). The client sets the properties when it hydrates.
        const p = props as Record<string, unknown>;
        const out: Record<string, unknown> = { ref: el };
        for (const [prop, attribute] of Object.entries(spec.attributes)) {
          const serialised = serialiseAttribute(p[prop], spec.props[prop]?.falseIsOff === true);
          if (serialised !== undefined) out[`^${attribute}`] = serialised;
        }
        for (const prop of spec.properties) if (p[prop] !== undefined) out[`.${prop}`] = p[prop];
        if (model) {
          if (p[MODEL_PROP] != null) out[`.${model.field}`] = p[MODEL_PROP];
          out.onInput = onModelEvent;
          out.onChange = onModelEvent;
        }

        const children: VNode[] = [];
        for (const name of spec.slots) {
          const content = slots[name === '' ? 'default' : name]?.();
          if (name === '') {
            children.push(...(content ?? []));
          } else {
            for (const node of flatten(content)) {
              const placed = intoNamedSlot(node, name);
              if (placed) children.push(placed);
            }
          }
        }
        return h(spec.tag, out, children.length > 0 ? children : undefined);
      };
    },
  }) as unknown as WrapperComponent<P, E, S>;
}
