<script setup lang="ts">
import { GlassButton } from '../../../packages/vue/src/index';
</script>

<template>
  <GlassButton id="element-icon">
    Label
    <template #icon><svg id="ic" width="10" height="10" viewBox="0 0 10 10"></svg></template>
  </GlassButton>
  <GlassButton id="text-icon">
    Label
    <template #icon>star</template>
  </GlassButton>
</template>
