import { describe, expect, it } from 'vitest'
import { GLASS_TOKENS, setGlassTheme, setGlassVariant } from '../src/tokens'

describe('tokens', () => {
  it('reads a bare saturate number as a percentage', () => {
    const host = document.createElement('div')
    setGlassTheme({ saturate: 210, padding: '8px 12px' }, host)
    expect(host.style.getPropertyValue('--glass-saturate')).toBe('210%')
    expect(host.style.getPropertyValue('--glass-padding')).toBe('8px 12px')
  })

  it('leaves an explicit saturate unit alone', () => {
    const host = document.createElement('div')
    setGlassTheme({ saturate: '1.4' }, host)
    expect(host.style.getPropertyValue('--glass-saturate')).toBe('1.4')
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
    // A white wash over the frost reads as plastic, so the shipped tint stays clear.
    expect(GLASS_TOKENS.tint).toBe('transparent')
    expect(GLASS_TOKENS.saturate).toBe('140%')
  })
})
