import type { GlassTheme, GlassVariant } from './types'

/** Mirrors the :root block in styles/glass.css — kept for tests and JS-only consumers. */
export const GLASS_TOKENS = {
  radius: '18px',
  padding: '20px 26px',
  blur: '16px',
  saturate: 165,
  tint: 'rgba(255, 255, 255, 0.07)',
  flat: 'rgba(255, 255, 255, 0.15)',
  shadow: '0 14px 44px rgba(0, 0, 0, 0.3)',
  rim: 'rgba(255, 255, 255, 0.5)',
  glow: 'rgba(255, 255, 255, 0.6)',
  text: '#ffffff',
  sheen: 1,
  duration: '0.2s',
  ease: 'ease-out',
} satisfies GlassTheme

function toVarName(key: keyof GlassTheme): string {
  return `--glass-${key.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`)}`
}

export function setGlassVariant(variant: GlassVariant = 'glass', root?: HTMLElement): void {
  if (typeof document === 'undefined') return
  const target = root ?? document.documentElement
  if (variant === 'glass') target.removeAttribute('data-glass-variant')
  else target.dataset.glassVariant = 'light'
}

/**
 * Accepts a built-in variant name or a partial token object.
 * Passing tokens writes them onto `root`, so a single app can hold more than
 * one glass treatment without touching the global theme.
 */
export function setGlassTheme(theme: GlassVariant | GlassTheme = 'glass', root?: HTMLElement): void {
  if (typeof document === 'undefined') return
  if (typeof theme === 'string') return setGlassVariant(theme, root)
  const target = root ?? document.documentElement
  for (const [key, value] of Object.entries(theme)) {
    if (value !== undefined) target.style.setProperty(toVarName(key as keyof GlassTheme), String(value))
  }
}
