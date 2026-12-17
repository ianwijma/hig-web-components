<script setup lang="ts">
import { GlassScrollView, GlassSeparator } from '../../../packages/vue/src/index';

const rows = Array.from({ length: 12 }, (_, index) => index);
</script>

<template>
  <GlassScrollView id="sv" aria-label="Inbox" edge-effect="hard" style="display: block; block-size: 100px">
    <div v-for="row in rows" :key="row" style="block-size: 30px">Row {{ row }}</div>
    <GlassSeparator inset="leading" />
  </GlassScrollView>
</template>
