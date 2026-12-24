<script setup lang="ts">
// A colour well and a colour picker on one v-model, a picker whose value the app never changes, and an image well (S30).
import { GlassColorPicker, GlassColorWell, GlassImageWell } from '../../../packages/vue/src/index';
import { state } from './state';

const strings = { grid: 'Raster' };
</script>

<template>
  <GlassColorWell id="well" v-model="state.tint" aria-label="Tint" @change="state.events.push('well')" />
  <GlassColorPicker id="picker" v-model="state.tint" aria-label="Picker" :strings="strings" @change="state.events.push('picker')" />
  <GlassColorPicker id="fixed" model-value="#112233" aria-label="Fixed" />
  <GlassImageWell id="photo" v-model="state.photo" aria-label="Photo" @change="state.events.push('photo')" />
</template>
