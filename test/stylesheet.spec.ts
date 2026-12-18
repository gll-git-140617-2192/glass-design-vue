import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (name: string) => readFileSync(join(process.cwd(), 'styles', name), 'utf8')
const dark = read('glass.css')
const light = read('glass-light.css')

describe('stylesheet contract', () => {
  /**
   * A blended sibling pushes the surface into an offscreen group, and Chromium
   * then resolves the warp's backdrop inside that group: the frost and the
   * refraction silently paint nothing. Measured 2026-12-18 — delta over the
   * card dropped from 33 to 4 the moment `.gd-rim` gained mix-blend-mode.
   */
  it('never blends a layer that shares the surface with the warp', () => {
    expect(dark).not.toMatch(/mix-blend-mode\s*:/)
    expect(light).not.toMatch(/mix-blend-mode\s*:/)
  })

  it('declares saturate with a unit', () => {
    // `saturate(140)` is 14 000 %, which clips every channel to white.
    expect(dark).toMatch(/--glass-saturate:\s*\d+%/)
    expect(light).toMatch(/--glass-saturate:\s*\d+%/)
  })
})
