<script setup lang="ts">
import { computed } from 'vue';
import { FakeListWrapper as FakeList, FakeTextWrapper as FakeText } from './fake';
import { state } from './state';

/** A v-model the app owns: it records every update and can refuse them. */
const trimmed = computed({
  get: () => state.text,
  set: (value: string) => {
    state.textEmits.push(value);
    if (!state.refuse) state.text = value;
  },
});
const numbered = computed({
  get: () => state.num,
  set: (value: unknown) => {
    state.numEmits.push(value);
    state.num = value as number;
  },
});
const lazy = computed({
  get: () => state.lazy,
  set: (value: string) => {
    state.lazyEmits.push(value);
    state.lazy = value;
  },
});
const list = computed({
  get: () => state.list,
  set: (value: string[]) => {
    state.listEmits.push([...value]);
    if (!state.refuse) state.list = [...value];
  },
});
</script>

<template>
  <FakeText id="trim" v-model.trim="trimmed" />
  <FakeText id="number" v-model.number="numbered" />
  <FakeText id="lazy" v-model.lazy="lazy" />
  <FakeList id="list" v-model="list" />
</template>
