import { beforeEach, describe, expect, it } from 'vitest'
import { clearDisplacementCache, generateShaderMap, resolveDisplacementHref } from '../src/engine/registry'

describe('displacement registry', () => {
  beforeEach(() => clearDisplacementCache())

  it('uses the baked map for the precomputed modes', async () => {
    const href = await resolveDisplacementHref('standard', 240, 80)
    expect(href).toMatch(/^data:image\//)
  })

  it('generates a map for shader mode instead of loading the baked one', async () => {
    const href = await resolveDisplacementHref('shader', 240, 80)
    expect(href).toContain('SHADERMAP')
  })

  it('reuses one generated map across same-sized surfaces', () => {
    const first = generateShaderMap(201, 99)
    const second = generateShaderMap(202, 100)
    expect(first).toBe(second)
  })

  it('falls back to the baked map when no 2D context exists', async () => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = (() => null) as never
    const href = await resolveDisplacementHref('shader', 160, 60)
    expect(href).toMatch(/^data:image\//)
    HTMLCanvasElement.prototype.getContext = original
  })
})
