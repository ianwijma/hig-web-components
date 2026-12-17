<script setup lang="ts">
import { ref } from 'vue';
import { tablerShoppingCart } from '../../../packages/core/src/icons/tabler.generated';
import { GlassBackdrop, GlassButton, GlassSwitch, GlassTablerIcon } from '../../../packages/vue/src/index';

const on = ref(true);
const gradient = { type: 'linear', angle: 90, stops: [[0, 'red'], [1, 'blue']] } as const;
</script>

<template>
  <form>
    <GlassSwitch v-model="on" name="wifi" motion="none" :gestures="false" disabled class="extra" style="margin-left: 3px" />
    <GlassTablerIcon :icon="tablerShoppingCart" class="extra" style="color: red" />
    <GlassButton name="action" value="save" class="extra" style="margin-left: 3px">Save</GlassButton>
    <GlassBackdrop :gradient="gradient as never" />
  </form>
</template>
