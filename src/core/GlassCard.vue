<script setup lang="ts">
import GlassSurface from './GlassSurface.vue'
import type { GlassMode } from '../types'

withDefaults(
  defineProps<{
    mode?: GlassMode
    radius?: number
    padding?: string
    blur?: string
    saturate?: string | number
    tint?: string
    interactive?: boolean
    overLight?: boolean
    mouseContainer?: HTMLElement | null
  }>(),
  { mode: 'standard' },
)
</script>

<template>
  <GlassSurface
    class="gd-card"
    v-bind="$attrs"
    :mode="mode"
    :radius="radius"
    :padding="padding"
    :blur="blur"
    :saturate="saturate"
    :tint="tint"
    :interactive="interactive"
    :over-light="overLight"
    :mouse-container="mouseContainer"
  >
    <slot />
  </GlassSurface>
</template>
