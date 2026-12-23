<script setup lang="ts">
// A tree and a column view on one v-model (S17).
import { GlassColumnView, GlassTree, GlassTreeItem } from '../../../packages/vue/src/index';
import { state } from './state';

const items = [
  { id: 'docs', label: 'Docs', children: [{ id: 'notes', label: 'Notes' }] },
  { id: 'readme', label: 'Readme' },
];
</script>

<template>
  <GlassTree id="tree" v-model="state.file" aria-label="Tree" selection="single" @change="state.events.push('tree')">
    <GlassTreeItem value="docs" expanded>
      Docs
      <GlassTreeItem value="notes">Notes</GlassTreeItem>
    </GlassTreeItem>
    <GlassTreeItem value="readme">Readme</GlassTreeItem>
  </GlassTree>
  <GlassColumnView id="columns" v-model="state.file" label="Columns" :items="items" @change="state.events.push('columns')" />
</template>
