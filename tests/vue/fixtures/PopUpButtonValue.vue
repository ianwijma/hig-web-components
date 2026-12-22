<script setup lang="ts">
import { GlassMenu, GlassMenuItem, GlassPopUpButton } from '../../../packages/vue/src/index';
import { state } from './state';

/** What `v-model` would do, with a count of the updates and a way to refuse them. */
function update(value: string): void {
  state.choiceEmits.push(value);
  if (!state.refuse) state.choice2 = value;
}

function submit(event: Event): void {
  state.submits.push(new URLSearchParams(new FormData(event.target as HTMLFormElement) as never).toString());
}
</script>

<template>
  <form id="f" @submit.prevent="submit">
    <GlassPopUpButton id="pop" v-model="state.choice" name="fruit" platform="ios" aria-label="Fruit">
      Fruit
      <GlassMenu slot="menu" id="m" label="Fruit" platform="ios">
        <GlassMenuItem id="ia" type="radio" value="a">Apple</GlassMenuItem>
        <GlassMenuItem id="ip" type="radio" value="p">Pear</GlassMenuItem>
        <GlassMenuItem id="iz" type="radio" value="z">Plum</GlassMenuItem>
      </GlassMenu>
    </GlassPopUpButton>
    <GlassPopUpButton id="pop2" :model-value="state.choice2" name="second" platform="ios" aria-label="Second" @update:model-value="update">
      Second
      <GlassMenu slot="menu" id="m2" label="Second" platform="ios">
        <GlassMenuItem id="ja" type="radio" value="a">Apple</GlassMenuItem>
        <GlassMenuItem id="jp" type="radio" value="p">Pear</GlassMenuItem>
      </GlassMenu>
    </GlassPopUpButton>
    <button id="native-reset" type="reset">Reset</button>
  </form>
</template>
