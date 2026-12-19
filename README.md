# glass-design-vue

Apple-style **liquid glass** for Vue 3 — a real refraction engine (not just `blur()`), three ways to
apply it, a design-token skin layer, and a degradation matrix that is honest about Safari.

```
   backdrop blur + saturate        edge-masked feDisplacementMap        animated rim light
   ───────────────────────  +  ───────────────────────────────  +  ─────────────────────
        frost (all engines)          refraction (Chromium only)            life
```

Everything is TypeScript, ships with `.d.ts`, and the core has **zero runtime dependencies** — `vue`
is the only peer.

## Install

```bash
npm i glass-design-vue
```

```ts
import { createApp } from 'vue'
import glassDesign from 'glass-design-vue'
import 'glass-design-vue/styles/glass.css'

createApp(App).use(glassDesign).mount('#app')
```

Or import only what you use (tree-shakeable):

```ts
import { GlassCard, vGlass } from 'glass-design-vue'
import 'glass-design-vue/styles/glass.css'
```

The stylesheet is required: the tier differences, the layer stack and the rim light all live in CSS,
so the JS alone renders nothing.

## Three ways to use it

### 1. Components

```vue
<template>
  <GlassCard :radius="24" padding="26px 30px">
    <h3>Card</h3>
    <GlassButton @click="save">Save</GlassButton>
  </GlassCard>

  <!-- full control -->
  <GlassSurface mode="polar" :displacement-scale="90" :aberration="3" interactive>
    <span>anything</span>
  </GlassSurface>
</template>
```

| prop | default |
| --- | --- |
| `as` | `div` (`button` for `GlassButton`) |
| `mode` | `standard` |
| `radius` | from token, `999` on button |
| `padding`, `blur`, `saturate`, `tint`, `rim` | from tokens |
| `elasticity` | `0.15` |
| `displacementScale` | `70` |
| `aberration` | `2` |
| `interactive` | `false` (`true` on button) |
| `overLight` | `false` — the glass sits on light content: backdrop is crushed to black, blur deepens, refraction halves |
| `mouseContainer` | the surface itself |

The wrappers declare the props that matter for their role; anything else falls through `$attrs` onto
the inner `GlassSurface`, where it binds as a real prop. `class`, `style`, `disabled`, `@click` all
behave as you would expect.

### 2. The `v-glass` directive — for markup you already own

```vue
<template>
  <!-- no wrapper element, no box-model changes -->
  <div v-glass="{ mode: 'shader', radius: 999, blur: '10px', interactive: true }">chip</div>
</template>
```

It inserts the glass layers as the element's first children and takes over `background-color` only
when the element is opaque enough to hide them. Your own class, scoped styles, padding and
positioning stay in charge. `unmounted` removes every trace.

Elastic stretch is **opt-in** here: pass `elasticity` and the host gets `transform` +
`gd-host--elastic`. Without it the element never moves, because a transform would turn the author's
element into a containing block for its own absolutely positioned children.

### 3. The imperative core

```ts
import { createGlassSurface } from 'glass-design-vue'

const glass = createGlassSurface(el, {
  mode: 'prominent',
  onHref: (href) => mountMyOwnFilterMarkup(href),
})

glass.setMode('shader')
glass.destroy()
```

Pointer tracking writes CSS custom properties directly on the element
(`--gd-ox`, `--gd-tx`, `--gd-sheen`, …) inside one rAF. A moving cursor never enters the Vue render
queue and never forces layout — the rect is cached and refreshed by `ResizeObserver` + scroll
instead of on every event.

## Modes

| mode | displacement source | look |
| --- | --- | --- |
| `standard` | baked map | Apple's default: bend at the edge, magnify slightly |
| `polar` | baked map | swirls the light outward from the centre |
| `prominent` | baked map | stronger, more convex lens |
| `shader` | generated at runtime | SDF-driven refraction, follows the element size |

The three baked maps live in a **separate lazy chunk** (~28 kB gzip) that is only fetched on tier 1.
`shader` mode generates its map on a 2D canvas and caches it by quantised size, so a resizing
component does not re-run the per-pixel loop.

## Degradation tiers

`data-glass-tier` is written once on `<html>` and every branch lives in CSS:

