import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../src/probes/tier', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/probes/tier')>()
  return { ...actual, detectTier: () => 2 as const }
})

vi.mock('../src/engine/registry', () => ({
  resolveDisplacementHref: vi.fn(async () => 'data:image/jpeg;base64,MAP'),
  clearDisplacementCache: vi.fn(),
}))

const { createGlassSurface } = await import('../src/core/surface')
const { resolveDisplacementHref } = await import('../src/engine/registry')

describe('tier 2 surface', () => {
  beforeEach(() => vi.mocked(resolveDisplacementHref).mockClear())

  it('does not ask the registry for a displacement map', () => {
    const el = document.createElement('div')
    document.body.appendChild(el)
    const surface = createGlassSurface(el)
    expect(resolveDisplacementHref).not.toHaveBeenCalled()
    surface.destroy()
  })

  it('reports an empty href so no filter markup is emitted', () => {
    const el = document.createElement('div')
    document.body.appendChild(el)
    const seen: string[] = []
    const surface = createGlassSurface(el, { onHref: (href) => seen.push(href) })
    expect(seen).toEqual([''])
    surface.destroy()
  })
})
