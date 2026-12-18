import GlassButton from './core/GlassButton.vue'
import GlassCard from './core/GlassCard.vue'
import GlassSurface from './core/GlassSurface.vue'
import { vGlass } from './directives/v-glass'
import { applyTier, detectTier } from './probes/tier'
import { setGlassVariant } from './tokens'
import type { App } from 'vue'
import type { GlassVariant } from './types'

export { GlassButton, GlassCard, GlassSurface, vGlass }
export { createGlassSurface } from './core/surface'
export type { GlassSurfaceHandle } from './core/surface'
export { GLASS_TOKENS, setGlassTheme, setGlassVariant } from './tokens'
export { applyTier, computeTier, detectTier, prefersReducedMotion, resetTierCache } from './probes/tier'
export { buildFilterMarkup, buildFilterSvg } from './engine/filter'
export { clearDisplacementCache, resolveDisplacementHref } from './engine/registry'
export type { GlassDirectiveValue } from './directives/v-glass'
export type { GlassMode, GlassPoint, GlassSize, GlassTheme, GlassTier, GlassVariant } from './types'

export interface GlassPluginOptions {
  /** Built-in colour variant. Requires the matching stylesheet to be imported. */
  variant?: GlassVariant
  /** Write data-glass-tier on <html> during install instead of waiting for the first mount. */
  probe?: boolean
}

const components = { GlassSurface, GlassCard, GlassButton } as const

export const glassDesign = {
  install(app: App, options: GlassPluginOptions = {}): void {
    for (const [name, component] of Object.entries(components)) app.component(name, component)
    app.directive('glass', vGlass)
    if (options.probe !== false) applyTier(detectTier())
    if (options.variant) setGlassVariant(options.variant)
  },
}

export default glassDesign
