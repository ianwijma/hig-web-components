<script setup lang="ts">
import { ref } from 'vue';
import { tablerShoppingCart } from '../../../packages/core/src/icons/tabler.generated';
import { GlassButton, GlassSwitch, GlassTablerIcon } from '../../../packages/vue/src/index';

const on = ref(true);
</script>

<template>
  <form>
    <GlassSwitch v-model="on" name="wifi" motion="none" />
    <GlassTablerIcon :icon="tablerShoppingCart" />
    <GlassButton name="action" value="save">Save</GlassButton>
  </form>
</template>
