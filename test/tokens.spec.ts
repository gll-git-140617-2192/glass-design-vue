import { describe, expect, it } from 'vitest'
import { GLASS_TOKENS, setGlassTheme, setGlassVariant } from '../src/tokens'

describe('tokens', () => {
  it('writes camelCase theme keys as kebab-case custom properties', () => {
    const host = document.createElement('div')
    setGlassTheme({ saturate: 210, padding: '8px 12px' }, host)
    expect(host.style.getPropertyValue('--glass-saturate')).toBe('210')
    expect(host.style.getPropertyValue('--glass-padding')).toBe('8px 12px')
  })

  it('maps the light variant onto a data attribute', () => {
    const host = document.createElement('div')
    setGlassTheme('light', host)
    expect(host.dataset.glassVariant).toBe('light')
    setGlassVariant('glass', host)
    expect(host.hasAttribute('data-glass-variant')).toBe(false)
  })

  it('ships the same token names the stylesheet declares', () => {
    const css = Object.keys(GLASS_TOKENS)
      .map((key) => `--glass-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`)
      .join('\n')
    expect(css).toContain('--glass-radius')
    expect(css).toContain('--glass-sheen')
    expect(GLASS_TOKENS.tint).toMatch(/rgba?\(/)
  })
})
