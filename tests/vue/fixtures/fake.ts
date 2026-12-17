// A small form control that is not Glass: a string value (`value`) and an array value (`items`), both bound to
// v-model through `defineWrapper`, the way a generated wrapper would be. It lets the tests drive model rules that no
// Glass component has yet (`.trim`, `.number`, array values). Every write to a field is logged, so a test can tell
// "the wrapper wrote the value back" from "it left the element alone".
import type { SlotsType } from 'vue';
import { defineWrapper, type WrapperComponent } from '../../../packages/vue/src/runtime';

type Modifiers = Partial<Record<'trim' | 'number' | 'lazy', true>>;

export class FakeText extends HTMLElement {
  static tagName = 'fake-text';
  static formAssociated = true;
  writes: string[] = [];
  #value = '';
  get value(): string {
    return this.#value;
  }
  set value(next: unknown) {
    // Like a native control: writing what it already holds is inert, so only a change is logged.
    if (next !== this.#value) this.writes.push(next as string);
    this.#value = next as string;
  }
}

export class FakeList extends HTMLElement {
  static tagName = 'fake-list';
  static formAssociated = true;
  writes: string[][] = [];
  #items: string[] = [];
  /** A new array on every read, like an element that builds it from its children. */
  get items(): string[] {
    return [...this.#items];
  }
  set items(next: string[]) {
    const same = next.length === this.#items.length && next.every((item, i) => item === this.#items[i]);
    if (!same) this.writes.push([...next]);
    this.#items = [...next];
  }
}

export const FakeTextWrapper: WrapperComponent<{ modelValue?: unknown; modelModifiers?: Modifiers }, {}, SlotsType<{}>> = defineWrapper({
  name: 'FakeText',
  tag: 'fake-text',
  element: FakeText,
  props: {},
  attributes: {},
  properties: [],
  model: { field: 'value' },
  slots: [],
});

export const FakeListWrapper: WrapperComponent<{ modelValue?: string[]; modelModifiers?: Modifiers }, {}, SlotsType<{}>> = defineWrapper({
  name: 'FakeList',
  tag: 'fake-list',
  element: FakeList,
  props: {},
  attributes: {},
  properties: [],
  model: { field: 'items' },
  slots: [],
});
