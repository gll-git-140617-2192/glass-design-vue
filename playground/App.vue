<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { detectTier, GlassButton, GlassCard, vGlass, type GlassMode } from 'glass-design-vue'
import '../styles/glass.css'
import '../styles/glass-light.css'

const tier = ref(0)
onMounted(() => {
  tier.value = detectTier()
})

const variant = ref<'glass' | 'light'>('glass')
const mode = ref<GlassMode>('standard')
const blur = ref(16)
const refract = ref(70)
const aberration = ref(2)
const elasticity = ref(0.15)

const modes: GlassMode[] = ['standard', 'polar', 'prominent', 'shader']

const chips = ['折射', '描边', '高光', '弹性', '令牌', '降级']

const styleVars = computed(() => ({
  '--glass-blur': `${blur.value}px`,
  '--glass-saturate': 165,
}))
</script>

<template>
  <div class="scene" :data-glass-variant="variant === 'light' ? 'light' : undefined" :style="styleVars">
    <div class="scene__inner">
      <h1>glass-design-vue</h1>
      <p class="lede">
        Apple 风格的液体玻璃：折射引擎、开箱件、<code>v-glass</code> 指令、设计令牌，以及一张写死的三档降级矩阵。
      </p>

      <div class="controls">
        <span class="tier" :data-tier="tier">tier {{ tier }}</span>

        <label>
          mode
          <select v-model="mode">
            <option v-for="m in modes" :key="m" :value="m">{{ m }}</option>
          </select>
        </label>

        <label>
          blur <input v-model.number="blur" type="range" min="0" max="40" step="1" /> {{ blur }}px
        </label>

        <label>
          refract <input v-model.number="refract" type="range" min="0" max="160" step="2" /> {{ refract }}
        </label>

        <label>
          aberration <input v-model.number="aberration" type="range" min="0" max="8" step="0.5" /> {{ aberration }}
        </label>

        <label>
          elasticity <input v-model.number="elasticity" type="range" min="0" max="0.6" step="0.05" /> {{ elasticity }}
        </label>

        <div class="row">
          <GlassButton :mode="mode" @click="variant = 'glass'">深色底玻璃</GlassButton>
          <GlassButton :mode="mode" @click="variant = 'light'">浅色底玻璃</GlassButton>
        </div>
      </div>

      <div class="grid">
        <GlassCard
          :mode="mode"
          :radius="24"
          :displacement-scale="refract"
          :aberration="aberration"
          :elasticity="elasticity"
          padding="26px 30px"
        >
          <h3 style="margin: 0 0 8px">GlassCard</h3>
          <p style="margin: 0 0 14px; opacity: 0.8; font-size: 14px">
            组件写法：内容留在自己的插槽里，鼠标靠近边缘时玻璃会被"吸"过去。
          </p>
          <div class="row">
            <GlassButton :mode="mode" :displacement-scale="refract">主操作</GlassButton>
            <GlassButton :mode="mode" :displacement-scale="refract" disabled>禁用</GlassButton>
          </div>
        </GlassCard>

        <div
          v-glass="{
            mode,
            radius: 24,
            displacementScale: refract,
            aberration,
            elasticity,
            interactive: true,
          }"
          style="padding: 26px 30px"
        >
          <h3 style="margin: 0 0 8px">v-glass 指令</h3>
          <p style="margin: 0 0 14px; opacity: 0.8; font-size: 14px">
            作用在已有 <code>div</code> 上：不插 wrapper，不改盒模型，元素自己的 class / scoped 样式照常生效。
          </p>
          <div class="row">
            <span
              v-for="chip in chips"
              :key="chip"
              v-glass="{ mode: 'shader', radius: 999, blur: '10px', interactive: true }"
              style="padding: 7px 14px; font-size: 13px"
            >
              {{ chip }}
            </span>
          </div>
        </div>
      </div>

      <p class="note">
        tier 1 = Chromium 完整折射；tier 2 = Safari / Firefox 只剩磨砂 + 描边；tier 3 = 不支持
        backdrop-filter 时的纯色玻璃。把系统"减弱动态效果"打开，弹性会停但外观不掉档。
      </p>
    </div>
  </div>
</template>
