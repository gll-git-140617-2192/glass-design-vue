import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (name: string) => readFileSync(join(process.cwd(), 'styles', name), 'utf8')
const dark = read('glass.css')
const light = read('glass-light.css')

describe('stylesheet contract', () => {
  /**
   * The reference lights the rim with two blended rings plus three hover glows.
   * Blending is only safe while the blended layer sits outside the group that
   * holds the frost: a blended sibling of the warp makes Chromium resolve the
   * backdrop inside that group and the frost silently stops painting. Measured
   * 2026-12-19 — box chroma fell 60 → 37 when the rings moved in beside the box,
   * and returned to 59 with the blend off.
   */
  it('blends the edge light exactly as the reference does', () => {
    expect(dark).toMatch(/\.gd-surface > \.gd-rim\s*\{[^}]*mix-blend-mode:\s*screen/)
    expect(dark).toMatch(/\.gd-surface > \.gd-sheen\s*\{[^}]*mix-blend-mode:\s*overlay/)
    expect(dark).toMatch(/\.gd-surface > \.gd-hover\s*\{[^}]*mix-blend-mode:\s*overlay/)
  })

  /** The blend is only neutral while the shared ancestor forms no group of its own. */
  it('leaves the surface root out of the stacking order', () => {
    const css = dark.replace(/\/\*[\s\S]*?\*\//g, '')
    const body = (selector: string) =>
      [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .filter(([, selectors]) => selectors.split(',').some((s) => s.trim() === selector))
        .map(([, , declarations]) => declarations)
        .join(';')
    const root = body('.gd-surface')
    expect(root).toContain('position: relative')
    for (const trigger of ['isolation', 'transform', 'filter', 'opacity', 'will-change', 'z-index']) {
      expect(root).not.toContain(trigger)
    }
    // ...and the directive host is the exception: isolated, so its rings stay flat.
    expect(body('.gd-host')).toContain('isolation: isolate')
    expect(dark).toMatch(/\.gd-host > \.gd-rim\s*\{[^}]*opacity/)
  })

  it('never blends the frost', () => {
    const warp = dark.match(/\.gd-warp\s*\{[^}]*\}/)?.[0] ?? ''
    expect(warp).toContain('backdrop-filter')
    expect(warp).not.toMatch(/mix-blend-mode\s*:/)
  })

  /** overlay(white, black) maps the reference's shade pair to 1.6·B − 1. */
  it('carries the overLight shade curve as a backdrop filter', () => {
    expect(dark).toMatch(/--gd-light-filter:\s*brightness\(0\.533\) contrast\(3\)/)
    expect(dark).toMatch(/backdrop-filter:\s*var\(--gd-light-filter, \)/)
  })

  /** Only the host needs that curve; the component paints the reference's shades for real. */
  it('paints the overLight shades under the glass', () => {
    expect(dark).toMatch(/\.gd-host--light\s*\{[^}]*--gd-light-filter/)
    expect(dark).not.toMatch(/\.gd-surface--light[^{]*\{[^}]*--gd-light-filter/)
    expect(dark).toMatch(/\.gd-shade\s*\{[^}]*background:\s*#000/)
    expect(dark).toMatch(/\.gd-surface > \.gd-shade--deep\s*\{[^}]*mix-blend-mode:\s*overlay/)
  })

  it('declares saturate with a unit', () => {
    // `saturate(140)` is 14 000 %, which clips every channel to white.
    expect(dark).toMatch(/--glass-saturate:\s*\d+%/)
    expect(light).toMatch(/--glass-saturate:\s*\d+%/)
  })
})
