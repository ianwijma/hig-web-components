<script setup lang="ts">
// The wheel pickers (S27): two on one v-model, and one whose app refuses every change.
import { GlassCountdownPicker, GlassDateWheelPicker, GlassPicker } from '../../../packages/vue/src/index';
import { state } from './state';
</script>

<template>
  <GlassDateWheelPicker id="time" v-model="state.time" lang="nl-NL" aria-label="Time" mode="time" @change="state.events.push('time')" />
  <GlassCountdownPicker id="timer" v-model="state.time" lang="nl-NL" aria-label="Timer" @change="state.events.push('timer')" />
  <GlassPicker id="refused" model-value="b" aria-label="Refused" @update:model-value="(value) => state.events.push(`refused ${value}`)">
    <option value="a">A</option>
    <option value="b">B</option>
  </GlassPicker>
</template>
