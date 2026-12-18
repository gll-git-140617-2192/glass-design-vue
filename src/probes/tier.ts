import type { GlassTier } from '../types'

let cached: GlassTier | null = null

/**
 * Tier is about what the engine can composite, not about user preference.
 * Reduced motion is handled separately so it never downgrades the look —
 * it only removes movement.
 */
export function computeTier(win: Window | undefined = typeof window === 'undefined' ? undefined : window): GlassTier {
  // No DOM to probe: assume the best case and let the client re-tag on mount.
  if (!win) return 1
  const css = (win as Window & { CSS?: { supports?: (property: string, value: string) => boolean } }).CSS
  const supportsBackdrop =
    css?.supports?.('backdrop-filter', 'blur(2px)') || css?.supports?.('-webkit-backdrop-filter', 'blur(2px)')
  if (!supportsBackdrop) return 3

  const ua = win.navigator.userAgent
  const isFirefox = /firefox\//i.test(ua)
  // Safari's UA reads "Version/x Safari/y"; Chromium forks all name Chrome too.
  const isSafari = /version\/[\d.]+.*safari\//i.test(ua) && !/chrome|chromium|crios|edg|opr|android/i.test(ua)

  // `filter: url(#id)` cannot displace a backdrop result outside Chromium.
  return isFirefox || isSafari ? 2 : 1
}

export function detectTier(): GlassTier {
  cached ??= computeTier(typeof window === 'undefined' ? undefined : window)
  return cached
}

export function resetTierCache(): void {
  cached = null
}

export function applyTier(tier: GlassTier = detectTier(), root?: HTMLElement): void {
  if (typeof document === 'undefined') return
  ;(root ?? document.documentElement).dataset.glassTier = String(tier)
}

export function prefersReducedMotion(win: Window | undefined = typeof window === 'undefined' ? undefined : window): boolean {
  return win?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}
