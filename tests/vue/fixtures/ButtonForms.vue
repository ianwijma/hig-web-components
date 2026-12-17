<script setup lang="ts">
import { GlassButton } from '../../../packages/vue/src/index';
import { state } from './state';

function submit(id: string, event: Event): void {
  state.submits.push(`${id}:${new URLSearchParams(new FormData(event.target as HTMLFormElement) as never).toString()}`);
}
</script>

<template>
  <form id="plain" @submit.prevent="submit('plain', $event)">
    <input name="q" value="a" />
    <GlassButton id="b-plain" name="action" value="save">Save</GlassButton>
  </form>
  <form id="ancestor" @submit.prevent="submit('ancestor', $event)">
    <div @click.prevent="state.clicks.push('ancestor')">
      <GlassButton id="b-ancestor">Ancestor</GlassButton>
    </div>
  </form>
  <form id="wrapper" @submit.prevent="submit('wrapper', $event)">
    <GlassButton id="b-wrapper" @click.prevent="state.clicks.push('wrapper')">Wrapper</GlassButton>
  </form>
</template>
