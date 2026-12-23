<script setup lang="ts">
import { ref } from 'vue';
import { GlassActionSheet, GlassActivityView, GlassButton } from '../../../packages/vue/src/index';

const closes = ref(0);
const files = [new File(['a'], 'a.txt')];
</script>

<template>
  <output id="closes">{{ closes }}</output>
  <GlassActionSheet id="sheet" heading="Keep?" platform="ios" @close="closes++">
    <GlassButton id="save" value="save">Save</GlassButton>
  </GlassActionSheet>
  <GlassActivityView id="view" heading="Trip" share="apple" platform="ios" :files="files" @close="closes++" />
</template>
