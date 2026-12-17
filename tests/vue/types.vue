<!-- G26 TY1: checked by vue-tsc (`bun run --filter @hig-design/vue typecheck`), never run. Each `@ts-expect-error` is an
     error the generated types must report; if the typing is lost the directive is unused and the check fails. -->
<script setup lang="ts">
import { ref } from 'vue';
import { GlassButton, GlassSwitch, GlassSwitchElement } from '../../packages/vue/src/index';

const on = ref(false);
const text = ref('no');
const sw = ref<InstanceType<typeof GlassSwitch> | null>(null);

function onChange(event: Event): void {
  // The handler parameter is an Event: this must compile.
  const type: string = event.type;
  void type;
}
// The element class is a value, usable with instanceof.
const isSwitch = (value: unknown): boolean => value instanceof GlassSwitchElement;
void isSwitch;
void sw;
</script>

<template>
  <!-- Typed: these compile. -->
  <GlassSwitch v-model="on" name="wifi" motion="none" :disabled="false" @change="onChange" />
  <GlassSwitch :default-checked="true" control-size="large" platform="ios" />
  <GlassButton type="submit" name="action" value="save" variant="glass">Save</GlassButton>
  <GlassButton><template #icon><span></span></template>Share</GlassButton>

  <!-- A wrong prop type is an error. -->
  <!-- @vue-expect-error -->
  <GlassSwitch name="wifi" :disabled="'yes'" />
  <!-- @vue-expect-error -->
  <GlassButton type="not-a-type" />
  <!-- A wrong v-model type is an error. -->
  <!-- @vue-expect-error -->
  <GlassSwitch v-model="text" />
  <!-- A slot the element does not have is an error. -->
  <GlassSwitch>
    <!-- @vue-expect-error -->
    <template #nope>x</template>
  </GlassSwitch>
  <GlassButton>
    <!-- @vue-expect-error -->
    <template #nope>x</template>
  </GlassButton>
  <!-- A handler with the wrong parameter type is an error. -->
  <!-- @vue-expect-error -->
  <GlassSwitch @change="(event: number) => event" />
</template>
