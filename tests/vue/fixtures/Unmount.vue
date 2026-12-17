<script setup lang="ts">
import { GlassSwitch } from '../../../packages/vue/src/index';
import { state } from './state';

/** The app removes the component in the handler of its own update. */
function unmountOnUpdate(value: boolean): void {
  state.events.push(`a:${value}`);
  state.showA = false;
}

/** The app decides later (a server round trip): it takes the value after a while, or never. */
function lateUpdate(value: boolean): void {
  state.events.push(`b:${value}`);
  setTimeout(() => {
    if (state.acceptLater) state.b = value;
  }, 30);
}

/** The app has no value yet (null or undefined) and does not keep the update. */
function noModelUpdate(value: boolean): void {
  state.events.push(`c:${value}`);
}
</script>

<template>
  <GlassSwitch v-if="state.showA" id="a" :model-value="state.a" @update:model-value="unmountOnUpdate" />
  <GlassSwitch id="b" :model-value="state.b" @update:model-value="lateUpdate" />
  <GlassSwitch id="c" :model-value="state.c as never" @update:model-value="noModelUpdate" />
</template>
