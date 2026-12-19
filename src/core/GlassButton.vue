<script setup lang="ts">
import GlassSurface from './GlassSurface.vue'
import type { GlassMode } from '../types'

withDefaults(
  defineProps<{
    mode?: GlassMode
    radius?: number
    blur?: string
    tint?: string
    disabled?: boolean
    overLight?: boolean
  }>(),
  { mode: 'standard', radius: 999 },
)
</script>

<template>
  <GlassSurface
    as="button"
    type="button"
    class="gd-button"
    interactive
    v-bind="$attrs"
    :mode="mode"
    :radius="radius"
    :blur="blur"
    :tint="tint"
    :over-light="overLight"
    :disabled="disabled"
    :style="{ '--gd-padding': '10px 22px' }"
  >
    <slot />
  </GlassSurface>
</template>
