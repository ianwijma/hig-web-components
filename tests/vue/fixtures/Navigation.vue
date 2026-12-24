<script setup lang="ts">
// A navigation stack whose path is app state: a push adds a name, `change` takes the path back from the stack (S33).
import { GlassNavBar, GlassNavStack } from '../../../packages/vue/src/index';
import { state } from './state';

function changed(event: Event): void {
  const stack = event.currentTarget as HTMLElement & { path: readonly string[] };
  if (event.target !== stack) return;
  state.events.push('change');
  state.path = [...stack.path];
}
</script>

<template>
  <GlassNavStack id="nav" :path="state.path" style="inline-size: 400px; block-size: 300px" @change="changed">
    <section v-for="name in state.path" :id="`s-${name}`" :key="name" :data-screen="name" :aria-label="name">
      <GlassNavBar :heading="name" large-title>
        <button slot="trailing" type="button" @click="state.path = [...state.path, 'mail']">Next</button>
      </GlassNavBar>
    </section>
  </GlassNavStack>
</template>
