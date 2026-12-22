<script setup lang="ts">
import { GlassAlert, GlassButton } from '../../../packages/vue/src/index';
</script>

<template>
  <GlassAlert id="alert" heading="Delete?" platform="ios">
    <GlassButton id="keep" button-role="cancel" value="keep">Cancel</GlassButton>
    <GlassButton id="delete" button-role="primary" value="delete">Delete</GlassButton>
  </GlassAlert>
</template>
