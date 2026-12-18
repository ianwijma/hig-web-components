<script setup lang="ts">
import { GlassButton, GlassCheckbox, GlassRadio, GlassRadioGroup, GlassSwitch } from '../../../packages/vue/src/index';
import { state } from './state';

/** What `v-model` would do, with a count of the updates and a way to refuse them. */
function update(value: boolean): void {
  state.emits.push(value);
  if (!state.refuse) state.second = value;
}

function submit(event: Event): void {
  state.submits.push(new URLSearchParams(new FormData(event.target as HTMLFormElement) as never).toString());
}
</script>

<template>
  <form id="f" @submit.prevent="submit">
    <GlassSwitch id="sw" v-model="state.on" name="wifi" :default-checked="state.defaultChecked" />
    <GlassSwitch id="sw2" :model-value="state.second" name="two" @update:model-value="update" />
    <button id="native-reset" type="reset">Reset</button>
    <GlassButton id="glass-reset" type="reset">Reset</GlassButton>
  </form>
  <GlassCheckbox id="cb" v-model="state.agree"><input id="nested" type="text" /></GlassCheckbox>
  <GlassRadioGroup id="rg" v-model="state.size" name="size" label="Size">
    <GlassRadio id="ra" value="a">A</GlassRadio>
    <GlassRadio id="rb" value="b">B</GlassRadio>
    <GlassRadio id="rc" value="c">C</GlassRadio>
  </GlassRadioGroup>
</template>
