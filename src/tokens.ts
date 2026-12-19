import type { GlassTheme, GlassVariant } from './types'

/** `saturate(140)` is 14000 % — a bare number from the JS API always means percent. */
export function saturateVar(value: string | number): string {
  return typeof value === 'number' ? `${value}%` : value
}

/** Mirrors the :root block in styles/glass.css — kept for tests and JS-only consumers. */
export const GLASS_TOKENS = {
  radius: '18px',
  padding: '20px 26px',
  blur: '6px',
  saturate: '140%',
  tint: 'transparent',
  flat: 'rgba(255, 255, 255, 0.15)',
  shadow: '0 12px 40px rgba(0, 0, 0, 0.25)',
  shadowDeep: '0 16px 70px rgba(0, 0, 0, 0.75)',
  rim: 'rgba(255, 255, 255, 0.5)',
  glow: 'rgba(255, 255, 255, 0.5)',
  glowHot: 'rgba(255, 255, 255, 1)',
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
    if (value === undefined) continue
    const css = key === 'saturate' ? saturateVar(value as string | number) : String(value)
    target.style.setProperty(toVarName(key as keyof GlassTheme), css)
  }
}
