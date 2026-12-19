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
const blur = ref(6)
const saturate = ref(140)
const refract = ref(70)
const aberration = ref(2)
const elasticity = ref(0.15)
const overLight = ref(false)

const modes: GlassMode[] = ['standard', 'polar', 'prominent', 'shader']

const chips = ['折射', '描边', '高光', '弹性', '令牌', '降级']

const styleVars = computed(() => ({
  '--glass-blur': `${blur.value}px`,
  '--glass-saturate': `${saturate.value}%`,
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
          saturate <input v-model.number="saturate" type="range" min="100" max="260" step="5" /> {{ saturate }}%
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

        <label>
          overLight <input v-model="overLight" type="checkbox" /> {{ overLight ? '压暗背景' : '原样' }}
        </label>

        <div class="row">
          <GlassButton :mode="mode" @click="variant = 'glass'">深色底玻璃</GlassButton>
          <GlassButton :mode="mode" @click="variant = 'light'">浅色底玻璃</GlassButton>
        </div>
      </div>

      <section class="stage">
        <svg class="stage__art" viewBox="0 0 1200 520" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <pattern id="pg-stripes" width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(-16)">
              <rect width="14" height="28" fill="#f4f7ff" />
            </pattern>
            <pattern id="pg-dots" width="26" height="26" patternUnits="userSpaceOnUse">
              <circle cx="7" cy="7" r="3.4" fill="#17c1ff" />
            </pattern>
          </defs>
          <rect width="1200" height="520" fill="url(#pg-dots)" opacity="0.55" />
          <rect x="28" y="26" width="288" height="168" rx="26" fill="#ff3d5a" />
          <circle cx="1010" cy="96" r="118" fill="#ffd23f" />
          <rect x="700" y="300" width="420" height="150" rx="22" fill="#17c1ff" />
          <rect x="40" y="330" width="360" height="120" fill="url(#pg-stripes)" />
          <text
            x="330"
            y="176"
            fill="#ffffff"
            font-family="system-ui, sans-serif"
            font-size="112"
            font-weight="800"
            letter-spacing="-4"
          >
            LIQUID
          </text>
          <text
            x="470"
            y="300"
            fill="none"
            stroke="#ffffff"
            stroke-width="2.5"
            font-family="system-ui, sans-serif"
            font-size="120"
            font-weight="800"
          >
            液体玻璃
          </text>
          <g stroke="#ff3d5a" stroke-width="3">
            <path d="M0 240 H1200" />
            <path d="M560 0 V520" />
          </g>
        </svg>

        <span class="stage__caption">玻璃 / 无玻璃对照</span>

        <div class="stage__items">
          <GlassCard
            :mode="mode"
            :radius="24"
            :displacement-scale="refract"
            :aberration="aberration"
            :elasticity="elasticity"
            :over-light="overLight"
            padding="26px 30px"
          >
            <h3>GlassCard</h3>
            <p>组件写法：内容留在自己的插槽里，鼠标靠近边缘时玻璃会被"吸"过去。</p>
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
              overLight,
            }"
            style="padding: 26px 30px"
          >
            <h3>v-glass 指令</h3>
            <p>
              作用在已有 <code>div</code> 上：不插 wrapper，不改盒模型，元素自己的 class / scoped 样式照常生效。
            </p>
            <div class="row">
              <span
                v-for="chip in chips"
                :key="chip"
                v-glass="{ mode: 'shader', radius: 999, blur: '4px', interactive: true }"
                style="padding: 7px 14px; font-size: 13px"
              >
                {{ chip }}
              </span>
            </div>
          </div>

          <div class="reference">
            <h3>无玻璃对照</h3>
            <p>同样的半透明底色、同样的描边宽度，只少了折射与磨砂。玻璃质感是差在哪，直接比。</p>
          </div>
        </div>
      </section>

      <p class="note">
        tier 1 = Chromium 完整折射；tier 2 = Safari / Firefox 只剩磨砂 + 描边；tier 3 = 不支持
        backdrop-filter 时的纯色玻璃。把系统"减弱动态效果"打开，弹性会停但外观不掉档。
      </p>
    </div>
  </div>
</template>
