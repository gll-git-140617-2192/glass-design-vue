import { vi } from 'vitest'

class ResizeObserverStub {
  observe = vi.fn()
  unobserve = vi.fn()
  disconnect = vi.fn()
}

if (!('ResizeObserver' in globalThis)) {
  Object.defineProperty(globalThis, 'ResizeObserver', { value: ResizeObserverStub, writable: true })
}

// jsdom ships no PointerEvent, but the engine keys touch off `pointerType`.
if (!('PointerEvent' in globalThis)) {
  class PointerEventStub extends MouseEvent {
    pointerType: string
    constructor(type: string, init: MouseEventInit & EventInit & { pointerType?: string } = {}) {
      super(type, init)
      this.pointerType = init.pointerType ?? 'mouse'
    }
  }
  Object.defineProperty(globalThis, 'PointerEvent', { value: PointerEventStub, writable: true })
}

if (!window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: () => false,
    }),
  })
}

// jsdom has no canvas: fake just enough of the 2D context for the shader generator.
HTMLCanvasElement.prototype.getContext = function getContext(this: HTMLCanvasElement, kind: string) {
  if (kind !== '2d') return null
  const width = this.width
  const height = this.height
  return {
    createImageData: () => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
    putImageData: () => undefined,
  }
} as unknown as typeof HTMLCanvasElement.prototype.getContext

Object.defineProperty(HTMLCanvasElement.prototype, 'toDataURL', {
  writable: true,
  value: () => 'data:image/png;base64,SHADERMAP=',
})

Object.defineProperty((window as { CSS?: unknown }).CSS ??= {}, 'supports', {
  writable: true,
  value: (property: string, value: string) => property.includes('backdrop-filter') && value.includes('blur'),
})

Object.defineProperty(Element.prototype, 'getBoundingClientRect', {
  writable: true,
  value: () => ({
    width: 240,
    height: 80,
    left: 100,
    top: 100,
    right: 340,
    bottom: 180,
    x: 100,
    y: 100,
    toJSON: () => ({}),
  }),
})
