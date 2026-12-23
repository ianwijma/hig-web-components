<script setup lang="ts">
// A digit entry on a v-model and a keyboard accessory for it (S26).
import { GlassButton, GlassDigitEntry, GlassKeyboardAccessory } from '../../../packages/vue/src/index';
import { state } from './state';
</script>

<template>
  <GlassDigitEntry id="code" v-model="state.code" :length="4" secure aria-label="PIN" @change="state.events.push('change')" />
  <GlassKeyboardAccessory id="bar" html-for="code" label="PIN tools">
    <GlassButton slot="trailing">Done</GlassButton>
  </GlassKeyboardAccessory>
</template>
