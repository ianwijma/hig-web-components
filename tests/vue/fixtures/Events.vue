<script setup lang="ts">
import { GlassSwitch } from '../../../packages/vue/src/index';
import { state } from './state';

function onClick(event: MouseEvent): void {
  state.events.push(`click:${event instanceof MouseEvent ? 'MouseEvent' : 'other'}`);
}
function onGlassTest(event: Event): void {
  state.events.push(`glass-test:${event.constructor.name}:${JSON.stringify((event as CustomEvent).detail)}`);
}
</script>

<template>
  <GlassSwitch id="sw" @click="onClick" @glass-test="onGlassTest" />
</template>
