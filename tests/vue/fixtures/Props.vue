<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { GlassBackdrop, GlassButton, GlassSwitch, GlassTablerIcon } from '../../../packages/vue/src/index';
import { state } from './state';

const sw = ref<InstanceType<typeof GlassSwitch> | null>(null);
// The test compares this with the element in the page.
onMounted(() => {
  (globalThis as unknown as { exposedEl: unknown }).exposedEl = sw.value?.el;
});
</script>

<template>
  <GlassSwitch
    id="sw"
    ref="sw"
    class="extra"
    style="margin-left: 3px"
    data-note="hello"
    motion="none"
    platform="ios"
    default-checked
    default-value="yes"
    control-size="large"
    :gestures="state.gestures"
    :disabled="state.disabled"
  />
  <GlassButton id="btn" :loading="state.loading">Go</GlassButton>
  <GlassTablerIcon id="icon" :icon="state.icon" />
  <GlassBackdrop id="backdrop" :gradient="state.gradient as never" />
</template>
