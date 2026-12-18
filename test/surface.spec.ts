import { beforeEach, describe, expect, it } from 'vitest'
import { createGlassSurface } from '../src/core/surface'
import { resetTierCache } from '../src/probes/tier'

/** test/setup.ts pins every rect to 240x80 at (100,100), so x=400 lands far right of centre. */
function pointer(type: string, x: number, kind: PointerType = 'mouse') {
  return new PointerEvent(type, { clientX: x, clientY: 100, pointerType: kind, bubbles: true })
}

type PointerType = 'mouse' | 'touch' | 'pen'

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(null)))

function mountPair() {
  const container = document.createElement('div')
  const el = document.createElement('div')
  container.appendChild(el)
  document.body.appendChild(container)
  return { container, el }
}

describe('createGlassSurface pointer tracking', () => {
  beforeEach(() => resetTierCache())

  it('follows the tracking container, not just the surface', async () => {
    const { container, el } = mountPair()
    const surface = createGlassSurface(el, { mouseContainer: container })
    container.dispatchEvent(pointer('pointermove', 400))
    await nextFrame()
    expect(el.style.getPropertyValue('--gd-ox')).toBe('50.00')
    surface.destroy()
  })

  it('settles back to centre when the pointer leaves the tracking area', async () => {
    const { container, el } = mountPair()
    const surface = createGlassSurface(el, { mouseContainer: container })
    container.dispatchEvent(pointer('pointermove', 400))
    await nextFrame()
    container.dispatchEvent(pointer('pointerleave', 400))
    await nextFrame()
    expect(el.style.getPropertyValue('--gd-ox')).toBe('0.00')
    surface.destroy()
  })

  it('ignores touch so a scroll gesture cannot leave the glass leaning', async () => {
    const { container, el } = mountPair()
    const surface = createGlassSurface(el, { mouseContainer: container })
    container.dispatchEvent(pointer('pointermove', 400, 'touch'))
    await nextFrame()
    expect(el.style.getPropertyValue('--gd-ox')).toBe('0.00')
    surface.destroy()
  })

  it('stops writing once destroyed', async () => {
    const { container, el } = mountPair()
    const surface = createGlassSurface(el, { mouseContainer: container })
    surface.destroy()
    container.dispatchEvent(pointer('pointermove', 400))
    await nextFrame()
    expect(el.style.getPropertyValue('--gd-ox')).toBe('0.00')
  })
})
