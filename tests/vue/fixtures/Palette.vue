<script setup lang="ts">
// A command palette (S31) whose app does the search: it reads `query` on `input` and renders the rows.
import { computed, ref } from 'vue';
import { GlassCommandPalette, GlassListRow, type GlassCommandPaletteElement } from '../../../packages/vue/src/index';
import { state } from './state';

const query = ref('');
const rows = computed(() => ['new', 'open', 'zoom'].filter((name) => name.includes(query.value)));
const onInput = (event: Event) => (query.value = (event.currentTarget as GlassCommandPaletteElement).query);
const onClose = (event: Event) => {
  state.events.push(`close:${(event.currentTarget as GlassCommandPaletteElement).returnValue}`);
  // The palette empties its own query without an event, as any change from code.
  query.value = '';
};
</script>

<template>
  <GlassCommandPalette id="palette" aria-label="Commands" filter="none" :loading="state.loading" empty-label="Nothing" @input="onInput" @close="onClose">
    <GlassListRow v-for="name in rows" :key="name" :value="name" :keywords="`k-${name}`" @click="state.clicks.push(name)">{{ name }}</GlassListRow>
  </GlassCommandPalette>
</template>
