export type GlassMode = 'standard' | 'polar' | 'prominent' | 'shader'

/**
 * 1 = full refraction (Chromium)
 * 2 = blur + tint + edge light, no displacement (Safari / Firefox)
 * 3 = plain translucent slab (no backdrop-filter support)
 */
export type GlassTier = 1 | 2 | 3

export type GlassVariant = 'glass' | 'light'

export interface GlassPoint {
  x: number
  y: number
}

export interface GlassSize {
  width: number
  height: number
}

/** Only what the stylesheet can express. Displacement tuning lives on the components. */
export interface GlassTheme {
  radius?: string
  padding?: string
  blur?: string
  /** CSS `saturate()` argument. A bare number is read as a percentage (140 → `140%`), since a unitless multiplier means 14000 %. */
  saturate?: string | number
  tint?: string
  flat?: string
  shadow?: string
  /** Drop used when the surface sits over light content. */
  shadowDeep?: string
  rim?: string
  glow?: string
  /** Inner stop of the two stronger hover layers. */
  glowHot?: string
  text?: string
  sheen?: number
  duration?: string
  ease?: string
}
