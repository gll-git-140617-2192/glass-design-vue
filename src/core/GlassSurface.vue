<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { buildFilterSvg } from '../engine/filter'
import { saturateVar } from '../tokens'
import { createGlassSurface, type GlassSurfaceHandle } from './surface'
import type { GlassMode } from '../types'

const props = withDefaults(
  defineProps<{
    as?: string
    mode?: GlassMode
    radius?: number
    padding?: string
    blur?: string
    saturate?: string | number
    tint?: string
    rim?: string
    elasticity?: number
    displacementScale?: number
    aberration?: number
    interactive?: boolean
    /** Heavy dark frost for light backdrops, as in the reference showcase. */
    overLight?: boolean
    mouseContainer?: HTMLElement | null
  }>(),
  {
    as: 'div',
    mode: 'standard',
    elasticity: 0.15,
    displacementScale: 70,
    aberration: 2,
    overLight: false,
  },
)

const root = ref<HTMLElement | null>(null)
const href = shallowRef('')
const tier = shallowRef(0)
const id = shallowRef('')
let handle: GlassSurfaceHandle | null = null

onMounted(() => {
  if (!root.value) return
  handle = createGlassSurface(root.value, {
    mode: props.mode,
    mouseContainer: props.mouseContainer ?? null,
    elasticity: props.elasticity,
    onHref: (next) => {
      href.value = next
    },
  })
  tier.value = handle.tier
  id.value = handle.id
})

watch(
  () => props.mode,
  (mode) => handle?.setMode(mode),
)

onBeforeUnmount(() => {
  handle?.destroy()
  handle = null
})

const inlineTokens = computed(() => {
  const vars: Record<string, string> = {}
  if (props.radius != null) vars['--gd-radius'] = `${props.radius}px`
  if (props.padding) vars['--gd-padding'] = props.padding
  if (props.blur) vars['--gd-blur'] = props.blur
  if (props.saturate != null) vars['--gd-saturate'] = saturateVar(props.saturate)
  if (props.tint) vars['--gd-tint'] = props.tint
  if (props.rim) vars['--gd-rim'] = props.rim
  return vars
})

const defs = computed(() =>
  tier.value === 1 && href.value
    ? buildFilterSvg({
        id: id.value,
        href: href.value,
        // A light backdrop washes the displacement out, so the reference halves it.
        scale: props.overLight ? props.displacementScale * 0.5 : props.displacementScale,
        aberration: props.aberration,
        mode: props.mode,
      })
    : '',
)

const refract = computed(() => (defs.value ? `url(#${id.value})` : 'none'))
</script>

<template>
  <component
    :is="props.as"
    ref="root"
    class="gd-surface"
    :class="{ 'gd-surface--interactive': props.interactive, 'gd-surface--light': props.overLight }"
    :data-glass-mode="props.mode"
    :style="{ ...inlineTokens, '--gd-refract': refract }"
  >
    <svg class="gd-defs" aria-hidden="true" focusable="false" v-html="defs" />
    <template v-if="props.overLight">
      <span class="gd-shade" aria-hidden="true" />
      <span class="gd-shade gd-shade--deep" aria-hidden="true" />
    </template>
    <span class="gd-glass">
      <span class="gd-warp" aria-hidden="true" />
      <span class="gd-content"><slot /></span>
    </span>
    <span class="gd-rim" aria-hidden="true" />
    <span class="gd-sheen" aria-hidden="true" />
    <template v-if="props.interactive">
      <span class="gd-hover gd-hover--top" aria-hidden="true" />
      <span class="gd-hover gd-hover--press" aria-hidden="true" />
      <span class="gd-hover gd-hover--bloom" aria-hidden="true" />
    </template>
  </component>
</template>
