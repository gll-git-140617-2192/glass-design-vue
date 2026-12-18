import { describe, expect, it } from 'vitest'
import { buildFilterMarkup } from '../src/engine/filter'

const base = { id: 'gd1', href: 'data:image/png;base64,AAA=', scale: 70, aberration: 2, mode: 'standard' } as const

describe('buildFilterMarkup', () => {
  it('names every id after the instance id', () => {
    const markup = buildFilterMarkup(base)
    expect(markup).toContain('filter id="gd1"')
    expect(markup).toContain('feImage id="gd1-map"')
    // Upstream hardcoded "feimage", which collided across surfaces.
    expect(markup.toLowerCase()).not.toContain('id="feimage"')
  })

  it('parses as real SVG', () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.innerHTML = `<defs>${buildFilterMarkup(base)}</defs>`
    expect(svg.querySelectorAll('filter').length).toBe(1)
    expect(svg.querySelectorAll('feImage').length).toBe(1)
    expect(svg.querySelectorAll('feDisplacementMap').length).toBe(3)
    expect(svg.querySelectorAll('feColorMatrix').length).toBe(4)
    expect(svg.querySelectorAll('feFuncA').length).toBe(2)
  })

  it('displaces three channels with a widening offset', () => {
    const scales = [...buildFilterMarkup(base).matchAll(/feDisplacementMap[^>]*scale="(-?[\d.]+)"/g)].map((m) =>
      Math.abs(Number(m[1])),
    )
    expect(scales).toHaveLength(3)
    expect(scales[1]).toBeGreaterThan(scales[0])
    expect(scales[2]).toBeGreaterThan(scales[1])
  })

  it('flips the displacement sign only in shader mode', () => {
    const standard = buildFilterMarkup({ ...base, mode: 'standard' })
    const shader = buildFilterMarkup({ ...base, mode: 'shader' })
    expect(standard).toContain('scale="-70"')
    expect(shader).toContain('scale="70"')
  })

  it('keeps an untouched centre so content stays sharp', () => {
    const markup = buildFilterMarkup(base)
    expect(markup).toContain('result="CENTER_CLEAN"')
    expect(markup).toContain('operator="over"')
  })
})