| tier | engine | result |
| --- | --- | --- |
| 1 | Chromium / Electron / Edge / Chrome on iOS | frost + refraction + rim |
| 2 | Safari, Firefox | frost + rim (a `url()` filter cannot displace a backdrop there) |
| 3 | no `backdrop-filter` at all | flat translucent slab, rim off, shape still legible |

Reduced motion is handled separately from tier: `prefers-reduced-motion` stops the elastic stretch
but keeps the look intact. Tier detection is SSR-safe (`computeTier(undefined)` returns 1 and the
client re-tags on mount).

## Design tokens

`styles/glass.css` exposes the theme as `--glass-*` on `:root` — radius, padding, blur, saturate,
tint, flat, shadow, shadow-deep, rim, glow, glow-hot, text, sheen, duration, ease. Override them in
your own CSS and the whole library follows.

```css
:root {
  /* Blur is the frosted-plastic dial: past ~10px the backdrop stops reading as
     something the glass is sitting on top of. */
  --glass-blur: 8px;
  --glass-saturate: 160%;
  --glass-tint: rgba(8, 12, 28, 0.18);
}
```

Two traps in there, both measured rather than guessed:

- `saturate()` is a **multiplier** when unitless, so `165` means 16 500 % and every channel clips to
  white. Pass a percentage. Props and `setGlassTheme` accept a bare number and append `%` for you.
- The edge light **blends**, which makes every ancestor of the glass load-bearing. A
  `mix-blend-mode` layer isolates the nearest ancestor stacking context, and if the frost lives
  inside that same group Chromium resolves its backdrop against an empty buffer: blur and refraction
  disappear while every computed style still reads correct. So the surface root forms no group of its
  own — keep `transform`, `filter`, `opacity < 1`, `isolation` and `will-change` off the ancestors.
  `v-glass` runs on markup that may already be transformed, so its rings are painted unblended
  instead of silently killing the frost.

A light treatment ships as a second stylesheet, applied by attribute:

```ts
import 'glass-design-vue/styles/glass-light.css'
import { setGlassVariant } from 'glass-design-vue'

setGlassVariant('light') // writes data-glass-variant on <html>
```

`setGlassTheme({ blur: '24px' }, someRoot)` scopes a partial override to one subtree instead.

## Element Plus adapter

Opt-in bridge so dialogs, drawers, popovers and notifications take the glass look without fighting
component internals. Import **after** Element Plus's own CSS:

```ts
import 'glass-design-vue/styles/adapters/element-plus.css'
```

It restyles, it does not install anything.

## Browser support

Chromium gets the full effect. Safari and Firefox get frost + rim — that is the ceiling of what those
engines can composite, not a missing feature. `backdrop-filter` needs a `@supports` fallback if you
target very old browsers; tier 3 is that fallback.

## Size

`size-limit` guards two budgets: the entry graph at 35 kB brotli (which includes the lazily loaded
maps) and the stylesheet at 4 kB (≈1 kB). Only ~7.5 kB gzip is on the critical path.

## Development

```bash
npm run dev            # playground on :5183 over an animated scene
npm run test           # vitest + jsdom unit tests
npm run accept         # 26 real-Chromium checks over CDP (boots vite + Chrome itself)
npm run lab:diff       # screenshot A/B against the original React component
npm run check          # typecheck + test + build + size-limit + publint
```

`lab/` mounts the vendored `liquid-glass-react` next to the port over one backdrop and reports the
mean pixel delta per scenario, split into the flat core and the 16 px rim band. Fidelity claims here
come from those numbers, not from eyeballing.

`npm run accept` exists because jsdom cannot composite a backdrop or resolve a tier selector. One of
its checks screenshots a card with the glass layers hidden and again with them shown, then compares
pixels: computed styles can look perfect while the frost paints nothing.

## Credits

The displacement maps, the shader generator and the refraction filter chain are derived from
[`rdev/liquid-glass-react`](https://github.com/rdev/liquid-glass-react), itself adapted from
[`shuding/liquid-glass`](https://github.com/shuding/liquid-glass) — MIT. This port reworks them into
a framework-agnostic engine, per-instance filter ids, an explicit degradation matrix, and a directive
for markup you already own.

MIT © glass-design-vue contributors
